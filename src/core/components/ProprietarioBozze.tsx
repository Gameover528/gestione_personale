"use client";

import { usaBozzeDi } from "@/core/bozza";

/**
 * Dice alle bozze di chi sono. Sta in testa alla cornice dell'app e lo fa
 * mentre disegna, non in un effetto: gli effetti dei moduli dentro la pagina,
 * che leggono le bozze, partirebbero prima del suo.
 */
export function ProprietarioBozze({ utente }: { utente: string }) {
  usaBozzeDi(utente);
  return null;
}
