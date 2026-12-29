"use client";

import { useEffect } from "react";
import { rispedisciSerie } from "../allenamenti";
import { dimenticaSeUguale, elencoNonInviate, leggiNonInviata } from "../serieNonInviate";
import { useToast } from "@/core/components/Toast";

/**
 * Rispedisce le serie rimaste sul telefono, da qualunque pagina dell'app.
 *
 * Un allenamento finito di solito non si riapre: se a rispedire fosse solo la
 * sua pagina, il numero scritto in palestra senza rete resterebbe lì per
 * sempre. Sta nella cornice dell'app e non fa nessuna chiamata finché non c'è
 * qualcosa in attesa.
 */
export function RinvioSerie() {
  const toast = useToast();

  useEffect(() => {
    let inCorso = false;
    async function rispedisci() {
      if (inCorso) return;
      const elenco = elencoNonInviate();
      if (elenco.length === 0) return;
      inCorso = true;
      let salvate = 0;
      try {
        for (const { id } of elenco) {
          // Riletta ogni volta: mentre si spediscono le altre, questa può
          // essere stata corretta o salvata dalla pagina dell'allenamento, e
          // la copia di prima rimetterebbe il numero sbagliato.
          const voce = leggiNonInviata(id);
          if (!voce) continue;
          const esito = await rispedisciSerie(id, voce.prima, voce.valori);
          // "assente" non si toglie: può essere di un altro account che usa
          // questo telefono, e scade da sola.
          if (esito === "assente") continue;
          if (dimenticaSeUguale(id, voce.quando) && esito === "salvata") salvate++;
        }
      } catch {
        // Ancora senza rete: si riprova alla prossima occasione.
      } finally {
        inCorso = false;
      }
      if (salvate > 0) {
        toast({
          messaggio:
            salvate === 1
              ? "Una serie rimasta sul telefono ora è salvata."
              : `${salvate} serie rimaste sul telefono ora sono salvate.`,
        });
      }
    }
    const visibile = () => {
      if (document.visibilityState === "visible") void rispedisci();
    };
    void rispedisci();
    window.addEventListener("online", rispedisci);
    document.addEventListener("visibilitychange", visibile);
    return () => {
      window.removeEventListener("online", rispedisci);
      document.removeEventListener("visibilitychange", visibile);
    };
  }, [toast]);

  return null;
}
