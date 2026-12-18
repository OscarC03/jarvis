# apps/brain: OpenJarvis su Vercel

Il server di [OpenJarvis](https://github.com/open-jarvis/OpenJarvis) come Vercel Function Python (FastAPI),
con il solo engine cloud. Espone `POST /v1/chat/completions`, `GET /v1/models` e `GET /health`;
tutto tranne `/health` richiede `Authorization: Bearer <OPENJARVIS_API_KEY>`.

Variabili: vedi `.env.example`. Serve almeno una chiave di provider (`GEMINI_API_KEY` ha un piano gratuito; oppure `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, ...).

## In locale

```bash
cd apps/brain
uv sync
cp .env.example .env   # compila le chiavi
uv run --env-file .env uvicorn brain.app:app --port 8000
```

## Note

- OpenJarvis è fissato allo stesso commit del submodule `vendor/openjarvis`: aggiornali insieme.
- `datasets`, `pyarrow` e `nvidia-ml-py` sono esclusi con `override-dependencies` per restare nel limite
  di dimensione delle funzioni. Se un aggiornamento di OpenJarvis importa uno di questi nel percorso del server,
  il deploy fallisce all'avvio: in quel caso aggiungi la dipendenza mancante in `pyproject.toml`.
