import "server-only";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Client Supabase per Server Components, Server Actions e Route Handlers.
 * Crearne uno nuovo a ogni richiesta: non va mai condiviso tra richieste.
 */
export async function createClient() {
  // Supabase legge Date.now() per la scadenza della sessione: con Cache Components
  // va segnalato come IO, altrimenti il prerender fallisce.
  await io();
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseEnv.url(), supabaseEnv.publishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Chiamato da un Server Component: i cookie non sono scrivibili qui.
          // Il refresh della sessione lo fa già src/proxy.ts.
        }
      },
    },
  });
}
