"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/cf";
import { requireSessionUser } from "@/lib/auth/session";
import { oggiIso, spostaGiorno } from "@/lib/utils";
import { salvaPesata, ultimaPesata } from "@/modules/peso/queries";

import {
  da100,
  scalaValori,
  piattoComeAlimento,
  ordinaPerRilevanza,
  VALORI_ZERO,
  type Valori100,
  type PastoDiario,
  type PastoDiarioInput,
  type Obiettivo,
  type Nutriente,
  type AlimentoRicerca,
  type Pasto,
  type Piatto,
  type PiattoInput,
  type PiattoConValori,
  type PiattoIngrediente,
  type PiattoConIngredienti,
  type ValoriNutrizionali,
  type GiornoValori,
  type DatiCorporei,
  type DatiCorporeiLetti,
  problemaDatiCorporei,
} from "./types";

/**
 * Invalida le pagine dell'alimentazione dopo una modifica.
 *
 * Serve perche' il router di Next tiene in cache lato client il contenuto
 * delle pagine gia' visitate, per URL: senza questa invalidazione, dopo aver
 * aggiunto un pasto e tornato al diario di quel giorno si rivedeva la versione
 * precedente (il diario "non caricava" il pasto appena inserito, oppure
 * mostrava solo l'ultimo giorno effettivamente ricaricato). `router.refresh()`
 * lato client non basta: aggiorna solo la pagina in cui ci si trova.
 *
 * "layout" estende l'invalidazione a tutte le pagine sotto /alimentazione
 * (diario, piatti, andamento, inserimento, dashboard dell'area).
 */
function invalidaAlimentazione() {
  revalidatePath("/alimentazione", "layout");
}

export async function listPasti(data: string): Promise<PastoDiario[]> {
  const user = await requireSessionUser();
  const { results } = await getDb()
    .prepare(
      "select * from diario_pasti where user_id = ? and data = ? order by created_at asc"
    )
    .bind(user.id, data)
    .all<PastoDiario>();
  return results ?? [];
}

const COLONNE_PASTO = [
  "pasto",
  "nome_alimento",
  "marca",
  "quantita_g",
  "porzione_nome",
  "porzione_g",
  "kcal_100",
  "proteine_100",
  "carboidrati_100",
  "grassi_100",
  "fibre_100",
  "zuccheri_100",
  "sale_100",
  "fonte",
] as const;

/**
 * Esito dell'aggiunta al diario.
 *
 * Il controllo del doppione sta dentro l'aggiunta e non in una chiamata a
 * parte: erano due giri di rete per ogni alimento registrato, e in una
 * sessione di inserimenti (decine di alimenti, ognuno cercato mentre si
 * scrive) il conto delle chiamate al worker si moltiplica senza motivo.
 */
export interface EsitoAggiunta {
  stato: "aggiunto" | "duplicato";
  /** Riga gia' presente nello stesso pasto: c'e' solo se stato e' "duplicato". */
  esistente?: PastoDiario;
}

/**
 * Aggiunge una riga al diario. Se lo stesso alimento e' gia' nel pasto di quel
 * giorno non inserisce nulla e lo segnala: decide l'utente se sommare le
 * quantita' o tenere due righe separate. Con `forza` inserisce comunque.
 */
