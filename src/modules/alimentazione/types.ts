export type Pasto = "colazione" | "pranzo" | "cena" | "spuntino";

export const PASTI: { value: Pasto; label: string }[] = [
  { value: "colazione", label: "Colazione" },
  { value: "pranzo", label: "Pranzo" },
  { value: "cena", label: "Cena" },
  { value: "spuntino", label: "Spuntino" },
];

export type Nutriente =
  | "kcal"
  | "proteine"
  | "carboidrati"
  | "grassi"
  | "fibre"
  | "zuccheri"
  | "sale";

export const NUTRIENTI: {
  value: Nutriente;
  label: string;
  unita: string;
  defaultTipo: "min" | "max";
}[] = [
  { value: "kcal", label: "Calorie", unita: "kcal", defaultTipo: "max" },
  { value: "proteine", label: "Proteine", unita: "g", defaultTipo: "min" },
  { value: "carboidrati", label: "Carboidrati", unita: "g", defaultTipo: "max" },
  { value: "grassi", label: "Grassi", unita: "g", defaultTipo: "max" },
  { value: "fibre", label: "Fibre", unita: "g", defaultTipo: "min" },
  { value: "zuccheri", label: "Zuccheri", unita: "g", defaultTipo: "max" },
  { value: "sale", label: "Sale", unita: "g", defaultTipo: "max" },
];

export interface ValoriNutrizionali {
  kcal: number;
  proteine: number;
  carboidrati: number;
  grassi: number;
  fibre: number;
  zuccheri: number;
  sale: number;
}

export const VALORI_ZERO: ValoriNutrizionali = {
  kcal: 0,
  proteine: 0,
  carboidrati: 0,
  grassi: 0,
  fibre: 0,
  zuccheri: 0,
  sale: 0,
};

/** Gli stessi nutrienti come sono salvati su database: sempre per 100 g. */
export interface Valori100 {
  kcal_100: number;
  proteine_100: number;
  carboidrati_100: number;
  grassi_100: number;
  fibre_100: number;
  zuccheri_100: number;
  sale_100: number;
}

export function da100(v: Valori100): ValoriNutrizionali {
  return {
    kcal: Number(v.kcal_100),
    proteine: Number(v.proteine_100),
    carboidrati: Number(v.carboidrati_100),
    grassi: Number(v.grassi_100),
    fibre: Number(v.fibre_100),
    zuccheri: Number(v.zuccheri_100),
    sale: Number(v.sale_100),
  };
}

export function a100(v: ValoriNutrizionali): Valori100 {
  return {
    kcal_100: v.kcal,
    proteine_100: v.proteine,
    carboidrati_100: v.carboidrati,
    grassi_100: v.grassi,
    fibre_100: v.fibre,
    zuccheri_100: v.zuccheri,
    sale_100: v.sale,
  };
}

export interface AlimentoRicerca {
  nome: string;
  marca: string;
  /** off | usda | piatto | manuale (le righe di diario possono averne altre). */
  fonte: string;
  per100: ValoriNutrizionali;
  /** Piatto personale di origine, se la voce viene dal proprio database. */
  piatto_id?: string | null;
  /** Porzione standard, se conosciuta: "1 <porzione_nome> = <porzione_g> g". */
  porzione_nome?: string | null;
  porzione_g?: number | null;
  /** Quantita' da proporre nel form (es. l'ultima usata, per i recenti). */
  quantita_default_g?: number | null;
}

export function fonteLabel(fonte: string | null | undefined): string {
  switch (fonte) {
    case "off":
      return "Open Food Facts";
    case "usda":
      return "USDA";
    case "piatto":
      return "piatto mio";
    case "manuale":
      return "inserito a mano";
    case "chat":
      // Si dice da dove viene: un valore arrivato da una chat non e' stato
      // verificato da nessuno, e distinguerlo e' meta' del motivo per cui
      // la scrittura da chat e' accettabile.
      return "da una chat";
    default:
      return fonte ?? "";
  }
}

export interface PastoDiario extends Valori100 {
  id: string;
  user_id: string;
  data: string;
  pasto: Pasto;
  nome_alimento: string;
  marca: string | null;
  quantita_g: number;
  porzione_nome: string | null;
  porzione_g: number | null;
  fonte: string | null;
  created_at: string;
}

export interface PastoDiarioInput extends Valori100 {
  data: string;
  pasto: Pasto;
  nome_alimento: string;
  marca: string | null;
  quantita_g: number;
  porzione_nome: string | null;
  porzione_g: number | null;
  fonte: string | null;
}

