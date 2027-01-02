import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

async function Login() {
  if (await getSession()) redirect("/");

  return (
    <div className="w-full max-w-sm anim-fade-up">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500 text-base font-bold text-white shadow-[0_10px_24px_-10px_rgba(249,115,22,0.8)]">SD</div>
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--card-muted)]">SD Kemala Bhayangkara 04 AKPOL</p>
        <h1 className="mt-2 text-2xl font-semibold text-[var(--card-fg)]">Masuk Akun</h1>
        <p className="mt-1 text-sm text-[var(--card-muted)]">Pendataan Klub Ekstrakurikuler PJOK</p>
      </div>
      <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-6 shadow-sm">
        <LoginForm />
      </div>
      <p className="mt-4 text-center text-xs text-[var(--card-muted)]">Untuk admin, pelatih, murid, dan guru PJOK.</p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--content)] p-6 text-[var(--foreground)]">
      <Suspense fallback={<p className="text-sm text-[var(--card-muted)]">Memuat...</p>}>
        <Login />
      </Suspense>
    </main>
  );
}