export async function addPasto(
  input: PastoDiarioInput,
  forza = false
): Promise<EsitoAggiunta> {
  const user = await requireSessionUser();
  const db = getDb();

  if (!forza) {
    const esistente = await db
      .prepare(
        `select * from diario_pasti
          where user_id = ? and data = ? and pasto = ?
            and lower(nome_alimento) = lower(?)
            and coalesce(marca, '') = coalesce(?, '')
          order by created_at desc
          limit 1`
      )
      .bind(user.id, input.data, input.pasto, input.nome_alimento, input.marca)
      .first<PastoDiario>();
    if (esistente) return { stato: "duplicato", esistente };
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      `insert into diario_pasti
        (id, user_id, data, pasto, nome_alimento, marca, quantita_g, porzione_nome, porzione_g,
         kcal_100, proteine_100, carboidrati_100, grassi_100, fibre_100, zuccheri_100, sale_100, fonte)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      user.id,
      input.data,
      input.pasto,
      input.nome_alimento,
      input.marca,
      input.quantita_g,
      input.porzione_nome,
      input.porzione_g,
      input.kcal_100,
      input.proteine_100,
      input.carboidrati_100,
      input.grassi_100,
      input.fibre_100,
      input.zuccheri_100,
      input.sale_100,
      input.fonte
    )
    .run();
  invalidaAlimentazione();
  return { stato: "aggiunto" };
}

export async function deletePasto(id: string): Promise<void> {
  const user = await requireSessionUser();
  await getDb()
    .prepare("delete from diario_pasti where id = ? and user_id = ?")
    .bind(id, user.id)
    .run();
  invalidaAlimentazione();
}

// Le uniche colonne che updatePasto puo' scrivere: elenco chiuso, non le chiavi
// dell'oggetto. Gli argomenti della Server Action arrivano dal client e il tipo
// TypeScript sparisce a runtime, quindi una chiave arbitraria finirebbe dritta
// nell'SQL (`${chiave} = ?`) e permetterebbe di iniettare espressioni. Vedi la
// nota piu' estesa su COLONNE_MODIFICABILI in bollette/queries.ts.
const COLONNE_PASTO_MODIFICABILI = ["quantita_g", "pasto"] as const;

export async function updatePasto(
  id: string,
  patch: { quantita_g?: number; pasto?: string }
): Promise<void> {
  const user = await requireSessionUser();
  const fields = COLONNE_PASTO_MODIFICABILI.filter((c) => c in patch);
  if (fields.length === 0) return;
  const setClause = fields.map((f) => `${f} = ?`).join(", ");
  const values = fields.map((f) => (patch as Record<string, unknown>)[f]);
  await getDb()
    .prepare(`update diario_pasti set ${setClause} where id = ? and user_id = ?`)
    .bind(...values, id, user.id)
    .run();
  invalidaAlimentazione();
}

/**
 * Copia in un altro giorno i pasti indicati (uno, alcuni o tutti): serve per
 * "ho mangiato come ieri" senza reinserire riga per riga. Ritorna gli id delle
 * righe create, così chi chiama può offrire un annulla.
 */
export async function copiaGiorno(
  da: string,
  a: string,
  pasti: Pasto[]
): Promise<string[]> {
  const user = await requireSessionUser();
  if (pasti.length === 0) return [];
  const db = getDb();

  const segnaposti = pasti.map(() => "?").join(", ");
  const { results } = await db
    .prepare(
      `select ${COLONNE_PASTO.join(", ")}
         from diario_pasti
        where user_id = ? and data = ? and pasto in (${segnaposti})
        order by created_at asc`
    )
    .bind(user.id, da, ...pasti)
    .all<Record<string, unknown>>();

  const righe = results ?? [];
  if (righe.length === 0) return [];

  const stmt = db.prepare(
    `insert into diario_pasti (id, user_id, data, ${COLONNE_PASTO.join(", ")})
     values (?, ?, ?, ${COLONNE_PASTO.map(() => "?").join(", ")})`
  );
  const ids = righe.map(() => crypto.randomUUID());
  await db.batch(
    righe.map((r, i) =>
      stmt.bind(ids[i], user.id, a, ...COLONNE_PASTO.map((c) => r[c] ?? null))
    )
  );
  invalidaAlimentazione();
  return ids;
}

/** Elimina più righe di diario in un colpo (usata per annullare una copia). */
export async function deletePasti(ids: string[]): Promise<void> {
  const user = await requireSessionUser();
  if (ids.length === 0) return;
  const db = getDb();
  const stmt = db.prepare("delete from diario_pasti where id = ? and user_id = ?");
  await db.batch(ids.map((id) => stmt.bind(id, user.id)));
  invalidaAlimentazione();
}

/**
 * Reinserisce una riga eliminata mantenendo id e data di creazione: così
 * l'annulla riporta il diario esattamente come era, anche nell'ordine.
 */
export async function ripristinaPasto(riga: PastoDiario): Promise<void> {
  const user = await requireSessionUser();
  await getDb()
    .prepare(
      `insert or ignore into diario_pasti (id, user_id, data, ${COLONNE_PASTO.join(", ")}, created_at)
       values (?, ?, ?, ${COLONNE_PASTO.map(() => "?").join(", ")}, ?)`
    )
    .bind(
      riga.id,
      user.id,
      riga.data,
      ...COLONNE_PASTO.map(
        (c) => (riga as unknown as Record<string, unknown>)[c] ?? null
      ),
      riga.created_at
    )
    .run();
  invalidaAlimentazione();
}

/**
 * Alimenti usati piu' di recente, uno per nome+marca, con l'ultima quantita'
 * e porzione usate: permette di riaggiungere una voce ricorrente in un tap.
 *
 * Le colonne "nude" accanto a max(created_at) sono prese dalla riga con il
 * valore massimo: e' un comportamento garantito da SQLite quando l'unica
 * aggregazione della query e' un min() o max().
 */
interface RigaRecente extends Valori100 {
  nome_alimento: string;
  marca: string | null;
  fonte: string | null;
  quantita_g: number;
  porzione_nome: string | null;
  porzione_g: number | null;
  ultimo: string;
}

export async function listRecenti(limite = 20): Promise<AlimentoRicerca[]> {
  const user = await requireSessionUser();
  const { results } = await getDb()
    .prepare(
      `select nome_alimento, marca, fonte, quantita_g, porzione_nome, porzione_g,
              kcal_100, proteine_100, carboidrati_100, grassi_100,
              fibre_100, zuccheri_100, sale_100,
              max(created_at) as ultimo
         from diario_pasti
        where user_id = ?
        group by nome_alimento, coalesce(marca, '')
        order by ultimo desc
        limit ?`
    )
    .bind(user.id, limite)
    .all<RigaRecente>();

  return (results ?? []).map((r) => ({
    nome: r.nome_alimento,
    marca: r.marca ?? "",
    fonte: r.fonte ?? "manuale",
    per100: da100(r),
    porzione_nome: r.porzione_nome,
    porzione_g: r.porzione_g,
    quantita_default_g: Number(r.quantita_g),
  }));
}

/**
 * Totali giorno per giorno negli ultimi `giorni` giorni (oggi incluso).
 * I giorni senza registrazioni non compaiono: chi disegna il grafico li
 * riempie a zero.
 */
export async function statistichePeriodo(giorni: number): Promise<GiornoValori[]> {
  const user = await requireSessionUser();
  const fine = oggiIso();
  const inizio = spostaGiorno(fine, -(Math.max(1, giorni) - 1));

  const { results } = await getDb()
    .prepare(
      `select data,
              sum(quantita_g * kcal_100)        / 100 as kcal,
              sum(quantita_g * proteine_100)    / 100 as proteine,
              sum(quantita_g * carboidrati_100) / 100 as carboidrati,
              sum(quantita_g * grassi_100)      / 100 as grassi,
              sum(quantita_g * fibre_100)       / 100 as fibre,
              sum(quantita_g * zuccheri_100)    / 100 as zuccheri,
              sum(quantita_g * sale_100)        / 100 as sale
         from diario_pasti
        where user_id = ? and data >= ? and data <= ?
        group by data
        order by data asc`
    )
    .bind(user.id, inizio, fine)
    .all<GiornoValori>();

  /*
    I carboidrati del giorno comprendono le fibre, come nel diario. Prima il
    diario sommava le fibre e Andamento e i riquadri della dashboard no: lo
    stesso giorno aveva due valori, e l'obiettivo risultava rispettato in un
    posto e sforato nell'altro. Una regola sola, qui alla fonte: chi legge
    questi totali non deve ricordarsi di aggiungere niente.
  */
  return (results ?? []).map((g) => ({
    data: g.data,
    kcal: Number(g.kcal),
    proteine: Number(g.proteine),
    carboidrati: Number(g.carboidrati) + Number(g.fibre),
    grassi: Number(g.grassi),
    fibre: Number(g.fibre),
    zuccheri: Number(g.zuccheri),
    sale: Number(g.sale),
  }));
}

export async function getObiettivi(): Promise<Obiettivo[]> {
  const user = await requireSessionUser();
  const { results } = await getDb()
    .prepare(
      "select nutriente, valore, tipo from obiettivi_nutrizionali where user_id = ?"
    )
    .bind(user.id)
    .all<{ nutriente: string; valore: number; tipo: string }>();
  return (results ?? []).map((o: { nutriente: string; valore: number; tipo: string }) => ({
    nutriente: o.nutriente as Nutriente,
    valore: Number(o.valore),
    tipo: (o.tipo as "min" | "max") ?? "max",
  }));
}

/**
 * Sostituisce gli obiettivi con quelli passati: quello che non c'è nella lista
 * viene tolto.
 *
 * La cancellazione non è un dettaglio. Il form manda solo i nutrienti con un
 * valore maggiore di zero, perché svuotare un campo è il modo in cui si smette
 * di seguire un nutriente. Prima qui si facevano solo inserimenti, quindi la
 * riga vecchia restava: il campo si svuotava a schermo, si salvava, e
 * ricaricando l'obiettivo era tornato. Sembrava che non salvasse.
 *
 * Cancellazione e inserimenti stanno in un solo `batch`, che D1 esegue come
 * transazione: non esiste un istante in cui gli obiettivi sono spariti.
 */
export async function saveObiettivi(list: Obiettivo[]): Promise<void> {
  const user = await requireSessionUser();
  const db = getDb();
  await db.batch([
    db
      .prepare("delete from obiettivi_nutrizionali where user_id = ?")
      .bind(user.id),
    ...list.map((o) =>
      db
        .prepare(
          `insert into obiettivi_nutrizionali (user_id, nutriente, valore, tipo)
           values (?, ?, ?, ?)`
        )
        .bind(user.id, o.nutriente, o.valore, o.tipo)
    ),
  ]);
  invalidaAlimentazione();
}

// Scarta nomi con alfabeti non latini (arabo, ebraico, cirillico, CJK, ecc.)
const NON_LATINO =
  /[֐-׿؀-ۿЀ-ӿ一-鿿぀-ヿ가-힯]/;

/** La fonte ha risposto con un errore: `status` dice quale. */
class ErroreFonte extends Error {
  constructor(
    readonly status: number,
    /** Secondi indicati da Retry-After, se c'erano. */
    readonly riprovaTra: number | null
  ) {
    super(`HTTP ${status}`);
  }
}

/**
 * Fetch con un solo nuovo tentativo: Open Food Facts in particolare risponde
 * in modo incostante (503 a raffica), quindi si riprova una volta dopo una
 * breve attesa (il risultato, una volta ottenuto, finisce in cache e non
 * richiede più questa chiamata per lo stesso termine).
 *
 * Un 4xx non si ritenta mai: o la richiesta è sbagliata, e resta sbagliata,
 * o è un 429 e la fonte sta chiedendo di rallentare. Prima si ritentava
 * comunque, cioè si rispondeva "rallenta" con altre due richieste.
 */
async function fetchConRetry(
  url: string,
  options?: RequestInit,
  tentativi = 2,
  attesaMs = 400
): Promise<Response> {
  let ultimoErrore: unknown;
  for (let i = 0; i < tentativi; i++) {
    try {
      // Un tetto per tentativo: senza, un servizio che non risponde teneva
      // ferma la ricerca finché non scadeva la richiesta intera.
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_FONTE_MS) });
      if (res.ok) return res;
      const errore = new ErroreFonte(res.status, secondiRetryAfter(res));
      if (res.status >= 400 && res.status < 500) throw errore;
      ultimoErrore = errore;
    } catch (err) {
      if (err instanceof ErroreFonte && err.status < 500) throw err;
      ultimoErrore = err;
    }
    if (i < tentativi - 1) {
      await new Promise((r) => setTimeout(r, attesaMs));
    }
  }
  throw ultimoErrore;
}

/** Quanto aspettare una fonte esterna prima di considerarla muta. */
const TIMEOUT_FONTE_MS = 4000;

/** I secondi di Retry-After, se la risposta li dà come numero. */
function secondiRetryAfter(res: Response): number | null {
  const s = Number(res.headers.get("Retry-After"));
  return Number.isFinite(s) && s > 0 ? s : null;
}

/*
  PAUSA DOPO UN "RALLENTA" DI OPEN FOOD FACTS.

  OFF limita le ricerche a una decina al minuto per indirizzo, e le nostre
  partono tutte dagli indirizzi di Cloudflare: a un 429 non si risponde con
  altre richieste, ci si ferma. Per quel tempo la ricerca esterna dice subito
  "archivi non raggiungibili" (piatti, recenti e cache restano) invece di far
  aspettare 4 secondi a ogni lettera per sentirselo ridire.

  Sta in memoria, quindi vale per questa istanza del Worker e non per tutte:
  è un freno, non un contatore esatto. Per un contatore condiviso servirebbe
  una scrittura su KV o D1 a ogni ricerca, che costa più del problema.
*/
let offInPausaFino = 0;
const PAUSA_OFF_PREDEFINITA_S = 60;

function mettiInPausaOFF(riprovaTra: number | null): void {
  const secondi = Math.min(300, Math.max(10, riprovaTra ?? PAUSA_OFF_PREDEFINITA_S));
  offInPausaFino = Date.now() + secondi * 1000;
}

function n(v: unknown): number {
  const x = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(x) ? Number(x) : 0;
}

/** Porzione dichiarata da Open Food Facts, se plausibile (in grammi). */
function porzioneOFF(p: Record<string, unknown>): number | null {
  const g = n(p.serving_quantity);
  return g >= 5 && g <= 2000 ? Math.round(g) : null;
}

/**
 * Esito di una fonte esterna. `errore` distingue "non ha risposto" da
 * "ha risposto che non c'e' niente": all'utente vanno detti in modo diverso.
 */
interface EsitoFonte {
  risultati: AlimentoRicerca[];
  errore: boolean;
}

const CAMPI_OFF = "product_name_it,product_name,brands,serving_quantity,nutriments";
/*
  OFF chiede a chi usa le API di farsi riconoscere: nome, versione e un modo
  per essere contattati, così un'app che esagera viene avvisata invece che
  bloccata. Il contatto è l'indirizzo pubblico del progetto, non una persona.
*/
const INTESTAZIONI_OFF = {
  "User-Agent": "GestionePersonale/1.0 (https://github.com/Gameover528/gestione_personale)",
  "Accept-Language": "it",
};

/*
  DUE MOTORI, IL NUOVO PER PRIMO.

  La ricerca usava solo il vecchio /cgi/search.pl, che risponde 503 a raffica:
  misurato il 21/10/2026, 3 chiamate su 9 fallite, e quando succede i tre
  tentativi da 400 ms ricadono nello stesso momento storto. Un utente nuovo,
  senza piatti né recenti, si ritrovava con "Gli archivi esterni non hanno
  risposto" e nessun modo di aggiungere un alimento se non a mano.
  search.openfoodfacts.org ("search-a-licious") è il motore che Open Food
  Facts indica per le ricerche: nella stessa prova ha risposto 3 volte su 3,
  in circa 200 ms. Il vecchio resta come ripiego.
*/
async function cercaOFF(q: string): Promise<EsitoFonte> {
  if (Date.now() < offInPausaFino) return { risultati: [], errore: true };

  try {
    const res = await fetch(
      "https://search.openfoodfacts.org/search?page_size=20&langs=it" +
        `&fields=${CAMPI_OFF}&q=${encodeURIComponent(q)}`,
      { headers: INTESTAZIONI_OFF, signal: AbortSignal.timeout(TIMEOUT_FONTE_MS) }
    );
    if (res.ok) {
      const data = (await res.json()) as { hits?: unknown };
      if (Array.isArray(data.hits)) {
        return { risultati: daProdottiOFF(data.hits), errore: false };
      }
    } else if (res.status === 429) {
      // Niente ripiego: l'altro motore è dello stesso servizio.
      mettiInPausaOFF(secondiRetryAfter(res));
      return { risultati: [], errore: true };
    }
  } catch {
    // Si prova col motore vecchio, qui sotto.
  }

  const url =
    "https://it.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1" +
    `&page_size=20&sort_by=unique_scans_n&lc=it&fields=${CAMPI_OFF}&search_terms=` +
    encodeURIComponent(q);
  try {
    const res = await fetchConRetry(url, { headers: INTESTAZIONI_OFF });
    const data = (await res.json()) as any;
    return { risultati: daProdottiOFF(data.products ?? []), errore: false };
  } catch (err) {
    if (err instanceof ErroreFonte && err.status === 429) mettiInPausaOFF(err.riprovaTra);
    return { risultati: [], errore: true };
  }
}

/** La prima marca: il motore nuovo le dà in un elenco, quello vecchio in un testo con le virgole. */
function primaMarca(b: unknown): string {
  const prima = Array.isArray(b) ? b[0] : typeof b === "string" ? b.split(",")[0] : "";
  return String(prima ?? "").trim();
}

/** I prodotti di Open Food Facts nella forma dell'app: la stessa per i due motori. */
function daProdottiOFF(prodotti: any[]): AlimentoRicerca[] {
  return prodotti
    .map((p) => {
      const nome = String(p.product_name_it || p.product_name || "").trim();
      const nu = p.nutriments ?? {};
      const porzione = porzioneOFF(p);
      return {
        nome,
        marca: primaMarca(p.brands),
        fonte: "off" as const,
        porzione_nome: porzione ? "porzione" : null,
        porzione_g: porzione,
        per100: {
          kcal: n(nu["energy-kcal_100g"]),
          proteine: n(nu["proteins_100g"]),
          carboidrati: n(nu["carbohydrates_100g"]),
          grassi: n(nu["fat_100g"]),
          fibre: n(nu["fiber_100g"]),
          zuccheri: n(nu["sugars_100g"]),
          sale: n(nu["salt_100g"]),
        },
      };
    })
    .filter((a) => a.nome && a.per100.kcal > 0 && !NON_LATINO.test(a.nome));
}

/**
 * Toglie i doppioni: stesso nome, stessa marca, stessi valori.
 *
 * Lo stesso prodotto compare con codici a barre diversi (formati, lotti):
 * cercando "parmigiano" c'erano più di dieci righe identiche. Per chi sceglie
 * sono una cosa sola, e ripeterle spinge in fondo le alternative vere. Si
 * tiene la prima, che è la più pertinente. Vale anche per i risultati già in
 * cache, che non scadono.
 */
function senzaDoppioni(lista: AlimentoRicerca[]): AlimentoRicerca[] {
  const visti = new Set<string>();
  return lista.filter((a) => {
    const chiave = [
      a.nome.trim().toLowerCase(),
      (a.marca ?? "").trim().toLowerCase(),
      a.per100.kcal,
      a.per100.proteine,
      a.per100.carboidrati,
      a.per100.grassi,
    ].join("|");
    if (visti.has(chiave)) return false;
    visti.add(chiave);
    return true;
  });
}

async function cercaUSDA(q: string): Promise<EsitoFonte> {
  const key = process.env.USDA_API_KEY;
  // Chiave non configurata: la fonte non e' disponibile, ma non e' un errore.
  if (!key) return { risultati: [], errore: false };
  const url =
    "https://api.nal.usda.gov/fdc/v1/foods/search?pageSize=15" +
    "&dataType=Foundation,SR%20Legacy,Survey%20(FNDDS)" +
    "&api_key=" +
    encodeURIComponent(key) +
    "&query=" +
    encodeURIComponent(q);
  try {
    const res = await fetchConRetry(url);
    const data = (await res.json()) as any;
    const foods: any[] = data.foods ?? [];
    const risultati = foods.map((f) => {
      /*
        Per ID del nutriente (1005, 1008...), non per "numero" (205, 208...).
        Prima si confrontava il numero con l'ID: non combaciava mai, ogni
        alimento usciva con 0 kcal e veniva scartato, e la fonte USDA non ha
        mai dato un risultato. Verificato sulla risposta vera dell'API.
      */
      const by = (id: number) =>
        n((f.foodNutrients ?? []).find((x: any) => Number(x.nutrientId) === id)?.value);
      const sodio = by(1093);
      const fibre = by(1079);
      return {
        nome: String(f.description ?? "").toLowerCase(),
        marca: f.brandOwner ? String(f.brandOwner) : "",
        fonte: "usda" as const,
        per100: {
          // Alcuni alimenti "Foundation" danno l'energia solo con i fattori
          // di Atwater (2047, 2048) e non nel campo classico.
          kcal: by(1008) || by(2048) || by(2047),
          proteine: by(1003),
          /*
            USDA dà i carboidrati "by difference", fibre comprese; nell'app i
            carboidrati sono senza fibre, come in etichetta UE e su Open Food
            Facts, e le fibre si aggiungono a parte. Senza togliercele qui
            sarebbero contate due volte.
          */
          carboidrati: Math.max(0, by(1005) - fibre),
          grassi: by(1004),
          fibre,
          zuccheri: by(2000),
          sale: (sodio * 2.5) / 1000,
        },
      };
    });
    return { risultati, errore: false };
  } catch {
    return { risultati: [], errore: true };
  }
}

export interface RisultatiEsterni {
  risultati: AlimentoRicerca[];
  /**
   * Vero quando non ci sono risultati perche' una fonte non ha risposto:
   * "nessun risultato" e "servizio non raggiungibile" richiedono messaggi
   * (e reazioni) diversi da parte di chi cerca.
   */
  irraggiungibile: boolean;
}

/*
 * La prima fase della ricerca — i propri piatti — non passa piu' da qui: le
 * pagine che cercano hanno gia' l'elenco completo dei piatti, e filtrarlo nel
 * browser (cercaTraIPiatti in types.ts) e' istantaneo e non costa una chiamata
 * al worker per ogni lettera scritta. Qui resta la seconda fase, quella che
 * deve davvero uscire in rete.
 */

/**
 * Seconda fase: Open Food Facts e USDA, passando dalla cache condivisa in
 * `alimenti_cache` (i dati nutrizionali non sono personali).
 */
export async function cercaAlimentiEsterni(q: string): Promise<RisultatiEsterni> {
  await requireSessionUser();
  const query = q.trim();
  if (query.length < 2) return { risultati: [], irraggiungibile: false };

  const chiave = query.toLowerCase();
  const db = getDb();

  const cached = await db
    .prepare("select risultati from alimenti_cache where query = ?")
    .bind(chiave)
    .first<{ risultati: string }>();

  if (cached) {
    try {
      return {
        risultati: ordinaPerRilevanza(
          senzaDoppioni(JSON.parse(cached.risultati) as AlimentoRicerca[]),
          query
        ),
        irraggiungibile: false,
      };
    } catch {
      // cache corrotta: ignora e ricerca dal vivo
    }
  }

  const [off, usda] = await Promise.all([cercaOFF(query), cercaUSDA(query)]);
  const risultati = senzaDoppioni([...off.risultati, ...usda.risultati]).slice(0, 30);

  // Salva in cache solo risultati non vuoti, e solo se Open Food Facts ha
  // risposto: la cache è di tutti e non scade, e un elenco fatto della sola
  // USDA (OFF muto o in pausa) toglierebbe per sempre a quel termine i
  // prodotti italiani. Quello che c'è si mostra comunque.
  if (risultati.length > 0 && !off.errore) {
    await db
      .prepare(
        `insert into alimenti_cache (query, risultati, updated_at)
         values (?, ?, datetime('now'))
         on conflict (query) do update set risultati = excluded.risultati, updated_at = excluded.updated_at`
      )
      .bind(chiave, JSON.stringify(risultati))
      .run();
  }

  return {
    // L'ordine per rilevanza si applica dopo la cache: le fonti esterne
    // ordinano per popolarita', che non tiene conto del termine cercato.
    risultati: ordinaPerRilevanza(risultati, query),
    irraggiungibile: risultati.length === 0 && (off.errore || usda.errore),
  };
}

// ----------------------- Piatti (database personale) -----------------------
export type IngredienteInput = Omit<
  PiattoIngrediente,
  "id" | "piatto_id" | "user_id"
>;

/**
 * Riga di `piatti` con i totali degli ingredienti già aggregati in SQL:
 * evita una query per piatto quando serve l'elenco con i valori.
 */
interface PiattoAggregato extends Piatto {
  ing_peso: number;
  ing_kcal: number;
  ing_proteine: number;
  ing_carboidrati: number;
  ing_grassi: number;
  ing_fibre: number;
  ing_zuccheri: number;
  ing_sale: number;
}

const SELECT_PIATTI_CON_VALORI = `
  select p.*,
         coalesce(sum(i.quantita_g), 0)                       as ing_peso,
         coalesce(sum(i.quantita_g * i.kcal_100), 0)        / 100 as ing_kcal,
         coalesce(sum(i.quantita_g * i.proteine_100), 0)    / 100 as ing_proteine,
         coalesce(sum(i.quantita_g * i.carboidrati_100), 0) / 100 as ing_carboidrati,
         coalesce(sum(i.quantita_g * i.grassi_100), 0)      / 100 as ing_grassi,
         coalesce(sum(i.quantita_g * i.fibre_100), 0)       / 100 as ing_fibre,
         coalesce(sum(i.quantita_g * i.zuccheri_100), 0)    / 100 as ing_zuccheri,
         coalesce(sum(i.quantita_g * i.sale_100), 0)        / 100 as ing_sale
    from piatti p
    left join piatto_ingredienti i on i.piatto_id = p.id
`;

function risolviPiatto(r: PiattoAggregato): PiattoConValori {
  const {
    ing_peso,
    ing_kcal,
    ing_proteine,
    ing_carboidrati,
    ing_grassi,
    ing_fibre,
    ing_zuccheri,
    ing_sale,
    ...piatto
  } = r;

  if (piatto.tipo === "diretto") {
    return {
      ...piatto,
      per100: da100(piatto),
      peso_g: Number(piatto.porzione_g ?? 0),
    };
  }

  const peso = Number(ing_peso ?? 0);
  const totali: ValoriNutrizionali = {
    kcal: Number(ing_kcal),
    proteine: Number(ing_proteine),
    carboidrati: Number(ing_carboidrati),
    grassi: Number(ing_grassi),
    fibre: Number(ing_fibre),
    zuccheri: Number(ing_zuccheri),
    sale: Number(ing_sale),
  };
  return {
    ...piatto,
    per100: peso > 0 ? scalaValori(totali, 100 / peso) : { ...VALORI_ZERO },
    peso_g: peso,
  };
}

export async function listPiatti(): Promise<PiattoConValori[]> {
  const user = await requireSessionUser();
  const { results } = await getDb()
    .prepare(`${SELECT_PIATTI_CON_VALORI} where p.user_id = ? group by p.id order by p.nome asc`)
    .bind(user.id)
    .all<PiattoAggregato>();
  return (results ?? []).map(risolviPiatto);
}

export async function getPiatto(id: string): Promise<PiattoConIngredienti> {
  const user = await requireSessionUser();
  const db = getDb();

  const piatto = await db
    .prepare("select * from piatti where id = ? and user_id = ?")
    .bind(id, user.id)
    .first<Piatto>();
  if (!piatto) throw new Error("Piatto non trovato");

  const { results } = await db
    .prepare("select * from piatto_ingredienti where piatto_id = ? and user_id = ?")
    .bind(id, user.id)
    .all<PiattoIngrediente>();

  return { ...piatto, ingredienti: results ?? [] };
}

/**
 * Le istruzioni per gli ingredienti, da mettere nello stesso batch del piatto.
 *
 * Prima piatto, cancellazione e reinserimento erano tre chiamate: se cadeva
 * l'ultima, la ricetta restava senza ingredienti e a 0 kcal. Un batch di D1 è
 * una transazione: passa tutto o niente.
 */
function istruzioniIngredienti(
  db: D1Database,
  piattoId: string,
  userId: string,
  ingredienti: IngredienteInput[]
): D1PreparedStatement[] {
  return ingredienti.map((i) =>
    db
      .prepare(
        `insert into piatto_ingredienti
          (id, piatto_id, user_id, nome_alimento, marca, quantita_g,
           kcal_100, proteine_100, carboidrati_100, grassi_100, fibre_100, zuccheri_100, sale_100, fonte)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        crypto.randomUUID(),
        piattoId,
        userId,
        i.nome_alimento,
        i.marca,
        i.quantita_g,
        i.kcal_100,
        i.proteine_100,
        i.carboidrati_100,
        i.grassi_100,
        i.fibre_100,
        i.zuccheri_100,
        i.sale_100,
        i.fonte
      )
  );
}

