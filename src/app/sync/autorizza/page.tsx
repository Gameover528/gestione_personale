import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { DatabaseBackup } from "lucide-react";
import { requireSessionUser } from "@/lib/auth/session";
import { getAmbiente } from "@/core/versioni/ambiente";
import { eLocale, ritornoAmmesso } from "@/lib/sync/config";
import { autorizzaSync } from "../azioni";

/**
 * Produzione: «Copiare i tuoi dati sull'ambiente di sviluppo?»
 *
 * È il passaggio che sostituisce il binding DB_PROD: sviluppo non legge più
 * produzione, chiede, e qui si decide. Serve essere entrati in produzione come
 * superadmin; chi non lo è passa dal login e torna, come per le chat.
 */

function Rifiuto({ motivo }: { motivo: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-lg border bg-card p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold">Richiesta non valida</h1>
        <p className="mt-3 text-sm text-muted-foreground">{motivo}</p>
        <p className="mt-3 text-xs text-muted-foreground">
          Non è stato copiato niente. Puoi chiudere questa pagina.
        </p>
      </div>
    </div>
  );
}

export default async function AutorizzaSyncPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const host = (await headers()).get("host");
  if (getAmbiente() !== "prod" && !eLocale(host)) notFound();

  const p = await searchParams;
  const uno = (k: string) => (Array.isArray(p[k]) ? p[k][0] : p[k]) ?? "";
  const ritorno = uno("ritorno");
  const state = uno("state");
  const challenge = uno("code_challenge");

  // Prima di tutto l'indirizzo di ritorno: finché non è quello di sviluppo
  // non si rimanda niente da nessuna parte, nemmeno un errore.
  if (!ritornoAmmesso(ritorno, host)) {
    return <Rifiuto motivo="L'indirizzo a cui tornare non è quello dell'ambiente di sviluppo." />;
  }
  if (!state || state.length > 100 || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
    return <Rifiuto motivo="Mancano i dati della richiesta. Riparti da «Sincronizza ora» su sviluppo." />;
  }

  const utente = await requireSessionUser();
  if (utente.ruolo !== "superadmin") {
    return <Rifiuto motivo="La copia verso sviluppo è riservata al superadmin." />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md rounded-lg border bg-card p-8 shadow-sm">
        <div className="mb-5 flex flex-col items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary-testo">
            <DatabaseBackup className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold">Copiare i tuoi dati su sviluppo?</h1>
          <p className="text-sm text-muted-foreground">
            L&apos;ambiente di sviluppo chiede una copia dei dati del tuo account
            di produzione, per provare l&apos;app con dati veri.
          </p>
        </div>

        <div className="rounded-md border bg-muted/40 p-4 text-sm">
          <ul className="space-y-1 text-muted-foreground">
            <li>· si copiano solo i dati di <strong className="text-foreground">{utente.email}</strong></li>
            <li>· su sviluppo sostituiscono i tuoi dati di prova</li>
            <li>· su produzione non cambia niente</li>
            <li>· gli allegati PDF restano qui</li>
          </ul>
        </div>

        <form action={autorizzaSync} className="mt-6 flex gap-3">
          <input type="hidden" name="ritorno" value={ritorno} />
          <input type="hidden" name="state" value={state} />
          <input type="hidden" name="code_challenge" value={challenge} />
          {/* Classi per intero: controls.tsx è un modulo client e da una
              pagina server le sue costanti arrivano come riferimenti, non
              come testo. */}
          <button
            type="submit"
            name="decisione"
            value="consenti"
            className="min-h-11 flex-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 lg:min-h-0"
          >
            Consenti
          </button>
          <button
            type="submit"
            name="decisione"
            value="rifiuta"
            className="min-h-11 flex-1 rounded-md border px-4 py-2 text-sm font-medium transition hover:bg-accent lg:min-h-0"
          >
            Annulla
          </button>
        </form>
      </div>
    </div>
  );
}
