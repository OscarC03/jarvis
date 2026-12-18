# J.A.R.V.I.S

Assistente personale in stile J.A.R.V.I.S, costruito sopra [OpenJarvis](https://github.com/open-jarvis/OpenJarvis)
(Stanford, Apache 2.0): web app Next.js su Vercel, dati e autenticazione su Supabase, "cervello" OpenJarvis + Ollama.

Dettagli in [docs/architecture.md](docs/architecture.md).

## Struttura

```
apps/web/          Next.js 16 (App Router, TypeScript, Tailwind 4) → Vercel
apps/brain/        OpenJarvis come Vercel Function (FastAPI, modelli cloud)
apps/server/       docker compose per OpenJarvis + Ollama (modelli locali, alternativa)
supabase/          config CLI, migration e seed
vendor/openjarvis/ OpenJarvis (git submodule, commit fissato)
docs/              architettura e note
```

## Primo avvio in locale

Prerequisiti: Node 22+, Docker, [Supabase CLI](https://supabase.com/docs/guides/local-development) (installata come devDependency).

```bash
git clone --recurse-submodules https://github.com/OscarC03/jarvis.git
cd jarvis
npm install

# 1. Supabase locale (Postgres + Auth + Inbucket per le email)
npm run db:start            # stampa API URL e publishable key
npm run db:reset            # applica supabase/migrations

# 2. OpenJarvis
cp apps/server/.env.example apps/server/.env   # imposta OPENJARVIS_API_KEY
npm run jarvis:up

# 3. Web app
cp apps/web/.env.example apps/web/.env.local   # incolla URL/key di Supabase e JARVIS_API_KEY
npm run dev
```

Apri http://localhost:3000, accedi con il magic link (in locale le email arrivano su http://127.0.0.1:54324).

## Deploy

- **Vercel**: progetto `jarvis` collegato al repo, Root Directory `apps/web`. Ogni push su `main` va in produzione, ogni branch ha la sua preview.
  Le variabili Supabase sono già impostate; `JARVIS_API_URL` e `JARVIS_API_KEY` vanno aggiunte quando il server OpenJarvis è raggiungibile.
- **Supabase**: progetto `jarvis` (eu-central-1), migration già applicate. Per lavorarci da CLI: `npx supabase link --project-ref bntasshwufkblzxvxbfg`, poi `npm run db:push`.
  In *Auth → URL Configuration* il Site URL e le Redirect URLs devono includere il dominio Vercel.
- **OpenJarvis**: progetto Vercel `jarvis-brain`, Root Directory `apps/brain`. Serve `GEMINI_API_KEY` (piano gratuito) o un'altra chiave di provider nelle env del progetto.
  Per i modelli locali vedi [apps/server/README.md](apps/server/README.md).

CI/CD non ancora configurata.

## Aggiornare OpenJarvis

```bash
git submodule update --remote vendor/openjarvis
git add vendor/openjarvis && git commit -m "chore: bump OpenJarvis"
```

## Licenza

Apache 2.0. OpenJarvis è dei suoi autori, vedi [NOTICE](NOTICE).
