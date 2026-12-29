/*
  Le serie scritte e non ancora arrivate al server.

  In palestra la rete va e viene. Prima il numero restava a schermo ma non era
  salvato, e niente lo diceva: chiusa l'app, era perso. Adesso ogni modifica si
  scrive QUI prima di partire e si cancella solo quando il server ha risposto:
  se la richiesta fallisce, o il telefono chiude l'app a metà, si rispedisce da
  solo quando torna la rete o si riapre l'app, da qualunque pagina
  (RinvioSerie.tsx), e riaprendo l'allenamento il numero è al suo posto.

  localStorage e non sessionStorage: deve sopravvivere alla chiusura dell'app.
  Dentro ci sono solo l'id della serie e i suoi numeri.
*/

export interface ValoriSerie {
  ripetizioni: number | null;
  peso_kg: number | null;
  durata_min: number | null;
  distanza_km: number | null;
}

export interface NonInviata {
  /**
   * Come può essere la serie sul server: l'ultimo stato confermato e tutto
   * quello spedito dopo senza risposta. Una richiesta può arrivare e perdersi
   * solo al ritorno, quindi non si sa quale di questi sia rimasto.
   */
  prima: ValoriSerie[];
  valori: ValoriSerie;
  quando: number;
}

const PREFISSO = "serie-non-inviata:";
/** Due mesi: oltre, la serie probabilmente non esiste più. */
const SCADENZA_MS = 60 * 24 * 60 * 60 * 1000;

export function valoriUguali(a: ValoriSerie, b: ValoriSerie): boolean {
  return (
    a.ripetizioni === b.ripetizioni &&
    a.peso_kg === b.peso_kg &&
    a.durata_min === b.durata_min &&
    a.distanza_km === b.distanza_km
  );
}

export function segnaNonInviata(id: string, prima: ValoriSerie[], valori: ValoriSerie): void {
  try {
    const n: NonInviata = { prima, valori, quando: Date.now() };
    localStorage.setItem(PREFISSO + id, JSON.stringify(n));
  } catch {}
}

export function dimenticaNonInviata(id: string): void {
  try {
    localStorage.removeItem(PREFISSO + id);
  } catch {}
}

/** Tutte quelle in attesa, per rispedirle senza aprire l'allenamento. */
export function elencoNonInviate(): { id: string; voce: NonInviata }[] {
  const elenco: { id: string; voce: NonInviata }[] = [];
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(PREFISSO)) continue;
      const voce = JSON.parse(localStorage.getItem(k) ?? "null") as NonInviata | null;
      if (!voce || Date.now() - voce.quando > SCADENZA_MS) localStorage.removeItem(k);
      else elenco.push({ id: k.slice(PREFISSO.length), voce });
    }
  } catch {}
  return elenco;
}

/** La voce com'è adesso, o null se intanto è stata salvata. */
export function leggiNonInviata(id: string): NonInviata | null {
  try {
    return JSON.parse(localStorage.getItem(PREFISSO + id) ?? "null") as NonInviata | null;
  } catch {
    return null;
  }
}

/** Toglie la voce solo se è ancora quella: intanto può esserne arrivata un'altra. */
export function dimenticaSeUguale(id: string, quando: number): boolean {
  try {
    if (leggiNonInviata(id)?.quando !== quando) return false;
    localStorage.removeItem(PREFISSO + id);
    return true;
  } catch {
    return false;
  }
}

/**
 * I valori rimasti indietro per questa serie, se vanno ancora rispediti.
 *
 * Solo se sul server c'è qualcosa che veniva da qui: se nel frattempo la serie
 * è stata corretta da un altro telefono, vale quella del server. Se invece ha
 * già questi numeri (era arrivata, si era persa la risposta) non c'è niente da
 * rifare.
 */
export function riprendiNonInviata(id: string, sulServer: ValoriSerie): ValoriSerie | null {
  try {
    const grezzo = localStorage.getItem(PREFISSO + id);
    if (!grezzo) return null;
    const n = JSON.parse(grezzo) as NonInviata;
    const daRifare =
      Date.now() - n.quando < SCADENZA_MS &&
      !valoriUguali(n.valori, sulServer) &&
      n.prima.some((p) => valoriUguali(p, sulServer));
    if (daRifare) return n.valori;
  } catch {}
  dimenticaNonInviata(id);
  return null;
}