export interface Obiettivo {
  nutriente: Nutriente;
  valore: number;
  tipo: "min" | "max";
}

/**
 * I carboidrati come li mostra l'app: fibre comprese.
 *
 * Nel database i carboidrati sono senza fibre, come nelle etichette UE e su
 * Open Food Facts, e le fibre stanno a parte. A schermo si mostrano insieme
 * (scelta del rilascio 2026.09.15, "come fanno le altre app"): questa è
 * l'unica regola, da usare ovunque compaia un numero di carboidrati. Prima la
 * riga del diario, la scheda quantità e l'elenco dei piatti mostravano il
 * valore senza fibre, mentre i totali del diario lo mostravano con.
 */
export function carboidratiConFibre(v: { carboidrati: number; fibre: number }): number {
  return v.carboidrati + v.fibre;
}

/**
 * Come sta un valore rispetto a un obiettivo. Per un massimo, superarlo è un
 * problema; per un minimo è il traguardo. Il diario lo faceva già, ma i
 * riquadri della dashboard coloravano di rosso qualunque superamento, anche
 * quello di chi deve mangiare almeno tot per aumentare la massa.
 *
 * Si confrontano i valori come si leggono a schermo: calorie intere, grammi a
 * un decimale. Coi valori grezzi 2000,3 kcal su un massimo di 2000 dava
 * "2000 kcal, max 2000 · superato", una frase che si smentisce da sola.
 */
export function esitoObiettivo(
  valore: number,
  ob: Pick<Obiettivo, "nutriente" | "valore" | "tipo">
): "ok" | "oltre" | "mancante" {
  const visto = (v: number) =>
    ob.nutriente === "kcal" ? Math.round(v) : Number(v.toFixed(1));
  if (ob.tipo === "max") return visto(valore) <= visto(ob.valore) ? "ok" : "oltre";
  return visto(valore) >= visto(ob.valore) ? "ok" : "mancante";
}

export interface ConValori100 extends Valori100 {
  quantita_g: number;
}

/** Valori effettivi in base alla quantita' in grammi (riga di diario o ingrediente). */
export function valoriPorzione(p: ConValori100): ValoriNutrizionali {
  const f = Number(p.quantita_g) / 100;
  return {
    kcal: Number(p.kcal_100) * f,
    proteine: Number(p.proteine_100) * f,
    carboidrati: Number(p.carboidrati_100) * f,
    grassi: Number(p.grassi_100) * f,
    fibre: Number(p.fibre_100) * f,
    zuccheri: Number(p.zuccheri_100) * f,
    sale: Number(p.sale_100) * f,
  };
}

export function sommaValori(list: ValoriNutrizionali[]): ValoriNutrizionali {
  return list.reduce(
    (a, v) => ({
      kcal: a.kcal + v.kcal,
      proteine: a.proteine + v.proteine,
      carboidrati: a.carboidrati + v.carboidrati,
      grassi: a.grassi + v.grassi,
      fibre: a.fibre + v.fibre,
      zuccheri: a.zuccheri + v.zuccheri,
      sale: a.sale + v.sale,
    }),
    { ...VALORI_ZERO }
  );
}

export function scalaValori(v: ValoriNutrizionali, k: number): ValoriNutrizionali {
  return {
    kcal: v.kcal * k,
    proteine: v.proteine * k,
    carboidrati: v.carboidrati * k,
    grassi: v.grassi * k,
    fibre: v.fibre * k,
    zuccheri: v.zuccheri * k,
    sale: v.sale * k,
  };
}

/**
 * Un piatto del proprio database personale.
 *
 * - tipo "composto": i valori per 100 g si ricavano dagli ingredienti
 *   (le colonne *_100 qui sono a 0 e non vanno lette);
 * - tipo "diretto": i valori per 100 g sono quelli salvati nelle colonne
 *   *_100 e il piatto non ha ingredienti.
 */
export type TipoPiatto = "composto" | "diretto";

export interface Piatto extends Valori100 {
  id: string;
  user_id: string;
  nome: string;
  marca: string | null;
  tipo: TipoPiatto;
  porzione_nome: string | null;
  porzione_g: number | null;
  created_at: string;
}

/** Piatto con i valori nutrizionali già risolti, qualunque sia il tipo. */
export interface PiattoConValori extends Piatto {
  per100: ValoriNutrizionali;
  /** Peso di riferimento: somma degli ingredienti, o la porzione se dichiarata. */
  peso_g: number;
}

