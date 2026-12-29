"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { login } from "./actions";

export function LoginForm() {
  const [error, action, pending] = useActionState(login, undefined);
  const [show, setShow] = useState(false);

  return (
    <form action={action} className="flex w-full flex-col gap-4">
      <label className="block">
        <span className="mb-1.5 block text-sm text-[var(--card-muted)]">Username</span>
        <input
          id="username"
          name="username"
          required
          autoComplete="username"
          className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-soft)] px-3 py-2.5 text-sm text-[var(--card-fg)] outline-none transition-all placeholder:text-[var(--card-muted)] focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
        />
      </label>
      <div className="block">
        <label htmlFor="password" className="mb-1.5 block text-sm text-[var(--card-muted)]">Password</label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            required
            autoComplete="current-password"
            className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-soft)] px-3 py-2.5 pr-10 text-sm text-[var(--card-fg)] outline-none transition-all placeholder:text-[var(--card-muted)] focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="press absolute inset-y-0 right-0 flex items-center px-3 text-[var(--card-muted)] hover:text-[var(--card-fg)]"
            aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <label className="flex w-fit items-center gap-2 text-sm text-[var(--card-muted)]">
        <input type="checkbox" name="remember" value="1" className="h-4 w-4 rounded-full border-[var(--card-border)] accent-orange-500" />
        <span>Ingat saya</span>
      </label>
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="press mt-1 inline-flex w-full items-center justify-center rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)] disabled:opacity-60"
      >
        {pending ? "Masuk..." : "Masuk"}
      </button>
    </form>
  );
}
