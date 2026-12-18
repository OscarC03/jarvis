import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { Chat } from "@/components/chat";

async function UserBar() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email as string | undefined;

  return (
    <div className="flex items-center gap-3 text-sm text-neutral-400">
      <span>{email}</span>
      <form action="/auth/signout" method="post">
        <button type="submit" className="underline hover:text-neutral-200">
          Esci
        </button>
      </form>
    </div>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center gap-6 p-6">
      <header className="flex w-full max-w-3xl items-center justify-between">
        <h1 className="text-xl font-semibold tracking-widest text-cyan-400">J.A.R.V.I.S</h1>
        <Suspense fallback={null}>
          <UserBar />
        </Suspense>
      </header>
      <Chat />
    </main>
  );
}
