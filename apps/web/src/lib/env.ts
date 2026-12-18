/**
 * Lettura centralizzata delle variabili d'ambiente.
 * Le NEXT_PUBLIC_* finiscono nel bundle client; le altre restano solo lato server.
 */

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Variabile d'ambiente mancante: ${name}`);
  }
  return value;
}

export const supabaseEnv = {
  url: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  // L'integrazione Vercel ↔ Supabase può esporre la publishable key o la vecchia anon key.
  publishableKey: () =>
    required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
};

export const jarvisEnv = {
  apiUrl: () => required("JARVIS_API_URL", process.env.JARVIS_API_URL).replace(/\/+$/, ""),
  apiKey: () => required("JARVIS_API_KEY", process.env.JARVIS_API_KEY),
  // Il server OpenJarvis richiede sempre il campo `model`.
  model: () => process.env.JARVIS_MODEL || "gemini-3.5-flash-lite",
};
