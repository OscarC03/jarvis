"""Sintesi vocale con Gemini TTS (piano gratuito), per dare a Jarvis una voce neurale.

OpenJarvis ha già /v1/speech/synthesize, ma con backend a pagamento (OpenAI, ElevenLabs,
Cartesia) o Kokoro in locale, troppo pesante per una Vercel Function. Qui esponiamo un
endpoint con la forma di OpenAI `/v1/audio/speech`, servito da Gemini.
"""

from __future__ import annotations

import io
import logging
import os
import re
import time
import wave

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

logger = logging.getLogger("jarvis.brain.tts")

TTS_MODEL = os.environ.get("JARVIS_TTS_MODEL", "gemini-3.1-flash-tts-preview")
DEFAULT_VOICE = os.environ.get("JARVIS_TTS_VOICE", "Charon")
MAX_CHARS = 1500

# Voci predefinite di Gemini dal timbro maschile, adatte a un maggiordomo.
VOICES = frozenset({
    "Charon", "Iapetus", "Algieba", "Rasalgethi", "Sadaltager", "Schedar", "Orus", "Alnilam", "Umbriel",
})

DIRECTION = (
    "Leggi il testo che segue, in italiano, come J.A.R.V.I.S., un'intelligenza artificiale "
    "con i modi di un maggiordomo britannico impeccabile. Tono calmo, caldo e sicuro di sé, "
    "con una punta di ironia asciutta; ritmo spedito ma mai frettoloso; dizione nitida, "
    "voce bassa e controllata. Non aggiungere né togliere parole.\n\nTesto:\n"
)

router = APIRouter(tags=["speech"])
_client = None


class SpeechRequest(BaseModel):
    input: str = Field(min_length=1)
    voice: str | None = None
    model: str | None = None


def _genai_client():
    # Client separato da quello del CloudEngine: lì un wrapper aggiunge `thinking_config`,
    # che i modelli TTS non accettano.
    global _client
    if _client is None:
        from google import genai
        from google.genai import types

        key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
        if not key:
            raise HTTPException(status_code=501, detail="GEMINI_API_KEY non impostata")
        # `speech_config` esiste solo nell'API v1beta: con v1 Gemini risponde 400 "Unknown name speechConfig".
        _client = genai.Client(api_key=key, http_options=types.HttpOptions(api_version="v1beta"))
    return _client


def pcm_to_wav(pcm: bytes, mime_type: str | None) -> bytes:
    """Gemini restituisce PCM 16 bit mono (es. `audio/L16;codec=pcm;rate=24000`)."""
    match = re.search(r"rate=(\d+)", mime_type or "")
    rate = int(match.group(1)) if match else 24000
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(pcm)
    return buffer.getvalue()


@router.post("/v1/audio/speech")
def speech(body: SpeechRequest):
    text = body.input.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Testo vuoto")
    if len(text) > MAX_CHARS:
        raise HTTPException(status_code=413, detail=f"Testo oltre {MAX_CHARS} caratteri")
    voice = body.voice if body.voice in VOICES else DEFAULT_VOICE

    from google.genai import errors, types

    config = types.GenerateContentConfig(
        response_modalities=["AUDIO"],
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice),
            ),
        ),
    )
    started = time.monotonic()
    try:
        response = _genai_client().models.generate_content(
            model=body.model or TTS_MODEL, contents=DIRECTION + text, config=config
        )
    except errors.APIError as exc:
        logger.warning("Gemini TTS %s: %s", exc.code, exc.message)
        # 429 = quota gratuita esaurita: la web app ripiega sulla voce del browser.
        status = exc.code if exc.code in (400, 404, 429) else 502
        raise HTTPException(status_code=status, detail=f"Gemini TTS: {exc.message}"[:500]) from exc
    finally:
        logger.warning("Gemini TTS %s/%s: %.1fs, %d caratteri", TTS_MODEL, voice, time.monotonic() - started, len(text))

    parts = (response.candidates or [None])[0]
    parts = parts.content.parts if parts and parts.content else []
    audio = next((p.inline_data for p in parts if p.inline_data and p.inline_data.data), None)
    if audio is None:
        raise HTTPException(status_code=502, detail="Gemini TTS non ha restituito audio")

    return Response(
        content=pcm_to_wav(audio.data, audio.mime_type),
        media_type="audio/wav",
        headers={"X-Voice-Id": voice, "Cache-Control": "no-store"},
    )
