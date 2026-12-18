"use client";

import { useActionState } from "react";
import { sendMagicLink, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendMagicLink, {
    status: "idle",
  });

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email" className="text-sm text-neutral-400">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 outline-none focus:border-cyan-400"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-cyan-500 px-3 py-2 font-medium text-black disabled:opacity-50"
      >
        {pending ? "Invio…" : "Inviami il link di accesso"}
      </button>
      {state.message && (
        <p className={state.status === "error" ? "text-sm text-red-400" : "text-sm text-emerald-400"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
