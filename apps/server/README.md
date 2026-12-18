# apps/server: runtime OpenJarvis

Qui gira il "cervello" di J.A.R.V.I.S: il server di [OpenJarvis](https://github.com/open-jarvis/OpenJarvis)
(`jarvis serve`, FastAPI) con Ollama per i modelli locali. Espone un'API compatibile OpenAI
(`POST /v1/chat/completions`, `GET /v1/models`, `GET /health`) protetta da `Authorization: Bearer <OPENJARVIS_API_KEY>`.

Non gira su Vercel (niente GPU, processi lunghi): va su una macchina tua o su un host con container.

## Avvio con Docker

```bash
git submodule update --init          # scarica vendor/openjarvis
cp apps/server/.env.example apps/server/.env
# imposta OPENJARVIS_API_KEY (openssl rand -hex 32)
npm run jarvis:up
docker compose -f apps/server/docker-compose.yml exec ollama ollama pull qwen3:8b
curl -H "Authorization: Bearer $OPENJARVIS_API_KEY" http://localhost:8000/v1/models
```

## Avvio senza Docker (sviluppo)

```bash
cd vendor/openjarvis
uv sync --extra server
uv run jarvis serve --port 8000
```

## Esporre il server alla web app su Vercel

La web app chiama `JARVIS_API_URL` lato server. In produzione serve un URL HTTPS raggiungibile da Vercel,
ad esempio tramite Cloudflare Tunnel o Tailscale Funnel verso `localhost:8000`.