export interface PiattoIngrediente extends ConValori100 {
  id: string;
  piatto_id: string;
  user_id: string;
  nome_alimento: string;
  marca: string | null;
  fonte: string | null;
}

export interface PiattoConIngredienti extends Piatto {
  ingredienti: PiattoIngrediente[];
}

/** Dati anagrafici di un piatto, senza ingredienti (usati in create/update). */
export interface PiattoInput {
  nome: string;
  marca: string | null;
  tipo: TipoPiatto;
  /** Significativi solo se tipo === "diretto". */
  valori100: ValoriNutrizionali;
  porzione_nome: string | null;
  porzione_g: number | null;
}

export function pesoPiatto(ings: ConValori100[]): number {
  return ings.reduce((s, i) => s + Number(i.quantita_g), 0);
}

export function totaliPiatto(ings: ConValori100[]): ValoriNutrizionali {
  return sommaValori(ings.map(valoriPorzione));
}

/** Valori del piatto normalizzati per 100 g (totale / peso * 100). */
export function per100Piatto(ings: ConValori100[]): ValoriNutrizionali {
  const peso = pesoPiatto(ings);
  if (peso <= 0) return { ...VALORI_ZERO };
  return scalaValori(totaliPiatto(ings), 100 / peso);
}

/** Valori per 100 g di un piatto, sia composto che diretto. */
export function per100DiPiatto(p: PiattoConIngredienti): ValoriNutrizionali {
  return p.tipo === "diretto" ? da100(p) : per100Piatto(p.ingredienti);
}

/** Peso di riferimento di un piatto: ingredienti se composto, porzione se diretto. */
export function pesoDiPiatto(p: PiattoConIngredienti): number {
  return p.tipo === "diretto"
    ? Number(p.porzione_g ?? 0)
    : pesoPiatto(p.ingredienti);
}

export function piattoComeAlimento(p: PiattoConValori): AlimentoRicerca {
  return {
    nome: p.nome,
    marca: p.marca ?? "",
    fonte: "piatto",
    per100: p.per100,
    piatto_id: p.id,
    porzione_nome: p.porzione_nome,
    porzione_g: p.porzione_g ?? (p.peso_g > 0 ? p.peso_g : null),
    quantita_default_g: p.peso_g > 0 ? p.peso_g : null,
  };
}

export interface ConPorzione {
  quantita_g: number;
  porzione_nome: string | null;
  porzione_g: number | null;
}

/** Numero di porzioni corrispondente alla quantita' in grammi (0 se non applicabile). */
export function numeroPorzioni(p: ConPorzione): number {
  const g = Number(p.porzione_g ?? 0);
  return g > 0 ? Number(p.quantita_g) / g : 0;
}

function numeroBreve(v: number): string {
  const arrotondato = Math.round(v * 10) / 10;
  return Number.isInteger(arrotondato)
    ? String(arrotondato)
    : arrotondato.toFixed(1).replace(".", ",");
}

/** Etichetta della quantita': "350 g" oppure "1,5 piatto · 525 g". */
/**
 * Plurale del nome di una porzione: "2 fette", non "2 fetta".
 * Regola sulle desinenze italiane (fetta→fette, piatto→piatti,
 * bicchiere→bicchieri); i nomi che finiscono in consonante o vocale
 * accentata (yogurt, caffe') restano invariati, come in italiano.
 */
export function pluralePorzione(nome: string, quantita: number): string {
  if (quantita === 1) return nome;
  const ultima = nome.slice(-1).toLowerCase();
  if (ultima === "a") return `${nome.slice(0, -1)}e`;
  if (ultima === "o" || ultima === "e") return `${nome.slice(0, -1)}i`;
  return nome;
}

export function fmtQuantita(p: ConPorzione): string {
  const grammi = `${Math.round(Number(p.quantita_g))} g`;
  const n = numeroPorzioni(p);
  if (n <= 0) return grammi;
  const nome = p.porzione_nome?.trim() || "porz.";
  return `${numeroBreve(n)} ${pluralePorzione(nome, n)} · ${grammi}`;
}

/** Totali di un singolo giorno, come li restituisce la query delle statistiche. */
export interface GiornoValori extends ValoriNutrizionali {
  data: string;
}

export function pastoLabel(p: Pasto) {
  return PASTI.find((x) => x.value === p)?.label ?? p;
}

