import { ArrowDown, ArrowUp, Check } from "lucide-react";
import { esitoObiettivo, type Obiettivo } from "../types";
import { cn } from "@/lib/utils";

const ESITI = {
  ok: { parola: "rispettato", Icona: Check, classe: "text-success-testo" },
  oltre: { parola: "superato", Icona: ArrowUp, classe: "text-destructive" },
  mancante: { parola: "non raggiunto", Icona: ArrowDown, classe: "text-destructive" },
} as const;

/**
 * L'obiettivo di un nutriente e com'è andata: "max 60 · superato".
 *
 * Prima l'esito era solo il colore del numero, verde o rosso: chi non
 * distingue i due colori, o guarda lo schermo al sole, non aveva modo di
 * saperlo. Qui lo dicono una parola e un'icona, e il colore resta come
 * rinforzo. La freccia dice anche da che parte: sopra un massimo, sotto un
 * minimo.
 */
export function EsitoObiettivo({
  valore,
  obiettivo,
  formato = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)),
  className,
}: {
  valore: number;
  obiettivo: Pick<Obiettivo, "nutriente" | "valore" | "tipo">;
  /** Come scrivere il valore dell'obiettivo. */
  formato?: (v: number) => string;
  className?: string;
}) {
  const { parola, Icona, classe } = ESITI[esitoObiettivo(valore, obiettivo)];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap text-xs", classe, className)}>
      <Icona className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {obiettivo.tipo === "max" ? "max" : "min"} {formato(obiettivo.valore)} · {parola}
    </span>
  );
}
