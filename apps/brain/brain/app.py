"""Entrypoint Vercel per il server OpenJarvis.

Versione ridotta di ``jarvis serve``: solo engine cloud (OpenAI, Anthropic, Gemini,
OpenRouter, in base alle chiavi presenti), niente Ollama, niente scheduler né canali.
Le Vercel Functions hanno disco effimero, quindi memoria e cronologia stanno su Supabase
(gestite dalla web app), non qui.
"""

from __future__ import annotations

import hmac
import logging
import os
import time

# Il filesystem è in sola lettura tranne /tmp: OpenJarvis deve scrivere lì config e cache.
os.environ.setdefault("OPENJARVIS_HOME", "/tmp/openjarvis")
os.environ.setdefault("HOME", "/tmp")

from fastapi.responses import JSONResponse  # noqa: E402
from openjarvis.core.config import load_config  # noqa: E402
from openjarvis.engine.cloud import CloudEngine  # noqa: E402
from openjarvis.intelligence import register_builtin_models  # noqa: E402
from openjarvis.server.app import create_app  # noqa: E402

from brain.tts import router as tts_router  # noqa: E402

logger = logging.getLogger("jarvis.brain")

API_KEY = os.environ.get("OPENJARVIS_API_KEY", "")
DEFAULT_MODEL = os.environ.get("JARVIS_MODEL", "gemini-3.5-flash-lite")
ALLOWED_ORIGINS = [o for o in os.environ.get("JARVIS_ALLOWED_ORIGINS", "").split(",") if o]
PUBLIC_PATHS = frozenset({"/health"})
# I modelli Gemini 3.x ragionano a livello "high" di default: risposte da 1-2 minuti.
# Per una chat vocale serve rapidità, quindi abbassiamo il livello (minimal|low|medium|high).
# Agente OpenJarvis con strumenti: "orchestrator" (sceglie da solo gli strumenti) o "" per la chat semplice.
AGENT = os.environ.get("JARVIS_AGENT", "orchestrator")
AGENT_TOOLS = [t for t in os.environ.get("JARVIS_TOOLS", "web_search,calculator,think").split(",") if t]
AGENT_MAX_TURNS = int(os.environ.get("JARVIS_MAX_TURNS", "5"))
THINKING_LEVEL = os.environ.get("JARVIS_THINKING_LEVEL", "minimal").upper()


def _build():
    if not API_KEY:
        raise RuntimeError("OPENJARVIS_API_KEY non impostata: il server non parte senza autenticazione.")

    config = load_config()
    register_builtin_models()

    engine = CloudEngine()
    _limit_gemini_thinking(engine)
    if not engine.health():
        logger.warning("CloudEngine senza provider: imposta GEMINI_API_KEY, ANTHROPIC_API_KEY o OPENAI_API_KEY.")

    app = create_app(
        engine,
        DEFAULT_MODEL,
        agent=_build_agent(engine),
        agent_name=AGENT,
        engine_name="cloud",
        config=config,
        api_key=API_KEY,
        cors_origins=ALLOWED_ORIGINS,
    )
    app.add_exception_handler(Exception, _provider_error)
    app.include_router(tts_router)
    return app


def _build_agent(engine: CloudEngine):
    """Agente con strumenti (ricerca web, calcolatrice, ...), come `jarvis serve --agent`.

    Solo strumenti senza stato e senza accesso al filesystem o alla shell: la funzione
    è pubblica (protetta da Bearer) e il disco di Vercel è effimero.
    """
    if not AGENT:
        return None

    import openjarvis.agents  # noqa: F401  registra gli agenti
    import openjarvis.tools  # noqa: F401  registra gli strumenti
    from openjarvis.core.registry import AgentRegistry, ToolRegistry
    from openjarvis.tools._stubs import BaseTool

    tools = []
    for name in AGENT_TOOLS:
        if not ToolRegistry.contains(name):
            logger.warning("Strumento sconosciuto ignorato: %s", name)
            continue
        tool = ToolRegistry.get(name)
        tools.append(tool() if isinstance(tool, type) and issubclass(tool, BaseTool) else tool)

    agent_cls = AgentRegistry.get(AGENT)
    return agent_cls(engine, DEFAULT_MODEL, tools=tools, max_turns=AGENT_MAX_TURNS, agent_id=AGENT)


def _limit_gemini_thinking(engine: CloudEngine) -> None:
    """Imposta il livello di ragionamento sulle chiamate Gemini.

    OpenJarvis non espone `thinking_config`: avvolgiamo i metodi del client google-genai
    e lo aggiungiamo alla config di ogni richiesta che non lo specifica già.
    """
    client = getattr(engine, "_google_client", None)
    if client is None:
        return

    from google.genai import types as genai_types

    level = getattr(genai_types.ThinkingLevel, THINKING_LEVEL, genai_types.ThinkingLevel.LOW)
    models = client.models

    def with_thinking(fn):
        def wrapper(*args, **kwargs):
            config = kwargs.get("config")
            if config is not None and getattr(config, "thinking_config", None) is None:
                config.thinking_config = genai_types.ThinkingConfig(thinking_level=level)
            started = time.monotonic()
            try:
                return fn(*args, **kwargs)
            finally:
                logger.warning(
                    "Gemini %s: %.1fs (thinking=%s)",
                    kwargs.get("model"), time.monotonic() - started, level.value,
                )

        return wrapper

    models.generate_content = with_thinking(models.generate_content)
    models.generate_content_stream = with_thinking(models.generate_content_stream)


async def _provider_error(request, exc: Exception):
    """Errori del provider (modello inesistente, quota esaurita, ...).

    Invece di un 500 generico restituiamo un 502 con il messaggio, così la web app lo mostra.
    """
    logger.error("Errore non gestito in OpenJarvis: %r", exc)
    return JSONResponse(status_code=502, content={"detail": f"{type(exc).__name__}: {exc}"[:1000]})


class _RequireBearer:
    """Controllo di autenticazione indipendente da quello di OpenJarvis.

    OpenJarvis ignora in silenzio gli errori di init del suo AuthMiddleware: qui lo
    ripetiamo così un server pubblico non può mai restare aperto per errore.
    """

    def __init__(self, inner, api_key: str):
        self.inner = inner
        self.expected = f"Bearer {api_key}".encode()

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"] not in PUBLIC_PATHS and scope.get("method") != "OPTIONS":
            auth = dict(scope.get("headers") or []).get(b"authorization", b"")
            if not hmac.compare_digest(auth, self.expected):
                await send({
                    "type": "http.response.start",
                    "status": 401,
                    "headers": [(b"content-type", b"application/json")],
                })
                await send({"type": "http.response.body", "body": b'{"detail":"Unauthorized"}'})
                return

        await self.inner(scope, receive, send)


app = _RequireBearer(_build(), API_KEY)
