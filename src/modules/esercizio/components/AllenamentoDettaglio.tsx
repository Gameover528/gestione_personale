"use client";

import { useEffect, useId, useMemo, useRef, useState, useCallback } from "react";
import { StatoErrore } from "@/core/components/Dati";
import Link from "next/link";
import { Plus, Trash2, Search, X, Flame, ClipboardList, LoaderCircle, TriangleAlert } from "lucide-react";
import {
  getAllenamento,
  aggiungiSerie,
  aggiornaSerie,
  eliminaSerie,
  ripristinaSerie,
  aggiornaAllenamento,
  type AllenamentoConSerie,
  type Serie,
} from "../allenamenti";
import { listSchede, aggiungiSchedaAdAllenamento, type SchedaRiepilogo } from "../schede";
import { listEsercizi } from "../queries";
import { cercaEsercizi, muscoliDisegnabili, type Esercizio } from "../types";
import { NOME_MUSCOLO } from "../muscoli/tipi";
import { Miniatura } from "./Miniatura";
import { isCardio } from "../met";
import {
  dimenticaNonInviata,
  riprendiNonInviata,
  segnaNonInviata,
  valoriUguali,
  type ValoriSerie,
} from "../serieNonInviate";
import { formatDate, numeroFacoltativo } from "@/lib/utils";
import { useToast } from "@/core/components/Toast";
import { Card, CardTitle } from "@/core/components/ui";
import {
  IconButton,
  NumberInput,
  inputClass,
  bottoneClass,
  bottonePrimarioClass,
} from "@/core/components/controls";

/**
 * Quali due colonne mostrare per una serie già registrata: quelle in cui ci
 * sono già dei numeri; solo per una serie vuota decide l'esercizio.
 *
 * Senza questa regola, quando la classificazione di un esercizio cambia, i
 * valori salvati sparirebbero dalla vista. È successo correggendo isCardio:
 * le leg press registrate prima, per forza in minuti e km, si sarebbero
 * mostrate con ripetizioni e kg vuoti, e chi riscriveva i numeri ne creava
 * una seconda coppia accanto a quella nascosta.
 */
function serieCardio(
  s: Serie,
  esercizio: Pick<Esercizio, "attrezzi" | "parti_corpo"> | undefined
): boolean {
  const haCardio = s.durata_min !== null || s.distanza_km !== null;
  const haForza = s.ripetizioni !== null || s.peso_kg !== null;
  if (haCardio !== haForza) return haCardio;
  return esercizio ? isCardio(esercizio) : haCardio;
}

/** Solo cifre, punto e virgola: quello che serve a un numero, anche all'italiana. */
const soloNumero = (v: string) => v.replace(/[^\d.,]/g, "");

