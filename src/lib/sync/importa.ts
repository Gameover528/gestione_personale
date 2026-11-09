import { getDb } from "@/lib/cf";
import {
  colonneDi,
  dipendenzeDi,
  etichetta,
  ordinaPerDipendenze,
  tabelleUtente,
} from "@/lib/dati-utente";
import type { DatiSync } from "./config";

/*
  Sviluppo: scrive nel proprio database i dati arrivati da produzione.

  Non sta in un file "use server" apposta: lì ogni funzione esportata diventa
  chiamabile dal browser, e questa scrive righe con nomi di tabella e colonna
  presi da fuori. La chiama solo il ritorno del giro (api/sync/ritorno),
  dopo aver verificato stato, codice e PKCE.

  Le tabelle e le colonne usate nell'SQL sono sempre quelle che esistono nel
  database di sviluppo: quelle di produzione servono solo a sapere cosa
  confrontare, e quello che su sviluppo non c'è si salta, dicendolo.
*/

export interface RisultatoImport {
  riepilogo: Record<string, number>;
  /** Cose che non si sono potute copiare, con il motivo: di solito una migration mancante su dev. */
  avvisi: string[];
}

/**
 * Rimpiazza i dati di `devId` con quelli arrivati. Gli altri profili di test
 * restano intatti, e non toccando sessioni e account la sessione resta valida.
 *
 * Si riscrive solo `user_id`. Gli altri id (chiavi primarie, piatto_id,
 * scheda_id, ...) restano identici: sono UUID, coerenti fra loro, e le righe
 * del richiedente su dev sono già state tolte, quindi non collidono.
 */
export async function importaDatiSync(dati: DatiSync, devId: string): Promise<RisultatoImport> {
  const db = getDb();
  const [schemaDev, dipDev] = await Promise.all([colonneDi(db), dipendenzeDi(db)]);
  // Solo le tabelle che su dev sono dati della persona: sessioni e token non
  // entrano nemmeno se arrivassero.
  const tabelleDev = tabelleUtente(schemaDev);

  const avvisi: string[] = [];
  const piano: { tabella: string; colonne: string[]; righe: Record<string, unknown>[] }[] = [];
  for (const t of Array.isArray(dati.tabelle) ? dati.tabelle : []) {
    const colDev = tabelleDev.get(t?.nome);
    if (piano.some((p) => p.tabella === t?.nome)) continue;
    if (!colDev) {
      avvisi.push(`${t.nome}: la tabella non esiste su dev, non copiata. Manca una migration.`);
      continue;
    }
    // Sempre i nomi di dev: l'SQL non contiene niente che arrivi da fuori.
    const arrivate = Array.isArray(t.colonne) ? t.colonne : [];
    const colonne = colDev.filter((c) => c !== "user_id" && arrivate.includes(c));
    const perse = arrivate.filter((c) => !colDev.includes(c));
    if (perse.length > 0) {
      avvisi.push(`${t.nome}: su dev mancano ${perse.join(", ")}, non copiate. Manca una migration.`);
    }
    piano.push({ tabella: t.nome, colonne, righe: Array.isArray(t.righe) ? t.righe : [] });
  }

  const dipendenze = Array.isArray(dati.dipendenze) ? dati.dipendenze : [];
  const ordine = ordinaPerDipendenze(
    piano.map((p) => p.tabella),
    [...dipendenze, ...dipDev]
  );
  const perTabella = new Map(piano.map((p) => [p.tabella, p]));

  // Via i miei dati attuali su dev (solo i miei), dalle figlie alle madri, in
  // un colpo solo: o se ne vanno tutti o nessuno.
  await db.batch(
    [...ordine].reverse().map((t) => db.prepare(`delete from ${t} where user_id = ?`).bind(devId))
  );

  const riepilogo: Record<string, number> = {};
  for (const tabella of ordine) {
    const { colonne, righe } = perTabella.get(tabella)!;
    riepilogo[etichetta(tabella)] = righe.length;
    if (righe.length === 0) continue;

    const tutte = ["user_id", ...colonne];
    const stmt = db.prepare(
      `insert into ${tabella} (${tutte.join(", ")}) values (${tutte.map(() => "?").join(", ")})`
    );
    // Lotti da 100: ogni chiamata a D1 conta nel limite per richiesta, e con
    // lotti piccoli un utente con un anno di diario lo sfiorerebbe.
    const LOTTO = 100;
    for (let i = 0; i < righe.length; i += LOTTO) {
      await db.batch(
        righe
          .slice(i, i + LOTTO)
          .map((r) => stmt.bind(devId, ...colonne.map((c) => valore(r?.[c]))))
      );
    }
  }

  // Il nome del profilo fa parte "del mio profilo": lo allineo a produzione.
  // Email, password, ruolo e stato dell'account su dev restano quelli di dev.
  await db
    .prepare("update users set nome = ? where id = ?")
    .bind(typeof dati.nome === "string" ? dati.nome : null, devId)
    .run();

  return { riepilogo, avvisi };
}

/** Solo valori che D1 sa salvare: un oggetto arrivato per sbaglio diventa null. */
function valore(v: unknown): string | number | null {
  if (typeof v === "string" || typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  return null;
}
