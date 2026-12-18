import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-3xl font-semibold tracking-widest text-cyan-400">J.A.R.V.I.S</h1>
      <Suspense fallback={null}>
        {searchParams.then(({ next }) => (
          <LoginForm next={typeof next === "string" ? next : "/"} />
        ))}
      </Suspense>
    </main>
  );
}
