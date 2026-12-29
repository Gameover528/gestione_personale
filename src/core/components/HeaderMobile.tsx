"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { ChevronDown, LogOut, SlidersHorizontal, UserCog } from "lucide-react";
import {
  macroAree,
  getMacroAreaForPath,
  hrefForMacroArea,
} from "@/core/modules/registry";
import { ThemeToggle } from "@/core/theme/ThemeToggle";
import { svuotaBozze } from "@/core/bozza";
import { useDialogoModale } from "@/core/components/Modale";
import { vociFuoriBarra } from "@/core/navigazione/barra";
import type { Ruolo } from "@/lib/auth/roles";
import { cn, iniziali } from "@/lib/utils";

/**
 * Intestazione su telefono: a sinistra l'area (si toccano il nome e la
 * freccia per cambiarla), a destra il profilo.
 *
 * Con la navigazione spostata in basso qui non serve più il menu a panino:
 * quello che stava nel pannello scorrevole — cambio area, profilo, tema,
 * uscita — sta in due fogli che salgono dal basso, dove arriva il pollice.
 */
export function HeaderMobile({
  userEmail,
  userNome,
  ruolo,
}: {
  userEmail?: string;
  userNome?: string | null;
  ruolo?: Ruolo;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [aperto, setAperto] = useState<"aree" | "profilo" | null>(null);

  const area = getMacroAreaForPath(pathname) ?? macroAree[0];
  const AreaIcon = area.icon;
  const altrePagine = vociFuoriBarra(area, ruolo);

  function vaiAll(id: string) {
    const scelta = macroAree.find((a) => a.id === id);
    setAperto(null);
    if (scelta) router.push(hrefForMacroArea(scelta));
  }

  return (
    <header className="flex items-center justify-between gap-2 border-b bg-card px-3 py-2 lg:hidden">
      <button
        onClick={() => setAperto("aree")}
        aria-expanded={aperto === "aree"}
        aria-label={`Sezione: ${area.label}. Cambia sezione`}
        className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 transition active:bg-accent"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <AreaIcon className="h-4 w-4" />
        </span>
        <span className="truncate font-semibold">{area.label}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>

      <button
        onClick={() => setAperto("profilo")}
        aria-expanded={aperto === "profilo"}
        aria-label="Profilo e impostazioni"
        className="flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {iniziali(userNome, userEmail)}
        </span>
      </button>

      {aperto === "aree" && (
        <Foglio titolo="Vai a" onChiudi={() => setAperto(null)}>
          {macroAree.map((a) => {
            const Icon = a.icon;
            const corrente = a.id === area.id;
            return (
              <button
                key={a.id}
                onClick={() => vaiAll(a.id)}
                aria-current={corrente ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition active:bg-accent",
                  corrente && "font-semibold text-primary-testo"
                )}
              >
                <Icon className="h-5 w-5" />
                {a.label}
              </button>
            );
          })}
          {/*
            Le pagine dell'area che non hanno posto nella barra in basso. Senza
            questo elenco, da telefono non c'era modo di arrivarci.
          */}
          {altrePagine.length > 0 && (
            <div className="mt-1 border-t pt-1">
              <p className="px-4 pb-1 pt-2 text-xs font-medium text-muted-foreground">
                Altre pagine di {area.label}
              </p>
              {altrePagine.map((v) => {
                const Icon = v.icon;
                const corrente = pathname === v.href || pathname.startsWith(v.href + "/");
                return (
                  <Link
                    key={v.href}
                    href={v.href}
                    onClick={() => setAperto(null)}
                    aria-current={corrente ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 text-sm transition active:bg-accent",
                      corrente && "font-semibold text-primary-testo"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {v.label}
                  </Link>
                );
              })}
            </div>
          )}
        </Foglio>
      )}

      {aperto === "profilo" && (
        <Foglio onChiudi={() => setAperto(null)}>
          <div className="flex items-center gap-3 border-b px-4 pb-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {iniziali(userNome, userEmail)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">
                {userNome?.trim() || userEmail || "Profilo"}
              </span>
              {userNome?.trim() && userEmail && (
                <span className="block truncate text-xs text-muted-foreground">
                  {userEmail}
                </span>
              )}
            </span>
            <ThemeToggle />
          </div>

          <Link
            href="/impostazioni/profilo"
            onClick={() => setAperto(null)}
            className="flex items-center gap-3 px-4 py-3 text-sm transition active:bg-accent"
          >
            <UserCog className="h-5 w-5 text-muted-foreground" />
            Impostazioni profilo
          </Link>
          <Link
            href="/impostazioni/preferenze"
            onClick={() => setAperto(null)}
            className="flex items-center gap-3 px-4 py-3 text-sm transition active:bg-accent"
          >
            <SlidersHorizontal className="h-5 w-5 text-muted-foreground" />
            Preferenze moduli
          </Link>
          <form action="/auth/signout" method="post" onSubmit={svuotaBozze} className="border-t">
            <button
              type="submit"
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition active:bg-accent"
            >
              <LogOut className="h-5 w-5 text-muted-foreground" />
              Esci
            </button>
          </form>
        </Foglio>
      )}
    </header>
  );
}

/**
 * Foglio che sale dal basso: un menu ancorato in cima allo schermo
 * costringerebbe a spostare la mano proprio nell'interfaccia pensata per il
 * pollice.
 */
function Foglio({
  titolo,
  onChiudi,
  children,
}: {
  titolo?: string;
  onChiudi: () => void;
  children: React.ReactNode;
}) {
  // Stessa base delle finestre (Modale.tsx): <dialog> nativo, focus dentro il
  // foglio, pagina sotto inerte, ritorno del focus al pulsante che l'ha aperto.
  // Qui il pannello resta ancorato in basso, dove arriva il pollice.
  const { ref, onClickVelo } = useDialogoModale(onChiudi);

  return (
    <dialog
      ref={ref}
      onClick={onClickVelo}
      aria-label={titolo ?? "Profilo"}
      /*
        overflow-clip: a scorrere è il pannello, non il <dialog>. Mentre il
        foglio sale parte sotto lo schermo, e il browser scorreva il <dialog>
        per mostrare il primo pulsante: il foglio saltava in cima e poi
        ridiscendeva. Non overflow-hidden, che taglia ma si lascia ancora
        scorrere dal focus.
      */
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none flex-col justify-end overflow-clip bg-transparent p-0 text-foreground backdrop:bg-black/50 motion-safe:backdrop:animate-velo-entra open:flex"
    >
      {/* Sale dal bordo in basso: dice da dove arriva e dove si richiude. */}
      <div className="relative max-h-[80vh] overflow-y-auto rounded-t-lg border-t bg-card pb-[env(safe-area-inset-bottom)] pt-3 shadow-xl motion-safe:animate-foglio-su">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-muted" aria-hidden />
        {titolo && (
          <p className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {titolo}
          </p>
        )}
        {children}
      </div>
    </dialog>
  );
}
