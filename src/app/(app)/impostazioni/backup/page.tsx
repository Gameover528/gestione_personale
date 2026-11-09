import { cookies } from "next/headers";
import { Download } from "lucide-react";
import { Card, CardTitle, PageHeader } from "@/core/components/ui";
import { requireSessionUser } from "@/lib/auth/session";
import { SincronizzaProdSuDev } from "@/modules/impostazioni/components/SincronizzaProdSuDev";
import { getAmbiente } from "@/core/versioni/ambiente";
import { COOKIE_ESITO, type EsitoSync } from "@/lib/sync/config";

/** L'esito lasciato dal ritorno della copia, se c'è e se si legge. */
async function esitoSync(): Promise<EsitoSync | null> {
  const grezzo = (await cookies()).get(COOKIE_ESITO)?.value;
  if (!grezzo) return null;
  try {
    const e = JSON.parse(grezzo) as EsitoSync;
    return typeof e?.ok === "boolean" ? e : null;
  } catch {
    return null;
  }
}

export default async function BackupPage() {
  const user = await requireSessionUser();
  // La copia da produzione esiste solo su sviluppo (e in locale).
  const sync = user.ruolo === "superadmin" && getAmbiente() === "dev";
  const esito = sync ? await esitoSync() : null;

  return (
    <div>
      <PageHeader
        title="Backup dati"
        description="Scarica una copia dei tuoi dati."
      />
      <div className="space-y-6">
        <Card>
          <CardTitle>Esporta i tuoi dati</CardTitle>
          <p className="mt-2 text-sm text-muted-foreground">
            Genera un file JSON con tutti i tuoi dati: bollette e abbonamenti,
            diario, piatti, allenamenti e schede, pesate, obiettivi e
            preferenze. In testa al file c&apos;è quante righe ci sono di
            ciascuna cosa. Non include gli allegati PDF (restano su Workers KV).
          </p>
          <a
            href="/api/backup"
            className="mt-3 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            <Download className="h-4 w-4" />
            Scarica backup (JSON)
          </a>
        </Card>

        {sync && <SincronizzaProdSuDev esito={esito} emailQui={user.email} />}
      </div>
    </div>
  );
}
