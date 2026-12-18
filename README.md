# J.A.R.V.I.S

Assistente personale in stile J.A.R.V.I.S, costruito sopra [OpenJarvis](https://github.com/open-jarvis/OpenJarvis)
(Stanford, Apache 2.0): web app Next.js su Vercel, dati e autenticazione su Supabase, "cervello" OpenJarvis + Ollama.

Dettagli in [docs/architecture.md](docs/architecture.md).

## Struttura

```
apps/web/          Next.js 16 (App Router, TypeScript, Tailwind 4) → Vercel
apps/server/       docker compose per OpenJarvis + Ollama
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

- **Vercel**: importa il repo, *Root Directory* `apps/web`, framework Next.js. Variabili: vedi `apps/web/.env.example`.
- **Supabase**: collega il progetto con l'integrazione Vercel (sincronizza le env), poi `npx supabase link` e `npm run db:push`.
  In *Auth → URL Configuration* aggiungi il dominio Vercel a Site URL e Redirect URLs.
- **OpenJarvis**: vedi [apps/server/README.md](apps/server/README.md).

CI/CD non ancora configurata.

## Aggiornare OpenJarvis

```bash
git submodule update --remote vendor/openjarvis
git add vendor/openjarvis && git commit -m "chore: bump OpenJarvis"
```

## Licenza

Apache 2.0. OpenJarvis è dei suoi autori, vedi [NOTICE](NOTICE).
