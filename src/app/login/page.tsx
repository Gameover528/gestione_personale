"use client";

import { use, useActionState } from "react";
import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { loginAction, type LoginResult } from "@/lib/auth/actions";
import { destinazioneSicura } from "@/lib/auth/destinazione";
import { MessaggioErrore } from "@/core/components/MessaggioErrore";

const initialState: LoginResult = {};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = use(searchParams);
  const destinazione = destinazioneSicura(Array.isArray(next) ? next[0] : next);
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-lg border bg-card p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <LayoutGrid className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold">Gestione Personale</h1>
          <p className="text-sm text-muted-foreground">Accedi al tuo spazio</p>
        </div>

        <form action={formAction} className="flex flex-col gap-4">
          {/* Dove tornare dopo il login: messo qui dal middleware. */}
          {destinazione && <input type="hidden" name="next" value={destinazione} />}
          <div className="flex flex-col gap-1">
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              aria-invalid={state.datiErrati || undefined}
              aria-describedby={state.datiErrati ? "errore-login" : undefined}
              className="rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary-anello"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              aria-invalid={state.datiErrati || undefined}
              aria-describedby={state.datiErrati ? "errore-login" : undefined}
              minLength={6}
              className="rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary-anello"
            />
          </div>

          <MessaggioErrore
            id="errore-login"
            campo={state.datiErrati ? "email" : undefined}
            tentativo={state}
          >
            {state.error}
          </MessaggioErrore>

          <button
            type="submit"
            disabled={isPending}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            {isPending ? "Attendere..." : "Accedi"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Non hai un accesso?{" "}
          <Link href="/registrati" className="text-primary-testo hover:underline">
            Chiedilo
          </Link>
        </p>
      </div>
    </div>
  );
}
