"use client";

import { useActionState } from "react";
import { Loader2, Lock } from "lucide-react";
import { loginAdminAction, type LoginFormState } from "./actions";

interface LoginFormProps {
  initialError?: string | null;
}

export function LoginForm({ initialError = null }: LoginFormProps) {
  const initialState: LoginFormState = { error: initialError };
  const [state, formAction, isPending] = useActionState(loginAdminAction, initialState);

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.error && (
        <div
          role="alert"
          className="border border-terracota/50 bg-terracota/10 px-4 py-3 text-sm text-cafe"
        >
          {state.error}
        </div>
      )}

      <div>
        <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium text-cafe">
          E-mail
        </label>
        <input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          placeholder="contato@aromaseu.com.br"
          className="h-12 w-full border border-areia bg-marfim-claro px-3.5 text-base text-cafe placeholder:text-cafe-suave/60 focus:border-oliva-profundo focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium text-cafe">
          Senha
        </label>
        <input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
          className="h-12 w-full border border-areia bg-marfim-claro px-3.5 text-base text-cafe placeholder:text-cafe-suave/60 focus:border-oliva-profundo focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-oliva-profundo px-6 text-sm font-medium tracking-wide text-marfim-claro transition-colors hover:bg-cafe disabled:opacity-60"
      >
        {isPending ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            Entrando...
          </>
        ) : (
          <>
            <Lock size={16} />
            Entrar no painel
          </>
        )}
      </button>
    </form>
  );
}
