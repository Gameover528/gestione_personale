/**
 * Copia dei propri dati da produzione a sviluppo, senza che sviluppo veda il
 * database di produzione.
 *
 * Prima il Worker di sviluppo aveva il binding DB_PROD: lettura e scrittura
 * sull'intero database di produzione, con la "sola lettura" affidata a una
 * convenzione. Un difetto qualunque del codice di sviluppo, che si pubblica a
 * ogni push, esponeva i dati sanitari di tutti. Adesso sviluppo non ha
 * nessun accesso a produzione: chiede, e produzione risponde solo con i dati
 * di chi ha dato il consenso, una volta.
 *
 * Il giro è lo stesso delle chat collegate (codice monouso + PKCE):
 * 1. su sviluppo "Sincronizza ora" prepara una sfida PKCE e manda il browser
 *    alla pagina di consenso di produzione;
 * 2. su produzione, da superadmin entrato, si preme "Consenti": nasce un codice
 *    che vale 60 secondi e torna a sviluppo, solo all'indirizzo qui sotto;
 * 3. sviluppo scambia codice e verifier con POST /api/sync/esporta e riceve i
 *    dati di quella persona, che scrive nel proprio database.
 *
 * Gli indirizzi sono scritti qui e non in una variabile d'ambiente apposta:
 * l'elenco di dove può finire un codice deve stare nel codice che si rivede,
 * non in una configurazione che si cambia senza che nessuno lo noti.
 */

/** Dove gira produzione. */
export const ORIGINE_PROD = "https://gestione-personale.personalmanage.workers.dev";

/** L'unico indirizzo a cui produzione rimanda un codice. */
export const RITORNO_DEV =
  "https://gestione-personale-dev.personalmanage.workers.dev/api/sync/ritorno";

export const PERCORSO_RITORNO = "/api/sync/ritorno";
export const PERCORSO_ESPORTA = "/api/sync/esporta";
export const PERCORSO_CONSENSO = "/sync/autorizza";

/**
 * L'ambito dei codici di questo giro, nella stessa tabella dei codici OAuth.
 * Un codice nato qui non si scambia con un token per le chat, e viceversa:
 * lo controllano tutti e due i lati.
 */
export const AMBITO_SYNC = "sync-dev";

/** Il cookie con stato e verifier, fra la partenza da sviluppo e il ritorno. */
export const COOKIE_SYNC = "sync_prod";

/** Il cookie con l'esito, letto una volta dalla pagina del backup. */
export const COOKIE_ESITO = "sync_esito";

/**
 * In locale (`next dev`) una sola istanza fa da produzione e da sviluppo, così
 * il giro si prova tutto sulla propria macchina.
 *
 * Vale solo con `next dev`, non solo guardando l'host: sui Worker pubblicati
 * OpenNext copia X-Forwarded-Host su Host, quindi l'host lo può scrivere chi
 * fa la richiesta. Una build pubblicata non è mai "locale", qualunque host
 * dichiari.
 */
export function eLocale(host: string | null | undefined): boolean {
  if (process.env.NODE_ENV !== "development") return false;
  const nome = (host ?? "").split(":")[0];
  return nome === "localhost" || nome === "127.0.0.1";
}

/**
 * L'indirizzo di ritorno è accettato solo se è esattamente quello di
 * sviluppo, o, in locale, il ritorno della stessa macchina.
 */
export function ritornoAmmesso(uri: string, hostRichiesta: string | null): boolean {
  if (uri === RITORNO_DEV) return true;
  if (!eLocale(hostRichiesta)) return false;
  try {
    const u = new URL(uri);
    return (
      u.protocol === "http:" &&
      eLocale(u.host) &&
      u.pathname === PERCORSO_RITORNO &&
      !u.search &&
      !u.hash
    );
  } catch {
    return false;
  }
}

/** Il formato che produzione manda a sviluppo. */
export interface DatiSync {
  formato: 1;
  email: string;
  nome: string | null;
  /** Nell'ordine in cui si inseriscono: le madri prima delle figlie. */
  tabelle: { nome: string; colonne: string[]; righe: Record<string, unknown>[] }[];
  /** Coppie figlia -> madre delle chiavi esterne di produzione. */
  dipendenze: [string, string][];
}

/** L'esito che il ritorno lascia alla pagina del backup. */
export interface EsitoSync {
  ok: boolean;
  /** Codice dell'errore, tradotto in parole dalla pagina: niente testo dall'URL. */
  errore?: "annullato" | "stato" | "scambio" | "email" | "permessi" | "copia";
  email?: string;
  riepilogo?: Record<string, number>;
  avvisi?: string[];
}