export function AllenamentoDettaglio({ id }: { id: string }) {
  const [dati, setDati] = useState<AllenamentoConSerie | null | "assente">(null);
  const [errore, setErrore] = useState(false);
  const [esercizi, setEsercizi] = useState<Esercizio[]>([]);
  const [schede, setSchede] = useState<SchedaRiepilogo[]>([]);
  const [scelto, setScelto] = useState<Esercizio | null>(null);
  const toast = useToast();

  const load = useCallback(() => {
    setErrore(false);
    getAllenamento(id)
      .then((a) => setDati(a ?? "assente"))
      .catch(() => setErrore(true));
  }, [id]);

  useEffect(() => {
    load();
    // Il catalogo e le schede servono solo per aggiungere: se non arrivano
    // l'allenamento resta leggibile, ma lo si dice invece di mostrare una
    // ricerca vuota che sembra "nessun esercizio trovato".
    listEsercizi().then(setEsercizi).catch(() => toast({ messaggio: "Non riesco a caricare l'elenco degli esercizi: riapri la pagina per riprovare.", tono: "errore" }));
    listSchede().then(setSchede).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  /**
   * Gli ultimi valori confermati dal server, serie per serie. A parte da
   * `dati` perché la conferma può arrivare quando la riga non c'è più: si è
   * toccato il cestino col numero ancora in viaggio.
   */
  const confermate = useRef(new Map<string, ValoriSerie>());

  /** Mette subito in pagina i valori confermati, senza aspettare la rilettura. */
  function confermaSerie(idSerie: string, valori: ValoriSerie) {
    setDati((prev) =>
      prev && prev !== "assente"
        ? {
            ...prev,
            serie: prev.serie.map((x) => (x.id === idSerie ? { ...x, ...valori } : x)),
          }
        : prev
    );
    load();
  }

  /** `ultimi`: gli ultimi numeri scritti, che `dati` può non avere ancora. */
  async function handleEliminaSerie(originale: Serie, ultimi: ValoriSerie) {
    const s: Serie = { ...originale, ...ultimi };
    setDati((prev) =>
      prev && prev !== "assente"
        ? { ...prev, serie: prev.serie.filter((x) => x.id !== s.id) }
        : prev
    );
    try {
      await eliminaSerie(s.id);
    } catch {
      toast({ messaggio: "Serie non eliminata: controlla la connessione e riprova.", tono: "errore" });
      // Rimessa da qui e non rileggendo: senza rete anche la rilettura
      // fallisce, e la riga su cui riprovare non ci sarebbe più.
      setDati((prev) =>
        prev && prev !== "assente" && !prev.serie.some((x) => x.id === s.id)
          ? {
              ...prev,
              serie: [
                ...prev.serie,
                { ...originale, ...confermate.current.get(s.id) },
              ].sort((x, y) => x.ordine - y.ordine),
            }
          : prev
      );
      return;
    }
    dimenticaNonInviata(s.id);
    toast({
      messaggio: `Serie di "${s.esercizio_nome}" eliminata`,
      azione: {
        label: "Annulla",
        onClick: async () => {
          await ripristinaSerie(id, s);
          load();
        },
      },
    });
  }

  if (errore && dati === null) return <StatoErrore onRiprova={load} />;
  if (dati === null) {
    return <p className="text-sm text-muted-foreground">Caricamento…</p>;
  }
  if (dati === "assente") {
    return (
      <p className="text-sm text-muted-foreground">
        Questo allenamento non esiste più.
      </p>
    );
  }

  // Le serie si mostrano raggruppate per esercizio: è il modo in cui si legge
  // un allenamento ("panca: 4 serie"), non una fila piatta di righe.
  const gruppi: { nome: string; id: string; serie: Serie[] }[] = [];
  for (const s of dati.serie) {
    const ultimo = gruppi[gruppi.length - 1];
    if (ultimo && ultimo.id === s.esercizio_id) ultimo.serie.push(s);
    else gruppi.push({ nome: s.esercizio_nome, id: s.esercizio_id, serie: [s] });
  }

  const perId = new Map(esercizi.map((e) => [e.id, e]));

  return (
    <div className="flex flex-col gap-4">
      <IntestazioneAllenamento dati={dati} onSalvato={load} />

      {gruppi.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Nessun esercizio in questo allenamento. Aggiungine uno qui sotto, o
          richiama una scheda intera.
        </p>
      ) : (
        <ul className="space-y-3">
          {gruppi.map((g) => (
            // La prima serie e non la posizione: togliendo un gruppo, quelli
            // sotto non devono ripartire da capo.
            <li key={g.serie[0].id} className="rounded-lg border bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={`/esercizio/catalogo/${g.id}`}
                  prefetch={false}
                  className="font-medium capitalize hover:underline"
                >
                  {g.nome}
                </Link>
                <span className="text-sm text-muted-foreground">
                  {g.serie.length} serie
                </span>
              </div>
              <ul className="mt-2 space-y-1">
                {g.serie.map((s, n) => (
                  <RigaSerie
                    // Il tipo entra nella chiave: per una serie vuota si sa solo
                    // quando arriva il catalogo, e i due campi cambiano
                    // significato. Senza ripartire, i minuti restavano nel
                    // campo delle ripetizioni.
                    key={`${s.id}-${serieCardio(s, perId.get(s.esercizio_id))}`}
                    serie={s}
                    numero={n + 1}
                    cardio={serieCardio(s, perId.get(s.esercizio_id))}
                    onElimina={(ultimi) => handleEliminaSerie(s, ultimi)}
                    onConfermata={(valori) => confermate.current.set(s.id, valori)}
                    onSalvato={(valori) => confermaSerie(s.id, valori)}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {schede.length > 0 && (
        <AggiungiScheda
          allenamentoId={id}
          schede={schede}
          onAggiunta={(n, nome) => {
            load();
            toast({ messaggio: `${n} serie aggiunte dalla scheda "${nome}"` });
          }}
        />
      )}

      <Card>
        <CardTitle>Aggiungi un esercizio</CardTitle>
        {scelto ? (
          <FormSerie
            allenamentoId={id}
            esercizio={scelto}
            onAggiunta={load}
            onCambia={() => setScelto(null)}
          />
        ) : (
          <SelettoreEsercizio esercizi={esercizi} onScelto={setScelto} />
        )}
      </Card>
    </div>
  );
}

/**
 * Una serie, coi numeri modificabili sul posto.
 *
 * Si salvano lasciando il campo, senza pulsanti: partendo da una scheda i
 * carichi previsti quasi mai coincidono con quelli sollevati davvero, e
 * correggerli deve costare quanto scriverli.
 *
 * Senza pulsanti bisogna però dire com'è andata: al posto del numero della
 * serie gira una rotella mentre si salva e compare un avviso se non riesce,
 * con "Riprova". Si ritenta anche da soli quando torna la rete o si riapre
 * l'app, e quello che non è partito resta sul telefono (serieNonInviate.ts).
 */
function RigaSerie({
  serie,
  numero,
  cardio: cardioPrevisto,
  onElimina,
  onConfermata,
  onSalvato,
}: {
  serie: Serie;
  numero: number;
  cardio: boolean;
  onElimina: (ultimi: ValoriSerie) => void;
  /** A ogni risposta buona, anche se intanto è partito altro. */
  onConfermata: (valori: ValoriSerie) => void;
  /** Quando non c'è più niente in viaggio. */
  onSalvato: (valori: ValoriSerie) => void;
}) {
  // Quello che era rimasto sul telefono l'ultima volta: è da lì che riparte la
  // riga, e l'effetto più sotto lo rispedisce. Si legge già al primo disegno
  // (la pagina arriva dal client, il server qui non disegna niente) perché
  // decide anche quali due campi mostrare: dei minuti in attesa su una serie
  // vuota sono cardio anche se il catalogo non è ancora arrivato.
  const [rimasti] = useState(() =>
    riprendiNonInviata(serie.id, {
      ripetizioni: serie.ripetizioni,
      peso_kg: serie.peso_kg,
      durata_min: serie.durata_min,
      distanza_km: serie.distanza_km,
    })
  );
  const partenza = rimasti ? { ...serie, ...rimasti } : serie;
  const haCardio = partenza.durata_min !== null || partenza.distanza_km !== null;
  const haForza = partenza.ripetizioni !== null || partenza.peso_kg !== null;
  const cardio = rimasti && haCardio !== haForza ? haCardio : cardioPrevisto;

  const [a, setA] = useState(
    (cardio ? partenza.durata_min : partenza.ripetizioni)?.toString() ?? ""
  );
  const [b, setB] = useState(
    (cardio ? partenza.distanza_km : partenza.peso_kg)?.toString() ?? ""
  );

  /*
    Quale dei due campi non è un numero. Prima "62,5" in un campo type=number
    diventava "" per il browser, e "" diventava null: il carico spariva al
    primo tocco fuori dal campo, senza dire niente. Ora i campi accettano la
    virgola, e un testo che non si legge come numero resta lì, segnato in
    rosso, invece di cancellare il valore salvato.
  */
  const [invalido, setInvalido] = useState({ a: false, b: false });
  // Il messaggio scritto sotto la riga: il solo bordo rosso non lo vede chi non
  // distingue i colori, o chi guarda il telefono al sole in palestra.
  const idErrore = useId();

  const [esito, setEsito] = useState<"fermo" | "in-corso" | "errore">("fermo");
  /** Com'è la serie sul server, per quanto ne sappiamo. */
  const sulServer = useRef<ValoriSerie>({
    ripetizioni: serie.ripetizioni,
    peso_kg: serie.peso_kg,
    durata_min: serie.durata_min,
    distanza_km: serie.distanza_km,
  });
  /** Quello che sta viaggiando adesso, se c'è. */
  const inViaggio = useRef<ValoriSerie | null>(null);
  /** Tutto quello spedito e mai confermato: vedi serieNonInviate.ts. */
  const nonConfermati = useRef<ValoriSerie[]>([]);
  const invio = useRef(0);
  /** L'ultima versione scritta qui, arrivata o no. */
  const ultimi = () =>
    inViaggio.current ?? nonConfermati.current.at(-1) ?? sulServer.current;

  async function spedisci(valori: ValoriSerie) {
    // Passando da un campo all'altro possono partirne due di fila: conta solo
    // l'ultimo, che porta tutti e due i numeri.
    const numero = ++invio.current;
    inViaggio.current = valori;
    segnaNonInviata(serie.id, [sulServer.current, ...nonConfermati.current], valori);
    nonConfermati.current.push(valori);
    setEsito("in-corso");
    try {
      await aggiornaSerie(serie.id, valori);
      sulServer.current = valori;
      onConfermata(valori);
      if (numero !== invio.current) return;
      inViaggio.current = null;
      nonConfermati.current = [];
      dimenticaNonInviata(serie.id);
      setEsito("fermo");
      onSalvato(valori);
    } catch {
      if (numero !== invio.current) return;
      inViaggio.current = null;
      setEsito("errore");
    }
  }

  async function salva() {
    const na = numeroFacoltativo(a);
    const nb = numeroFacoltativo(b);
    const errati = { a: Number.isNaN(na), b: Number.isNaN(nb) };
    setInvalido(errati);
    if (errati.a || errati.b) return;

    // I due campi che non si vedono si prendono dall'ultima versione scritta,
    // non dal server: lì potrebbero mancare ancora, e si cancellerebbero.
    const s = ultimi();
    const valori: ValoriSerie = {
      ripetizioni: cardio ? s.ripetizioni : na,
      peso_kg: cardio ? s.peso_kg : nb,
      durata_min: cardio ? na : s.durata_min,
      distanza_km: cardio ? nb : s.distanza_km,
    };
    // Dopo un errore si rispedisce comunque, anche se è tornato il numero di
    // prima: la richiesta fallita potrebbe essere arrivata lo stesso.
    if (inViaggio.current) {
      if (valoriUguali(valori, inViaggio.current)) return;
    } else if (
      nonConfermati.current.length === 0 &&
      valoriUguali(valori, sulServer.current)
    ) {
      return;
    }
    await spedisci(valori);
  }

  useEffect(() => {
    if (rimasti) void spedisci(rimasti);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
    Tre momenti in cui salvare senza che si tocchi niente: la rete che torna,
    l'app che torna in primo piano dopo un errore, e l'app che va in secondo
    piano col cursore ancora nel campo — posare il telefono fra una serie e
    l'altra non fa uscire dal campo.
  */
  const attuale = useRef({ salva, esito });
  attuale.current = { salva, esito };
  useEffect(() => {
    const riprova = () => {
      if (attuale.current.esito === "errore") void attuale.current.salva();
    };
    const visibilita = () => {
      if (document.visibilityState === "hidden") void attuale.current.salva();
      else riprova();
    };
    window.addEventListener("online", riprova);
    document.addEventListener("visibilitychange", visibilita);
    return () => {
      window.removeEventListener("online", riprova);
      document.removeEventListener("visibilitychange", visibilita);
    };
  }, []);

  const campo =
    "h-9 w-16 rounded-md border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-primary-anello";

  const segnato = "border-destructive ring-1 ring-destructive";

  return (
    <li className="border-t pt-1 text-sm">
      <div className="flex min-h-11 items-center gap-2">
        <span className="w-5 shrink-0 text-muted-foreground">
          {esito === "in-corso" ? (
            <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-label="Salvo" />
          ) : esito === "errore" ? (
            <TriangleAlert className="h-4 w-4 text-destructive" aria-hidden />
          ) : (
            `${numero}.`
          )}
        </span>
        <input
          type="text"
          inputMode={cardio ? "decimal" : "numeric"}
          autoComplete="off"
          value={a}
          onChange={(e) => setA(soloNumero(e.target.value))}
          onBlur={salva}
          aria-invalid={invalido.a || undefined}
          aria-describedby={invalido.a ? idErrore : undefined}
          aria-label={
            cardio
              ? `Durata in minuti della serie ${numero}`
              : `Ripetizioni della serie ${numero}`
          }
          className={`${campo} ${invalido.a ? segnato : ""}`}
        />
        <span className="text-muted-foreground">{cardio ? "min" : "rip."}</span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={b}
          onChange={(e) => setB(soloNumero(e.target.value))}
          onBlur={salva}
          aria-invalid={invalido.b || undefined}
          aria-describedby={invalido.b ? idErrore : undefined}
          aria-label={
            cardio
              ? `Distanza in chilometri della serie ${numero}`
              : `Carico in chilogrammi della serie ${numero}`
          }
          className={`${campo} ${invalido.b ? segnato : ""}`}
        />
        <span className="text-muted-foreground">{cardio ? "km" : "kg"}</span>
        <span className="ml-auto">
          <IconButton
            label={`Elimina la serie ${numero} di ${serie.esercizio_nome}`}
            tono="distruttivo"
            onClick={() => onElimina(ultimi())}
          >
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </span>
      </div>
      {(invalido.a || invalido.b) && (
        <p id={idErrore} role="alert" className="pb-1 pl-7 text-xs text-destructive">
          Non è un numero (va bene anche la virgola, es. 62,5): non l&apos;ho
          salvato, resta il valore di prima.
        </p>
      )}
      {esito === "errore" && (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 pb-1 pl-7 text-xs text-destructive">
          Non salvata: il numero resta sul telefono e riprovo quando torna la rete.
          <button
            type="button"
            onClick={salva}
            className="inline-flex min-h-11 items-center font-medium underline lg:min-h-0"
          >
            Riprova ora
          </button>
        </div>
      )}
    </li>
  );
}

/** Richiama una scheda intera dentro l'allenamento in corso. */
function AggiungiScheda({
  allenamentoId,
  schede,
  onAggiunta,
}: {
  allenamentoId: string;
  schede: SchedaRiepilogo[];
  onAggiunta: (serie: number, nome: string) => void;
}) {
  const toast = useToast();
  const [scelta, setScelta] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const utilizzabili = schede.filter((s) => s.voci > 0);
  if (utilizzabili.length === 0) return null;

  async function aggiungi() {
    const scheda = utilizzabili.find((s) => s.id === scelta);
    if (!scheda) return;
    setInCorso(true);
    try {
      const n = await aggiungiSchedaAdAllenamento(allenamentoId, scheda.id);
      setScelta("");
      onAggiunta(n, scheda.nome);
    } catch {
      toast({ messaggio: "Scheda non aggiunta: controlla la connessione e riprova.", tono: "errore" });
    } finally {
      setInCorso(false);
    }
  }

  return (
    <Card>
      <CardTitle>Richiama una scheda</CardTitle>
      <p className="mt-1 text-sm text-muted-foreground">
        Aggiunge tutti i suoi esercizi qui sotto, coi numeri previsti: poi
        correggi solo carichi e ripetizioni.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <select
          value={scelta}
          onChange={(e) => setScelta(e.target.value)}
          aria-label="Scheda da aggiungere"
          className={`${inputClass} flex-1`}
        >
          <option value="">Scegli una scheda…</option>
          {utilizzabili.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome} ({s.serie} serie)
            </option>
          ))}
        </select>
        <button
          onClick={aggiungi}
          disabled={!scelta || inCorso}
          className={bottoneClass}
        >
          <ClipboardList className="h-4 w-4" />
          {inCorso ? "Aggiungo…" : "Aggiungi"}
        </button>
      </div>
    </Card>
  );
}

/** Data, nome e durata modificabili sul posto: la durata guida la stima delle calorie. */
function IntestazioneAllenamento({
  dati,
  onSalvato,
}: {
  dati: AllenamentoConSerie;
  onSalvato: () => void;
}) {
  const [modifica, setModifica] = useState(false);
  const [nome, setNome] = useState(dati.nome ?? "");
  const [durata, setDurata] = useState(dati.durata_min?.toString() ?? "");
  const [data, setData] = useState(dati.data);
  const [inCorso, setInCorso] = useState(false);
  const toast = useToast();

  async function salva() {
    setInCorso(true);
    try {
      await aggiornaAllenamento(dati.id, {
        data: data || dati.data,
        nome: nome.trim() || null,
        durata_min: durata ? Number(durata) : null,
        note: dati.note,
      });
    } catch {
      toast({ messaggio: "Non salvato: controlla la connessione e riprova.", tono: "errore" });
      return;
    } finally {
      setInCorso(false);
    }
    setModifica(false);
    onSalvato();
  }

  if (modifica) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {/* La data si corregge anche dopo: un allenamento si registra spesso
              a fine giornata o il giorno dopo, e sbagliarla non deve
              costringere a rifare tutto da capo. */}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Data</span>
            <input
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Nome</span>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Petto e tricipiti"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Durata (min)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={durata}
              onChange={(e) => setDurata(e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
        <div className="flex gap-2">
          <button onClick={salva} disabled={inCorso} className={bottonePrimarioClass}>
            {inCorso ? "Salvo…" : "Salva"}
          </button>
          <button onClick={() => setModifica(false)} className={bottoneClass}>
            Annulla
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
      <div>
        <h2 className="text-lg font-semibold">
          {dati.nome || `Allenamento del ${formatDate(dati.data)}`}
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {formatDate(dati.data)}
          {dati.durata_min ? ` · ${dati.durata_min} min` : " · durata non indicata"}
        </p>
        {dati.kcal !== null ? (
          <p className="mt-1 inline-flex items-center gap-1 text-sm">
            <Flame className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium">~{dati.kcal} kcal</span>
            <span className="text-muted-foreground">stimate</span>
          </p>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            {dati.durata_min
              ? "Per stimare le calorie serve il peso corporeo in Alimentazione › Obiettivi."
              : "Indica la durata per avere una stima delle calorie."}
          </p>
        )}
      </div>
      <button onClick={() => setModifica(true)} className={bottoneClass}>
        Modifica
      </button>
    </div>
  );
}

/** Ricerca fra gli esercizi già caricati: nessuna chiamata mentre si scrive. */
function SelettoreEsercizio({
  esercizi,
  onScelto,
}: {
  esercizi: Esercizio[];
  onScelto: (e: Esercizio) => void;
}) {
  const [query, setQuery] = useState("");
  const risultati = useMemo(
    () => cercaEsercizi(esercizi, query, 8),
    [esercizi, query]
  );

  return (
    <div className="mt-3 flex flex-col gap-2">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cerca l'esercizio…"
          aria-label="Cerca l'esercizio da aggiungere"
          className={`${inputClass} w-full pl-9`}
        />
      </label>
      {risultati.length > 0 && (
        <ul className="space-y-1">
          {risultati.map((e) => (
            <li key={`${e.fonte}-${e.id}`}>
              <button
                onClick={() => onScelto(e)}
                className="flex min-h-11 w-full items-center gap-3 rounded-md border p-2 text-left text-sm transition hover:bg-accent"
              >
                <Miniatura esercizio={e} lato={40} />
                <span className="min-w-0 flex-1">
                  <span className="block capitalize">{e.nome}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {muscoliDisegnabili(e)
                      .primari.map((m) => NOME_MUSCOLO[m])
                      .join(", ") || "Muscoli non indicati"}
                  </span>
                </span>
                <Plus className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * I campi cambiano col tipo di esercizio: per il cardio ripetizioni e carico
 * non vogliono dire niente, e chiederli comunque sarebbe solo rumore.
 */
function FormSerie({
  allenamentoId,
  esercizio,
  onAggiunta,
  onCambia,
}: {
  allenamentoId: string;
  esercizio: Esercizio;
  onAggiunta: () => void;
  onCambia: () => void;
}) {
  const cardio = isCardio(esercizio);
  const { primari, secondari } = muscoliDisegnabili(esercizio);

  const [quante, setQuante] = useState("3");
  const [ripetizioni, setRipetizioni] = useState("");
  const [peso, setPeso] = useState("");
  const [durata, setDurata] = useState("");
  const [distanza, setDistanza] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function aggiungi() {
    const valori = {
      ripetizioni: numeroFacoltativo(ripetizioni),
      peso_kg: numeroFacoltativo(peso),
      durata_min: numeroFacoltativo(durata),
      distanza_km: numeroFacoltativo(distanza),
    };
    if (Object.values(valori).some((v) => Number.isNaN(v))) {
      setErrore("Un valore non è un numero: controlla i campi (va bene anche la virgola, es. 62,5).");
      return;
    }
    setErrore(null);
    setInCorso(true);
    try {
      await aggiungiSerie(
        allenamentoId,
        {
          esercizio_id: esercizio.id,
          esercizio_fonte: esercizio.fonte,
          esercizio_nome: esercizio.nome,
          ...valori,
        },
        quante ? Number(quante) : 1
      );
      onAggiunta();
    } catch {
      setErrore("Serie non aggiunte: controlla la connessione e riprova.");
    } finally {
      setInCorso(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Miniatura esercizio={esercizio} lato={56} />
        <div className="min-w-0 flex-1">
          <span className="block font-medium capitalize">{esercizio.nome}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[...primari, ...secondari].map((m) => NOME_MUSCOLO[m]).join(", ") ||
              "Muscoli non indicati"}
          </span>
        </div>
        <button
          onClick={onCambia}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
          Cambia
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Quante serie</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            value={quante}
            onChange={(e) => setQuante(e.target.value)}
            className={inputClass}
          />
        </label>
        {cardio ? (
          <>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Durata (min)</span>
              <NumberInput value={durata} onChange={setDurata} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Distanza (km)</span>
              <NumberInput value={distanza} onChange={setDistanza} />
            </label>
          </>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Ripetizioni</span>
              <NumberInput value={ripetizioni} onChange={setRipetizioni} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Carico (kg)</span>
              <NumberInput value={peso} onChange={setPeso} placeholder="es. 62,5" />
            </label>
          </>
        )}
      </div>
      {errore && (
        <p role="alert" className="text-sm text-destructive">
          {errore}
        </p>
      )}

      <button
        onClick={aggiungi}
        disabled={inCorso}
        className={`${bottonePrimarioClass} self-start`}
      >
        <Plus className="h-4 w-4" />
        {inCorso ? "Aggiungo…" : `Aggiungi ${quante || 1} serie`}
      </button>
    </div>
  );
}