/** Pasto piu' probabile in base all'ora: evita di dover cambiare la tendina. */
export function pastoSuggerito(ora: number = new Date().getHours()): Pasto {
  if (ora < 11) return "colazione";
  if (ora < 15) return "pranzo";
  if (ora < 18) return "spuntino";
  return "cena";
}

// ----------------------- Calcolo degli obiettivi -----------------------

export interface DatiCorporei {
  sesso: "uomo" | "donna";
  eta: number;
  peso_kg: number;
  altezza_cm: number;
  /** Fattore di attivita' fisica (LAF), vedi ATTIVITA. */
  attivita: number;
  obiettivo: "perdere" | "mantenere" | "aumentare";
}

/** Come si leggono: con il giorno dell'ultima pesata, da cui viene il peso. */
export interface DatiCorporeiLetti extends DatiCorporei {
  pesata_del?: string;
}

export const ATTIVITA: { valore: number; label: string }[] = [
  { valore: 1.2, label: "Sedentario (ufficio, niente sport)" },
  { valore: 1.375, label: "Leggermente attivo (1-3 allenamenti a settimana)" },
  { valore: 1.55, label: "Moderatamente attivo (3-5 a settimana)" },
  { valore: 1.725, label: "Molto attivo (6-7 a settimana)" },
  { valore: 1.9, label: "Lavoro fisico o doppi allenamenti" },
];

export const OBIETTIVI_PESO: {
  valore: DatiCorporei["obiettivo"];
  label: string;
}[] = [
  { valore: "perdere", label: "Perdere peso" },
  { valore: "mantenere", label: "Mantenere" },
  { valore: "aumentare", label: "Aumentare massa" },
];

/** Metabolismo basale secondo Mifflin-St Jeor (la formula piu' usata oggi). */
export function metabolismoBasale(d: DatiCorporei): number {
  const base = 10 * d.peso_kg + 6.25 * d.altezza_cm - 5 * d.eta;
  return d.sesso === "uomo" ? base + 5 : base - 161;
}

/**
 * Obiettivi proposti a partire dai dati corporei: sono una stima di partenza
 * ragionevole, da correggere a mano in base a come si risponde nel tempo.
 *
 * - calorie: metabolismo basale x attivita', con -15% per perdere peso e
 *   +10% per aumentare la massa;
 * - proteine: 1,6-2,0 g per kg di peso secondo l'obiettivo;
 * - grassi: 25% delle calorie; carboidrati: quello che resta;
 * - fibre: 14 g ogni 1000 kcal (indicazione OMS/EFSA).
 */
/**
 * Gli intervalli entro cui il calcolo ha senso. Le formule (Mifflin-St Jeor,
 * fattori di attività) sono pensate per adulti: sotto i 18 anni i fabbisogni
 * sono altri, e un peso o un'altezza fuori scala vuol dire quasi sempre un
 * errore di battitura, non una persona.
 */
export const LIMITI_CORPO = {
  eta: { min: 18, max: 100, nome: "L'età", unita: "anni" },
  peso_kg: { min: 30, max: 300, nome: "Il peso", unita: "kg" },
  altezza_cm: { min: 120, max: 230, nome: "L'altezza", unita: "cm" },
} as const;

/** Il primo dato fuori dagli intervalli, detto in italiano; null se vanno tutti bene. */
export function problemaDatiCorporei(d: DatiCorporei): string | null {
  for (const chiave of ["eta", "peso_kg", "altezza_cm"] as const) {
    const { min, max, nome, unita } = LIMITI_CORPO[chiave];
    if (d[chiave] < min || d[chiave] > max) {
      return chiave === "eta" && d.eta < min
        ? "Il calcolo è pensato per adulti: sotto i 18 anni i fabbisogni sono diversi, e conviene chiedere a un pediatra o a un dietista."
        : `${nome} deve stare fra ${min} e ${max} ${unita}.`;
    }
  }
  return null;
}

/**
 * Le calorie sotto cui il calcolatore non scende: 1200 per le donne, 1500 per
 * gli uomini, le soglie comunemente indicate per una dieta senza controllo
 * medico. Prima non c'era un minimo, e a una donna di 60 anni e 45 kg che
 * voleva dimagrire venivano proposte circa 950 kcal.
 */
export function kcalMinime(d: Pick<DatiCorporei, "sesso">): number {
  return d.sesso === "uomo" ? 1500 : 1200;
}