/** Valori per 100 g da salvare sulla riga del piatto: solo se e' di tipo diretto. */
function valoriDaSalvare(input: PiattoInput): ValoriNutrizionali {
  return input.tipo === "diretto" ? input.valori100 : { ...VALORI_ZERO };
}

export async function createPiatto(
  input: PiattoInput,
  ingredienti: IngredienteInput[]
): Promise<string> {
  const user = await requireSessionUser();
  const db = getDb();
  const id = crypto.randomUUID();
  const v = valoriDaSalvare(input);

  const piatto = db
    .prepare(
      `insert into piatti
        (id, user_id, nome, marca, tipo, porzione_nome, porzione_g,
         kcal_100, proteine_100, carboidrati_100, grassi_100, fibre_100, zuccheri_100, sale_100)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      user.id,
      input.nome,
      input.marca,
      input.tipo,
      input.porzione_nome,
      input.porzione_g,
      v.kcal,
      v.proteine,
      v.carboidrati,
      v.grassi,
      v.fibre,
      v.zuccheri,
      v.sale
    );

  await db.batch([
    piatto,
    ...(input.tipo === "composto" ? istruzioniIngredienti(db, id, user.id, ingredienti) : []),
  ]);
  invalidaAlimentazione();
  return id;
}

export async function updatePiatto(
  id: string,
  input: PiattoInput,
  ingredienti: IngredienteInput[]
): Promise<void> {
  const user = await requireSessionUser();
  const db = getDb();
  const v = valoriDaSalvare(input);

  // L'update filtra per utente, ma gli ingredienti si inseriscono comunque:
  // senza questo controllo finirebbero agganciati al piatto di un altro.
  const suo = await db
    .prepare("select 1 from piatti where id = ? and user_id = ?")
    .bind(id, user.id)
    .first();
  if (!suo) throw new Error("Piatto non trovato");

  const piatto = db
    .prepare(
      `update piatti
          set nome = ?, marca = ?, tipo = ?, porzione_nome = ?, porzione_g = ?,
              kcal_100 = ?, proteine_100 = ?, carboidrati_100 = ?, grassi_100 = ?,
              fibre_100 = ?, zuccheri_100 = ?, sale_100 = ?
        where id = ? and user_id = ?`
    )
    .bind(
      input.nome,
      input.marca,
      input.tipo,
      input.porzione_nome,
      input.porzione_g,
      v.kcal,
      v.proteine,
      v.carboidrati,
      v.grassi,
      v.fibre,
      v.zuccheri,
      v.sale,
      id,
      user.id
    );

  // Gli ingredienti vengono riscritti da zero; per un piatto diretto la
  // cancellazione ripulisce quelli eventualmente rimasti da quando era composto.
  await db.batch([
    piatto,
    db
      .prepare("delete from piatto_ingredienti where piatto_id = ? and user_id = ?")
      .bind(id, user.id),
    ...(input.tipo === "composto" ? istruzioniIngredienti(db, id, user.id, ingredienti) : []),
  ]);
  invalidaAlimentazione();
}

export async function deletePiatto(id: string): Promise<void> {
  const user = await requireSessionUser();
  await getDb()
    .prepare("delete from piatti where id = ? and user_id = ?")
    .bind(id, user.id)
    .run();
  invalidaAlimentazione();
}

/**
 * Reinserisce un piatto eliminato con i suoi ingredienti, conservando gli id
 * originali (serve all'annulla dopo l'eliminazione dalla lista).
 */
export async function ripristinaPiatto(
  piatto: PiattoConIngredienti
): Promise<void> {
  const user = await requireSessionUser();
  const db = getDb();

  const inserimento = db
    .prepare(
      `insert or ignore into piatti
        (id, user_id, nome, marca, tipo, porzione_nome, porzione_g,
         kcal_100, proteine_100, carboidrati_100, grassi_100, fibre_100, zuccheri_100, sale_100, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      piatto.id,
      user.id,
      piatto.nome,
      piatto.marca,
      piatto.tipo,
      piatto.porzione_nome,
      piatto.porzione_g,
      piatto.kcal_100,
      piatto.proteine_100,
      piatto.carboidrati_100,
      piatto.grassi_100,
      piatto.fibre_100,
      piatto.zuccheri_100,
      piatto.sale_100,
      piatto.created_at
    );

  const stmt = db.prepare(
    `insert or ignore into piatto_ingredienti
      (id, piatto_id, user_id, nome_alimento, marca, quantita_g,
       kcal_100, proteine_100, carboidrati_100, grassi_100, fibre_100, zuccheri_100, sale_100, fonte)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  await db.batch([
    inserimento,
    ...piatto.ingredienti.map((i) =>
      stmt.bind(
        i.id,
        piatto.id,
        user.id,
        i.nome_alimento,
        i.marca,
        i.quantita_g,
        i.kcal_100,
        i.proteine_100,
        i.carboidrati_100,
        i.grassi_100,
        i.fibre_100,
        i.zuccheri_100,
        i.sale_100,
        i.fonte
      )
    ),
  ]);
}

// ----------------------- Dati corporei (calcolo obiettivi) -----------------------
const CHIAVE_CORPO = "alimentazione:corpo";

/**
 * Dati usati per proporre gli obiettivi, salvati tra le preferenze utente.
 *
 * Il peso però lo comanda il registro delle pesate, quando ce n'è almeno una:
 * altrimenti ci sarebbero due pesi in due posti, e chi si pesa ogni settimana
 * si ritroverebbe gli obiettivi calcolati su un numero fermo a mesi fa. Quello
 * salvato qui resta come ripiego per chi il registro non lo usa.
 */
export async function getDatiCorporei(): Promise<DatiCorporeiLetti | null> {
  const user = await requireSessionUser();
  const row = await getDb()
    .prepare("select value from user_preferences where user_id = ? and key = ?")
    .bind(user.id, CHIAVE_CORPO)
    .first<{ value: string }>();
  if (!row) return null;
  try {
    const dati = JSON.parse(row.value) as DatiCorporei;
    const ultima = await ultimaPesata();
    return ultima
      ? { ...dati, peso_kg: ultima.peso_kg, pesata_del: ultima.data }
      : dati;
  } catch {
    return null;
  }
}

/**
 * Salva i dati corporei e, se il peso è cambiato, una pesata di oggi.
 *
 * Il campo "peso" del calcolatore è a tutti gli effetti una pesata: scriverlo
 * solo nelle preferenze lo avrebbe lasciato fuori dal registro, e alla lettura
 * successiva sarebbe stato scavalcato dall'ultima pesata vera, facendo
 * sembrare che il salvataggio non avesse funzionato.
 *
 * Solo se è cambiato, però: il campo arriva già compilato con l'ultima
 * pesata, anche di mesi fa, e salvarla com'è scriveva nel registro che oggi
 * si pesa quanto allora. E se oggi una pesata c'è già, la sua nota resta.
 *
 * "Cambiato" rispetto a `pesoCompilato`, quello con cui il campo era arrivato,
 * e non all'ultima pesata di adesso: se intanto ci si è pesati dal telefono,
 * un numero mai toccato sembrerebbe nuovo e sostituirebbe la pesata vera.
 */
export async function saveDatiCorporei(
  input: DatiCorporei,
  pesoCompilato: number | null
): Promise<void> {
  const user = await requireSessionUser();
  // Solo i campi previsti: l'argomento arriva dal client, e fra quelli letti
  // c'è la data della pesata, che qui non va salvata.
  const dati: DatiCorporei = {
    sesso: input.sesso === "donna" ? "donna" : "uomo",
    eta: Number(input.eta),
    peso_kg: Number(input.peso_kg),
    altezza_cm: Number(input.altezza_cm),
    attivita: Number(input.attivita),
    obiettivo: input.obiettivo,
  };
  const numeri = [dati.eta, dati.peso_kg, dati.altezza_cm, dati.attivita];
  const problema = numeri.every(Number.isFinite)
    ? problemaDatiCorporei(dati)
    : "Dati corporei non validi";
  if (problema) throw new Error(problema);

  await getDb()
    .prepare(
      `insert into user_preferences (user_id, key, value, updated_at)
       values (?, ?, ?, datetime('now'))
       on conflict (user_id, key) do update set value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(user.id, CHIAVE_CORPO, JSON.stringify(dati))
    .run();

  if (dati.peso_kg !== pesoCompilato) {
    const ultima = await ultimaPesata();
    const oggi = oggiIso();
    await salvaPesata({
      data: oggi,
      peso_kg: dati.peso_kg,
      nota: ultima?.data === oggi ? ultima.nota : null,
    });
  }
  invalidaAlimentazione();
}

export interface RiepilogoSettimana {
  giorni: GiornoValori[];
  obiettivi: Obiettivo[];
}

/**
 * Dati e obiettivi degli ultimi giorni in una chiamata sola, per il riquadro
 * principale della dashboard: erano due richieste per disegnare un riquadro
 * che le usa sempre insieme.
 */
export async function riepilogoSettimana(
  giorni = 7
): Promise<RiepilogoSettimana> {
  const [dati, obiettivi] = await Promise.all([
    statistichePeriodo(giorni),
    getObiettivi(),
  ]);
  return { giorni: dati, obiettivi };
}
