"use client";

import {
  NUTRIENTI,
  VALORI_ZERO,
  esitoObiettivo,
  type GiornoValori,
  type Nutriente,
  type Obiettivo,
} from "../types";
import { cn } from "@/lib/utils";
import { barraValoreClass } from "@/core/components/controls";
import { EsitoObiettivo } from "../components/EsitoObiettivo";

/** Nutrienti in grammi: le calorie stanno nella parte sinistra del riquadro. */
const MOSTRATI: Nutriente[] = ["proteine", "carboidrati", "grassi", "fibre"];

/**
 * Media dei macronutrienti sui giorni registrati, confrontata con gli
 * obiettivi.
 *
 * Non carica niente da sé: riceve i dati già presi dal riquadro che la
 * contiene, che sono gli stessi delle calorie — sono due letture dello stesso
 * periodo e chiederle due volte era una richiesta sprecata.
 */
export function MedieMacro({
  dati,
  obiettivi,
}: {
  dati: GiornoValori[];
  obiettivi: Obiettivo[];
}) {
  const registrati = dati.length;

  if (registrati === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nessun pasto registrato negli ultimi giorni.
      </p>
    );
  }

  const medie = { ...VALORI_ZERO };
  for (const g of dati) for (const nu of NUTRIENTI) medie[nu.value] += g[nu.value];
  for (const nu of NUTRIENTI) medie[nu.value] /= registrati;

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Media al giorno
      </p>

      <ul className="space-y-2.5">
        {MOSTRATI.map((n) => {
          const meta = NUTRIENTI.find((x) => x.value === n)!;
          const media = medie[n];
          const ob = obiettivi.find((o) => o.nutriente === n);
          const target = ob && ob.valore > 0 ? ob : null;
          const rispettato = target ? esitoObiettivo(media, target) === "ok" : null;
          const perc = target ? Math.min(100, (media / target.valore) * 100) : 0;

          return (
            <li key={n}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="shrink-0">{meta.label}</span>
                {/* Nella colonna stretta l'esito scende intero sotto il
                    valore, invece di uscire dal riquadro. */}
                <span className="flex min-w-0 flex-wrap items-baseline justify-end gap-x-2">
                  <span className="whitespace-nowrap font-semibold">
                    {media.toFixed(1)}
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      {meta.unita}
                    </span>
                  </span>
                  {target ? (
                    <EsitoObiettivo valore={media} obiettivo={target} />
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      nessun obiettivo
                    </span>
                  )}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-accent">
                <div
                  className={cn(
                    barraValoreClass,
                    target
                      ? rispettato
                        ? "bg-success"
                        : "bg-destructive"
                      : "bg-muted-foreground/40"
                  )}
                  // Senza obiettivo la barra non ha un riferimento: resta piena
                  // in grigio, come indicatore neutro.
                  style={{ width: `${target ? perc : 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