export function obiettiviProposti(d: DatiCorporei): {
  kcal: number;
  proteine: number;
  grassi: number;
  carboidrati: number;
  fibre: number;
  /** Il calcolo dava meno del minimo, e le calorie sono state alzate. */
  alMinimo: boolean;
  /** Le proteine sono calcolate su un peso di riferimento, non su quello attuale. */
  proteineSuPesoRiferimento: boolean;
} {
  const mantenimento = metabolismoBasale(d) * d.attivita;
  const fattore =
    d.obiettivo === "perdere" ? 0.85 : d.obiettivo === "aumentare" ? 1.1 : 1;
  const calcolate = Math.round((mantenimento * fattore) / 10) * 10;
  const kcal = Math.max(calcolate, kcalMinime(d));

  /*
    Le proteine si danno per chilo di massa che le usa, non di peso totale:
    con un BMI sopra 30, 2 g per kg di peso portavano a 300 g al giorno per
    150 kg. Si usa il peso che corrisponde a un BMI di 25 per quell'altezza.
  */
  const altezzaM = d.altezza_cm / 100;
  const bmi = d.peso_kg / (altezzaM * altezzaM);
  const proteineSuPesoRiferimento = bmi > 30;
  const pesoProteine = proteineSuPesoRiferimento ? 25 * altezzaM * altezzaM : d.peso_kg;

  const gPerKg =
    d.obiettivo === "perdere" ? 2 : d.obiettivo === "aumentare" ? 1.8 : 1.6;
  const proteine = Math.round(pesoProteine * gPerKg);
  const grassi = Math.round((kcal * 0.25) / 9);
  const carboidrati = Math.max(
    0,
    Math.round((kcal - proteine * 4 - grassi * 9) / 4)
  );
  const fibre = Math.round((kcal / 1000) * 14);

  return {
    kcal,
    proteine,
    grassi,
    carboidrati,
    fibre,
    alMinimo: kcal > calcolate,
    proteineSuPesoRiferimento,
  };
}

// ----------------------- Ordinamento dei risultati di ricerca -----------------------

/** Minuscolo, senza accenti e spazi doppi: per confrontare quello che si digita. */
function normalizza(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "") // via gli accenti scomposti da NFD
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Quanto un risultato "somiglia" al termine cercato: più basso, più in alto.
 *
 * Cercando "pane" ci si aspetta prima "Pane", poi "Pane integrale", poi
 * "Pancarré ai cereali" e solo alla fine "Crackers di pane". Le fonti esterne
 * ordinano per popolarità, che da sola porta in cima cose che col termine
 * cercato hanno poco a che fare.
 */
export function rilevanza(a: AlimentoRicerca, query: string): number {
  const q = normalizza(query);
  if (!q) return 9;
  const nome = normalizza(a.nome);
  const marca = normalizza(a.marca ?? "");

  if (nome === q) return 0;
  if (nome.startsWith(q)) return 1;
  // Una parola del nome che inizia col termine: "Fette di pane integrale".
  if (nome.split(/[ ,.'()/-]+/).some((p) => p.startsWith(q))) return 2;
  if (nome.includes(q)) return 3;
  if (marca.startsWith(q) || marca.includes(q)) return 4;
  return 5;
}

/**
 * Cerca tra i piatti personali già caricati nella pagina.
 *
 * È una funzione pura e non una query: l'elenco dei propri piatti serve
 * comunque alla scheda "I miei piatti", quindi arriva già col resto della
 * pagina. Filtrarlo qui rende la prima fase della ricerca istantanea e non
 * costa una chiamata al server per ogni lettera scritta.
 */
export function cercaTraIPiatti(
  piatti: PiattoConValori[],
  query: string,
  escludiId?: string,
  limite = 15
): AlimentoRicerca[] {
  const q = normalizza(query);
  if (!q) return [];
  const trovati = piatti
    .filter((p) => p.id !== escludiId)
    .filter((p) =>
      `${normalizza(p.nome)} ${normalizza(p.marca ?? "")}`.includes(q)
    )
    .map(piattoComeAlimento);
  return ordinaPerRilevanza(trovati, query).slice(0, limite);
}

/**
 * Riordina i risultati per rilevanza mantenendo, a pari rilevanza, l'ordine
 * di partenza (che per le fonti esterne è quello di popolarità).
 */
export function ordinaPerRilevanza(
  risultati: AlimentoRicerca[],
  query: string
): AlimentoRicerca[] {
  return risultati
    .map((a, i) => ({ a, i, r: rilevanza(a, query) }))
    .sort((x, y) => x.r - y.r || x.i - y.i)
    .map((x) => x.a);
}
