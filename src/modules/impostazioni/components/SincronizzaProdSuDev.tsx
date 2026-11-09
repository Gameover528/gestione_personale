"use client";

import { useFormStatus } from "react-dom";
import { RefreshCw } from "lucide-react";
import { avviaSincronizzazioneAction } from "../sync";
import { Card, CardTitle } from "@/core/components/ui";
import { bottoneClass } from "@/core/components/controls";
import type { EsitoSync } from "@/lib/sync/config";

/** I motivi in parole: dall'esito arriva solo un codice, mai testo libero. */
function messaggio(esito: EsitoSync, emailQui: string): string {
  switch (esito.errore) {
    case "annullato":
      return "Hai annullato su produzione: non è stato copiato niente.";
    case "stato":
      return "La richiesta tornata non è quella partita da qui: era scaduta o è stata aperta in un'altra scheda. Riparti da «Sincronizza ora».";
    case "scambio":
      return "Produzione non ha consegnato i dati. Il consenso vale un minuto: riparti da «Sincronizza ora».";
    case "email":
      return `Su produzione sei entrato come ${esito.email ?? "un altro account"}, qui come ${emailQui}: per non mescolare due account non è stato copiato niente.`;
    case "permessi":
      return "La copia è riservata al superadmin.";
    default:
      return "I dati sono arrivati, ma la scrittura su sviluppo si è interrotta. Riprova: si ricomincia da capo.";
  }
}

function Bottone() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${bottoneClass} mt-3`}>
      <RefreshCw className="h-4 w-4" />
      {pending ? "Apro produzione…" : "Sincronizza ora"}
    </button>
  );
}

export function SincronizzaProdSuDev({
  esito,
  emailQui,
}: {
  esito: EsitoSync | null;
  emailQui: string;
}) {
  return (
    <Card>
      <CardTitle>Porta i miei dati da produzione (solo superadmin)</CardTitle>
      <p className="mt-2 text-sm text-muted-foreground">
        Copia su sviluppo i dati del tuo account di produzione, per provare con
        dati veri. Si apre produzione, dove confermi con «Consenti», e poi si
        torna qui: sviluppo non ha accesso al database di produzione, riceve
        solo i tuoi dati e solo dopo il consenso. Rimpiazza le tue righe: gli
        altri profili di prova restano intatti e la sessione resta valida. Non
        copia gli allegati PDF.
      </p>
      <form action={avviaSincronizzazioneAction}>
        <Bottone />
      </form>

      {esito && !esito.ok && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {messaggio(esito, emailQui)}
        </p>
      )}
      {esito?.avvisi && esito.avvisi.length > 0 && (
        <div className="mt-3 rounded-md border border-warning/50 bg-warning/10 p-3 text-sm">
          <p className="mb-1 font-medium">Copiato, ma non tutto:</p>
          <ul className="list-disc space-y-0.5 pl-5">
            {esito.avvisi.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {esito?.ok && esito.riepilogo && (
        <div role="status" className="mt-3 text-sm text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">Fatto:</p>
          <ul className="space-y-0.5">
            {Object.entries(esito.riepilogo).map(([tabella, count]) => (
              <li key={tabella}>
                {tabella}: {count}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
