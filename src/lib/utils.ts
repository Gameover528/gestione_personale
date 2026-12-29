/** Concatena classi condizionali (mini clsx). */
export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

const currencyFmt = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
});

export function formatCurrency(value: number | null | undefined) {
  return currencyFmt.format(value ?? 0);
}

const dateFmt = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return dateFmt.format(d);
}

/** Numero di giorni da oggi (negativo = scaduta). */
export function daysUntil(value: string | Date): number {
  const d = typeof value === "string" ? new Date(value) : value;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

/**
 * Converte in numero il testo di un campo numerico, accettando la virgola
 * come separatore decimale (su tastiera italiana e' quello che si digita).
 * Ritorna 0 se il testo non e' un numero.
 */
export function parseNumero(value: string | number | null | undefined): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const x = parseFloat(String(value).replace(",", "."));
  return Number.isFinite(x) ? x : 0;
}

/**
 * Il valore di un campo numerico facoltativo: vuoto -> null, "62,5" o
 * "62.5" -> 62.5, testo che non è un numero -> NaN.
 *
 * A differenza di parseNumero non trasforma il testo sbagliato in 0 e non lo
 * confonde col vuoto: chi chiama vede NaN e può segnalare il campo invece di
 * salvare null in silenzio. È così che si perdevano i carichi: "62,5" in un
 * <input type="number"> diventava "", e "" diventava null.
 */
export function numeroFacoltativo(testo: string | null | undefined): number | null {
  const t = String(testo ?? "").trim();
  if (t === "") return null;
  const x = Number(t.replace(",", "."));
  return Number.isFinite(x) ? x : NaN;
}

/**
 * Un numero scritto a mano con le migliaia: "2,5", "2.5", "1.234,56", "1.234".
 * NaN se non si legge.
 *
 * parseNumero non basta: cambia solo la prima virgola, e "1.234,56" diventava
 * 1,234. Qui l'ultimo separatore è quello dei decimali, tranne quando è un
 * punto seguito da tre cifre ("1.234"): in euro e in grammi sono le migliaia.
 */
export function parseConMigliaia(testo: string | null | undefined): number {
  const t = String(testo ?? "").replace(/[\s€]/g, "");
  let pulito: string;
  if (t.includes(",")) {
    // Con la virgola i punti sono migliaia, a gruppi di tre.
    if (!/^(\d+|\d{1,3}(\.\d{3})+)?,\d*$/.test(t)) return NaN;
    pulito = t.replace(/\./g, "").replace(",", ".");
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
    pulito = t.replace(/\./g, "");
  } else pulito = t;
  if (!/\d/.test(pulito) || !/^\d*\.?\d*$/.test(pulito)) return NaN;
  return Number(pulito);
}

/** Un importo in euro, al centesimo. NaN se non si legge. */
export function parseImporto(testo: string | null | undefined): number {
  return Math.round(parseConMigliaia(testo) * 100) / 100;
}

/** Un importo da mettere in un campo da modificare: "47,9", senza simbolo. */
export function importoInCampo(v: number): string {
  return String(v).replace(".", ",");
}

/**
 * Fuso orario di riferimento dell'app. Serve perche' "oggi" va deciso in ora
 * locale: il Worker gira in UTC, quindi con new Date().toISOString() tra
 * mezzanotte e le 2 (ora italiana d'estate) "oggi" risulterebbe il giorno
 * prima — e uno spuntino di mezzanotte finirebbe nel giorno sbagliato.
 */
export const FUSO_ORARIO = "Europe/Rome";

// "sv-SE" formatta le date come YYYY-MM-DD, che e' il formato usato su database.
const isoFmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: FUSO_ORARIO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** La data di oggi (YYYY-MM-DD) nel fuso dell'app, uguale su server e client. */
export function oggiIso(): string {
  return isoFmt.format(new Date());
}

/** Sposta una data YYYY-MM-DD di N giorni (N negativo = indietro). */
export function spostaGiorno(giorno: string, delta: number): string {
  const d = new Date(`${giorno}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Iniziali per il pallino del profilo: dal nome se c'e' (max due parole),
 * altrimenti la prima lettera dell'email.
 */
export function iniziali(nome?: string | null, email?: string): string {
  const n = nome?.trim();
  if (n) {
    return n
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase();
  }
  return (email?.[0] ?? "?").toUpperCase();
}
