# Architettura

```
Browser ──► apps/web (Next.js su Vercel)
              │  auth + dati ──► Supabase (Postgres, Auth, RLS)
              │  /api/chat (server) ──► apps/brain: OpenJarvis su Vercel (FastAPI) ──► Gemini / Anthropic / OpenAI
```

| Pezzo | Dove gira | Ruolo |
|---|---|---|
| `apps/web` | Vercel | UI, login con magic link, API route che fa da proxy verso OpenJarvis e salva la cronologia |
| `supabase/` | Supabase | Schema (`profiles`, `conversations`, `messages`) con RLS per utente, config auth |
| `apps/brain` | Vercel (Python Function) | Server OpenJarvis con engine cloud, API compatibile OpenAI. Produzione |
| `apps/server` | macchina propria / host con container | Server OpenJarvis + Ollama per modelli locali. Alternativa per sviluppo o self-hosting |
| `vendor/openjarvis` | submodule | Sorgente di OpenJarvis fissato a un commit, usato per costruire l'immagine del server |

Scelte:

- **OpenJarvis come submodule, non come fork.** Restiamo allineati all'upstream con `git submodule update --remote`
  e teniamo il nostro codice separato. Se servono patch al core, si passa a un fork e si punta il submodule lì.
- **La chiave di OpenJarvis non arriva mai al browser.** Il client parla solo con `/api/chat`, che verifica
  la sessione Supabase e poi chiama OpenJarvis con `JARVIS_API_KEY`.
- **Cronologia su Supabase, non nel server OpenJarvis**, così la web app resta stateless e la memoria
  conversazionale è per utente con RLS.
- **OpenJarvis su Vercel con modelli cloud.** Vercel non fa girare Ollama e ha disco effimero: `apps/brain`
  usa solo l'engine cloud e non tiene stato. Escludiamo `datasets`/`pyarrow` (servono solo ai benchmark)
  per stare nel limite di dimensione delle funzioni: ~235 MB invece di ~465 MB.
- **Niente CI/CD per ora**: Vercel fa build e preview dal collegamento Git; la pipeline si decide più avanti.
