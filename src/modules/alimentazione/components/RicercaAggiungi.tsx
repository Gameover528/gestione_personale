"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { addPasto, createPiatto, listPiatti, updatePasto } from "../queries";
import {
  NUTRIENTI,
  PASTI,
  a100,
  fonteLabel,
  fmtQuantita,
  pastoSuggerito,
  piattoComeAlimento,
  pluralePorzione,
  type AlimentoRicerca,
  type Nutriente,
  type Pasto,
  type PastoDiario,
  type PiattoConValori,
  type ValoriNutrizionali,
  carboidratiConFibre,
} from "../types";
import {
  NumberField,
  NumberInput,
  TabBar,
  inputClass,
  bottoneClass,
  bottonePrimarioClass,
} from "@/core/components/controls";
import { useRicercaAlimenti } from "./useRicercaAlimenti";
import { RicercaFeedback } from "./RicercaFeedback";
import { AvvisoDati, AvvisoDatiEsteso } from "./AvvisoDati";
import { BOZZA_PIATTO_NUOVO, PiattoEditor } from "./PiattoEditor";
import { AvvisoBozza, bozzaPresente, scartaBozza, useBozza } from "@/core/bozza";
import { useToast } from "@/core/components/Toast";
import { Modale } from "@/core/components/Modale";
import { Search, Plus, Check, ArrowLeft, PencilLine } from "lucide-react";
import { cn, formatDate, oggiIso, parseNumero } from "@/lib/utils";
import { MessaggioErrore, useErroreModulo } from "@/core/components/MessaggioErrore";

/**
 * Due schede, non quattro.
 *
 * "Recenti" e "A mano" erano schede a sé, e questo costringeva a scegliere da
 * dove partire prima ancora di aver scritto una lettera: la pagina si apriva
 * sui recenti e la casella di ricerca non era nemmeno in vista. Ora i recenti
 * stanno sotto la ricerca vuota, dove sono un suggerimento e non una
 * destinazione, e "a mano" è il "+" accanto alla casella.
 */
type Modo = "cerca" | "piatti";

const TABS: { value: Modo; label: string }[] = [
  { value: "cerca", label: "Cerca" },
  { value: "piatti", label: "I miei piatti" },
];

const MODI: Modo[] = ["cerca", "piatti"];

/** Le due forme di piatto che la finestra del "+" sa creare. */
type TipoNuovo = "singolo" | "composto";

const TIPI_NUOVO: { value: TipoNuovo; label: string }[] = [
  { value: "singolo", label: "Piatto singolo" },
  { value: "composto", label: "Piatto composto" },
];

type Esito = "ok" | "duplicato" | "errore";

/** La bozza dell'alimento scritto a mano; quella della ricetta è dell'editor. */
const BOZZA_MANUALE = "alimento:manuale";

interface Duplicato {
  riga: PastoDiario;
  alimento: AlimentoRicerca;
  grammi: number;
  conPorzione: boolean;
  /** Se l'alimento va anche salvato tra i piatti una volta risolto il doppione. */
  salvaPiatto: boolean;
}

export function RicercaAggiungi({
  recentiIniziali,
  piattiIniziali,
}: {
  recentiIniziali: AlimentoRicerca[];
  piattiIniziali: PiattoConValori[];
}) {
  const params = useSearchParams();
  const oggi = oggiIso();

  const giornoUrl = params.get("data");
  const pastoUrl = params.get("pasto");

  const [data, setData] = useState(giornoUrl || oggi);
  const [pasto, setPasto] = useState<Pasto>(() =>
    pastoUrl && PASTI.some((x) => x.value === pastoUrl)
      ? (pastoUrl as Pasto)
      : pastoSuggerito()
  );

  // Se si arriva di nuovo su questa pagina con parametri diversi (es. dal "+"
  // di un altro pasto) il componente viene riusato e gli useState iniziali non
  // vengono rivalutati: senza questa sincronizzazione l'alimento finirebbe nel
  // giorno o nel pasto della visita precedente.
  useEffect(() => {
    if (giornoUrl) setData(giornoUrl);
  }, [giornoUrl]);
  useEffect(() => {
    if (pastoUrl && PASTI.some((x) => x.value === pastoUrl)) {
      setPasto(pastoUrl as Pasto);
    }
  }, [pastoUrl]);

  const [modo, setModo] = useState<Modo>(() => {
    const t = params.get("tab") as Modo | null;
    return t && MODI.includes(t) ? t : "cerca";
  });

  /** La finestra per creare un piatto a mano. `nuovo=1` la apre all'arrivo. */
  const [nuovoAperto, setNuovoAperto] = useState(() => params.get("nuovo") === "1");
  const [tipoNuovo, setTipoNuovo] = useState<TipoNuovo>("singolo");

  // I recenti arrivano dal server e si aggiornano da soli dopo un inserimento,
  // perche' le azioni di scrittura invalidano le pagine dell'area.
  const [recenti, setRecenti] = useState(recentiIniziali);
  useEffect(() => {
    setRecenti(recentiIniziali);
  }, [recentiIniziali]);

  // Ricerca in due fasi (piatti miei subito, fonti esterne dopo): la logica
  // sta nell'hook, condivisa con l'editor dei piatti.
  const ricerca = useRicercaAlimenti({ piatti: piattiIniziali });

  const [sel, setSel] = useState<AlimentoRicerca | null>(null);
  /**
   * Vero solo per un alimento appena scritto a mano in questa schermata: le
   * righe di diario riproposte tra i recenti hanno anch'esse fonte "manuale",
   * ma sono già nell'archivio e non vanno risalvate come nuovo piatto.
   */
  const [manualeNuovo, setManualeNuovo] = useState(false);
  const [salvaComePiatto, setSalvaComePiatto] = useState(true);
  const piattoSalvato = useRef(false);
  const [unita, setUnita] = useState<"g" | "porzioni">("g");
  const [quantita, setQuantita] = useState("100");
  const [salvando, setSalvando] = useState(false);
  const [error, setError] = useErroreModulo();
  const toast = useToast();
  const [aggiunti, setAggiunti] = useState<string[]>([]);
  const [duplicato, setDuplicato] = useState<Duplicato | null>(null);

  function cambiaTab(m: Modo) {
    setModo(m);
    setSel(null);
    setError(null);
    setDuplicato(null);
  }

  /**
   * Ricerca ancora vuota: sotto la casella si mostrano i recenti.
   * Due caratteri è la stessa soglia che usa l'hook per partire.
   */
  const vuota = ricerca.q.trim().length < 2;

  /**
   * Un composto appena creato passa subito alla scelta della quantità.
   *
   * L'editor restituisce solo l'id, quindi il piatto completo si rilegge:
   * è una chiamata sola su un gesto raro, e la sola alternativa sarebbe
   * ricostruire a mano qui i valori che l'editor ha già calcolato.
   */
  async function apriPiattoAppenaCreato(id: string) {
    setNuovoAperto(false);
    try {
      const piatti = await listPiatti();
      const p = piatti.find((x) => x.id === id);
      if (p) seleziona(piattoComeAlimento(p));
      else setError("Piatto creato, ma non sono riuscito a rileggerlo.");
    } catch {
      setError("Piatto creato, ma non sono riuscito a rileggerlo.");
    }
  }

  /** Prepara il form di dettaglio per l'alimento scelto. */
  function seleziona(a: AlimentoRicerca, appenaScrittoAMano = false) {
    setSel(a);
    setError(null);
    setDuplicato(null);
    setManualeNuovo(appenaScrittoAMano);
    piattoSalvato.current = false;
    const porzione = Number(a.porzione_g ?? 0);
    const perPorzioni = porzione > 0;
    setUnita(perPorzioni ? "porzioni" : "g");
    setQuantita(
      perPorzioni
        ? arrotonda(Number(a.quantita_default_g ?? porzione) / porzione)
        : arrotonda(Number(a.quantita_default_g ?? 100))
    );
  }

  const porzioneG = Number(sel?.porzione_g ?? 0);
  const valoreQuantita = parseNumero(quantita);
  const grammi =
    unita === "porzioni" && porzioneG > 0
      ? valoreQuantita * porzioneG
      : valoreQuantita;
  const f = grammi / 100;

  /** Cambia unita' mantenendo la stessa quantita' reale in grammi. */
  function convertiUnita(nuova: "g" | "porzioni") {
    if (nuova === unita || porzioneG <= 0) return;
    setQuantita(nuova === "g" ? arrotonda(grammi) : arrotonda(grammi / porzioneG));
    setUnita(nuova);
  }

  /**
   * Salva l'alimento tra i piatti, se richiesto. Il "se richiesto" arriva come
   * parametro e non dallo stato: dentro la stessa azione lo stato non è ancora
   * aggiornato, e un errore qui creerebbe piatti doppi.
   */
  async function salvaPiattoSeServe(a: AlimentoRicerca, richiesto: boolean) {
    if (!richiesto || piattoSalvato.current) return;
    piattoSalvato.current = true;
    await createPiatto(
      {
        nome: a.nome,
        marca: a.marca || null,
        tipo: "diretto",
        valori100: a.per100,
        porzione_nome: a.porzione_nome ?? null,
        porzione_g: a.porzione_g ?? null,
      },
      []
    );
  }

  /**
   * Inserisce una riga di diario. Se lo stesso alimento è già nel pasto
   * e non si è chiesto di forzare, non inserisce nulla e segnala il doppione:
   * decide l'utente se sommare le quantità o tenere due righe separate.
   */
  async function inserisci(
    a: AlimentoRicerca,
    quantita_g: number,
    conPorzione: boolean,
    forzato: boolean,
    salvaPiatto: boolean
  ): Promise<Esito> {
    if (!(quantita_g > 0)) {
      setError("Indica una quantita' maggiore di zero.");
      return "errore";
    }
    const usaPorzione = conPorzione && Number(a.porzione_g ?? 0) > 0;
    // Un solo giro di rete: il doppione lo riconosce il server, che inserisce
    // oppure risponde qual e' la riga gia' presente.
    const esito = await addPasto(
      {
        data,
        pasto,
        nome_alimento: a.nome,
        marca: a.marca || null,
        quantita_g,
        porzione_nome: usaPorzione ? a.porzione_nome ?? "porzione" : null,
        porzione_g: usaPorzione ? Number(a.porzione_g) : null,
        ...a100(a.per100),
        fonte: a.fonte,
      },
      forzato
    );
    if (esito.stato === "duplicato" && esito.esistente) {
      setDuplicato({
        riga: esito.esistente,
        alimento: a,
        grammi: quantita_g,
        conPorzione,
        salvaPiatto,
      });
      return "duplicato";
    }
    await salvaPiattoSeServe(a, salvaPiatto);
    if (sel && manualeNuovo) scartaBozza(BOZZA_MANUALE);
    setAggiunti((prev) => [...prev, a.nome]);
    return "ok";
  }

  /** Aggiunta in un tap dalla lista dei recenti, con l'ultima quantita' usata. */
  async function aggiuntaRapida(a: AlimentoRicerca) {
    setSalvando(true);
    setError(null);
    try {
      const g = Number(a.quantita_default_g ?? a.porzione_g ?? 100);
      // Un recente è già nell'archivio: non va risalvato come nuovo piatto.
      const esito = await inserisci(a, g, true, false, false);
      if (esito === "ok") {
          }
    } catch {
      setError("Errore durante il salvataggio.");
    } finally {
      setSalvando(false);
    }
  }

  /**
   * Aggiunge al diario e resta su questa pagina: chi registra un pasto ne
   * inserisce spesso più di uno di fila, e riportarlo al diario ogni volta
   * (perdendo anche il giorno scelto) costringeva a ricominciare il percorso.
   */
  async function handleSave() {
    if (!sel) return;
    setSalvando(true);
    setError(null);
    try {
      const esito = await inserisci(
        sel,
        grammi,
        unita === "porzioni",
        false,
        manualeNuovo && salvaComePiatto
      );
      if (esito !== "ok") return;
      setSel(null);
      ricerca.setQ("");
    } catch {
      setError("Errore durante il salvataggio.");
    } finally {
      setSalvando(false);
    }
  }

  /**
   * Un tocco sul velo o Esc possono scappare: quello che si è scritto resta
   * da parte, e il messaggio offre di riprenderlo subito.
   */
  function chiudiNuovo() {
    setNuovoAperto(false);
    if (bozzaPresente(tipoNuovo === "singolo" ? BOZZA_MANUALE : BOZZA_PIATTO_NUOVO)) {
      toast({
        messaggio: "Piatto non salvato: l'ho tenuto da parte.",
        azione: { label: "Riprendi", onClick: () => setNuovoAperto(true) },
      });
    }
  }

  // ---- Risoluzione del doppione ----
  function chiudiDuplicato() {
    setDuplicato(null);
    setError(null);
  }

  /*
    Un errore solo, disegnato dove si sta guardando: nella finestra del
    doppione, nella scheda dell'alimento o, quando non c'è nessuna delle due
    (il "+" dei recenti), in cima all'elenco. Prima stava solo nella scheda, e
    un'aggiunta rapida andata male non diceva niente.
  */
  const messaggioErrore = (
    <MessaggioErrore tentativo={error ?? undefined}>{error?.testo}</MessaggioErrore>
  );

  async function sommaAlDuplicato() {
    if (!duplicato) return;
    setSalvando(true);
    setError(null);
    try {
      await updatePasto(duplicato.riga.id, {
        quantita_g: Number(duplicato.riga.quantita_g) + duplicato.grammi,
      });
      await salvaPiattoSeServe(duplicato.alimento, duplicato.salvaPiatto);
      if (sel && manualeNuovo) scartaBozza(BOZZA_MANUALE);
      setAggiunti((prev) => [...prev, duplicato.alimento.nome]);
      setDuplicato(null);
      setSel(null);
    } catch {
      setError("Errore durante il salvataggio.");
    } finally {
      setSalvando(false);
    }
  }

  async function aggiungiComunque() {
    if (!duplicato) return;
    setSalvando(true);
    setError(null);
    try {
      await inserisci(
        duplicato.alimento,
        duplicato.grammi,
        duplicato.conPorzione,
        true,
        duplicato.salvaPiatto
      );
      setDuplicato(null);
      setSel(null);
    } catch {
      setError("Errore durante il salvataggio.");
    } finally {
      setSalvando(false);
    }
  }


  /** Diario del giorno su cui si sta lavorando, non genericamente "oggi". */
  const hrefDiario =
    data === oggi ? "/alimentazione" : `/alimentazione?data=${data}`;

  return (
    <div className="max-w-2xl space-y-5">
      <Link
        href={hrefDiario}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-testo hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Torna al diario
      </Link>

      {/* Dove finisce quello che aggiungo: sempre visibile */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Giorno</span>
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Pasto</span>
          <select
            value={pasto}
            onChange={(e) => setPasto(e.target.value as Pasto)}
            className={inputClass}
          >
            {PASTI.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {aggiunti.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-success/40 bg-success/5 px-3 py-2 text-sm">
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4 text-success-testo" />
            Aggiunti: {aggiunti.join(", ")}
          </span>
          <Link
            href={hrefDiario}
            className="font-medium text-primary-testo hover:underline"
          >
            Vai al diario
          </Link>
        </div>
      )}

      {/*
        Doppione: sommare o tenere due righe? Va in primo piano, non in mezzo
        alla pagina: l'inserimento si interrompe qui, e se la domanda restasse
        fuori dallo schermo sembrerebbe che l'aggiunta non abbia funzionato.
      */}
      {/* Su Modale: prima era una copia a mano senza Esc e senza gestione del focus. */}
      {duplicato && (
        <Modale
          titolo="Alimento già presente"
          larghezza="stretta"
          onChiudi={chiudiDuplicato}
        >
          <p className="text-sm">
            <strong>{duplicato.alimento.nome}</strong> è già in{" "}
            {PASTI.find((p) => p.value === pasto)?.label.toLowerCase()} del{" "}
            {formatDate(data)}: {fmtQuantita(duplicato.riga)}.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={sommaAlDuplicato}
              disabled={salvando}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              Somma: {Math.round(Number(duplicato.riga.quantita_g))} +{" "}
              {Math.round(duplicato.grammi)} ={" "}
              {Math.round(Number(duplicato.riga.quantita_g) + duplicato.grammi)} g
            </button>
            <button
              onClick={aggiungiComunque}
              disabled={salvando}
              className="rounded-md border px-4 py-2 text-sm font-medium transition hover:bg-accent disabled:opacity-50"
            >
              Aggiungi una riga a parte
            </button>
            <button
              onClick={chiudiDuplicato}
              className="rounded-md px-4 py-2 text-sm font-medium text-muted-foreground transition hover:bg-accent"
            >
              Lascia stare
            </button>
          </div>
          {messaggioErrore}
        </Modale>
      )}

      {!sel && !duplicato && messaggioErrore}

      <TabBar
        items={TABS}
        value={modo}
        onChange={cambiaTab}
        label="Come aggiungere l'alimento"
      />

      {modo === "cerca" && !sel && (
        <>
          <div className="flex items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (ricerca.q.trim().length >= 2) ricerca.cerca(ricerca.q.trim());
              }}
              role="search"
              className="min-w-0 flex-1"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  autoFocus
                  value={ricerca.q}
                  onChange={(e) => ricerca.setQ(e.target.value)}
                  placeholder="Cerca un alimento (es. latte, pasta, pollo)…"
                  aria-label="Cerca un alimento"
                  className={cn(inputClass, "w-full pl-9")}
                />
              </div>
            </form>
            {/*
              Quello che prima era la scheda "A mano": sta accanto alla
              casella perché è dove si finisce quando la ricerca non trova
              niente, non un modo di partire.
            */}
            <button
              onClick={() => setNuovoAperto(true)}
              aria-label="Crea un piatto a mano"
              title="Crea un piatto a mano"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          {vuota ? (
            /* Ricerca vuota: al posto del nulla, quello che segni di solito. */
            recenti.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Scrivi cosa hai mangiato, oppure usa il <strong>+</strong> per
                crearlo a mano.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm font-medium">Ultimi che hai segnato</p>
                <ul className="divide-y overflow-hidden rounded-lg border">
                  {recenti.map((r, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <button
                        onClick={() => seleziona(r)}
                        className="min-w-0 flex-1 px-4 py-3 text-left text-sm hover:bg-accent"
                      >
                        <RigaAlimento a={r} ultimaVolta />
                      </button>
                      <button
                        onClick={() => aggiuntaRapida(r)}
                        disabled={salvando}
                        aria-label={`Aggiungi ${r.nome} con l'ultima quantità usata`}
                        title="Aggiungi con l'ultima quantita' usata"
                        className="mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-50"
                      >
                        <Plus className="h-5 w-5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                I tuoi piatti salvati compaiono per primi, subito; gli alimenti
                di Open Food Facts e USDA arrivano un attimo dopo.
              </p>

              {ricerca.risultati.length > 0 && (
                <ul className="divide-y overflow-hidden rounded-lg border">
                  {ricerca.risultati.map((r, i) => (
                    <li key={`${r.fonte}-${i}-${r.nome}`}>
                      <button
                        onClick={() => seleziona(r)}
                        className="w-full px-4 py-3 text-left text-sm hover:bg-accent"
                      >
                        <RigaAlimento a={r} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <RicercaFeedback
                stato={ricerca.stato}
                cercato={ricerca.cercato}
                risultati={ricerca.risultati.length}
                onRiprova={ricerca.riprova}
              />
            </>
          )}
        </>
      )}

      {modo === "piatti" && !sel && (
        <>
          {piattiIniziali.length === 0 ? (
            // Prima: "Creane uno nella sezione Piatti", senza link — e da
            // telefono quella sezione non era raggiungibile.
            <p className="text-sm text-muted-foreground">
              Nessun piatto salvato. Puoi crearne uno col <strong>+</strong> accanto
              alla ricerca, oppure dalla pagina{" "}
              <Link href="/alimentazione/piatti" className="text-primary-testo hover:underline">
                Piatti
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {piattiIniziali.map((p) => {
                const a = piattoComeAlimento(p);
                return (
                  <li key={p.id}>
                    <button
                      onClick={() => seleziona(a)}
                      className="w-full px-4 py-3 text-left text-sm hover:bg-accent"
                    >
                      <RigaAlimento a={a} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {nuovoAperto && (
        <Modale
          titolo="Crea un piatto"
          sottotitolo={`Finirà nel diario di ${formatDate(data)}, ${PASTI.find((p) => p.value === pasto)?.label.toLowerCase()}.`}
          icona={PencilLine}
          larghezza={tipoNuovo === "composto" ? "larga" : "media"}
          onChiudi={chiudiNuovo}
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <TabBar
                items={TIPI_NUOVO}
                value={tipoNuovo}
                onChange={setTipoNuovo}
                label="Che tipo di piatto"
              />
              <p className="text-xs text-muted-foreground">
                {tipoNuovo === "singolo"
                  ? "Un alimento solo, con i valori dell'etichetta."
                  : "Una ricetta fatta di ingredienti: i valori si calcolano da soli, e il piatto resta fra i tuoi."}
              </p>
            </div>

            {tipoNuovo === "singolo" ? (
              <FormManuale
                onContinua={(a) => {
                  setNuovoAperto(false);
                  seleziona(a, true);
                  // Spenta di default: un piatto scritto al volo di solito si
                  // mangia una volta e basta. La spunta per tenerlo e' nella
                  // scheda della quantita', subito prima di confermare.
                  setSalvaComePiatto(false);
                }}
                onAnnulla={() => setNuovoAperto(false)}
              />
            ) : (
              /*
                Un composto si salva sempre fra i piatti: comporlo costa
                fatica e buttarlo dopo un pasto non avrebbe senso. Qui
                l'editor non cambia pagina, restituisce l'id.
              */
              <PiattoEditor
                piatti={piattiIniziali}
                tipoFisso="composto"
                etichettaSalva="Salva e continua"
                onAnnulla={() => setNuovoAperto(false)}
                onSalvato={apriPiattoAppenaCreato}
              />
            )}
          </div>
        </Modale>
      )}

      {sel && (
        <div className="space-y-4 rounded-lg border p-4">
          <div>
            <p
              className={cn(
                "font-medium",
                sel.fonte !== "piatto" && sel.fonte !== "manuale" && "capitalize"
              )}
            >
              {sel.nome}
              {sel.marca ? (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  · {sel.marca}
                </span>
              ) : null}
            </p>
            <p className="text-xs text-muted-foreground">
              {Math.round(sel.per100.kcal)} kcal / 100 g · {fonteLabel(sel.fonte)}
            </p>
            {/* Qui c'è spazio per dire cosa non torna, invece di limitarsi
                all'icona: è il momento in cui si decide se registrarlo. */}
            <div className="mt-2">
              <AvvisoDatiEsteso valori={sel.per100} />
            </div>
            <button
              onClick={() => setSel(null)}
              className="mt-1 text-sm text-primary-testo hover:underline"
            >
              ← Indietro
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium">Quantita&apos;</span>
              <NumberInput
                value={quantita}
                onChange={setQuantita}
                className="w-28"
              />
            </label>
            {porzioneG > 0 ? (
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">Unita&apos;</span>
                <TabBar
                  label="Unità di misura"
                  value={unita}
                  onChange={convertiUnita}
                  items={[
                    {
                      value: "porzioni",
                      label: `${pluralePorzione(sel.porzione_nome?.trim() || "porzione", 2)} da ${Math.round(porzioneG)} g`,
                    },
                    { value: "g", label: "grammi" },
                  ]}
                />
              </div>
            ) : (
              <span className="pb-2 text-sm text-muted-foreground">grammi</span>
            )}
          </div>

          <div className="rounded-md bg-muted/40 p-3 text-sm">
            <span className="font-semibold">
              {Math.round(sel.per100.kcal * f)} kcal
            </span>{" "}
            <span className="text-muted-foreground">
              · {Math.round(grammi)} g · P {(sel.per100.proteine * f).toFixed(1)} g ·
              C {(carboidratiConFibre(sel.per100) * f).toFixed(1)} g · G{" "}
              {(sel.per100.grassi * f).toFixed(1)} g
            </span>
          </div>

          {manualeNuovo && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={salvaComePiatto}
                onChange={(e) => setSalvaComePiatto(e.target.checked)}
                className="h-4 w-4"
              />
              Salva anche tra i miei piatti, per riusarlo
            </label>
          )}

          {!duplicato && messaggioErrore}

          <div className="flex gap-3">
            <button
              onClick={handleSave}
              disabled={salvando || !(grammi > 0)}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              {salvando ? "Salvataggio…" : "Aggiungi al diario"}
            </button>
            <button
              onClick={() => setSel(null)}
              className="rounded-md border px-4 py-2 text-sm font-medium transition hover:bg-accent"
            >
              Annulla
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function arrotonda(v: number): string {
  if (!Number.isFinite(v)) return "0";
  return String(Math.round(v * 100) / 100);
}

function RigaAlimento({
  a,
  ultimaVolta = false,
}: {
  a: AlimentoRicerca;
  /** Nella lista dei recenti la quantita' proposta e' quella usata l'ultima volta. */
  ultimaVolta?: boolean;
}) {
  const porzione = Number(a.porzione_g ?? 0);
  const dettaglio =
    ultimaVolta && a.quantita_default_g
      ? `ultima volta ${quantitaLeggibile(a, Number(a.quantita_default_g))}`
      : porzione > 0
        ? `1 ${a.porzione_nome?.trim() || "porzione"} = ${Math.round(porzione)} g`
        : "";
  return (
    <>
      <span
        className={cn(
          "flex items-center gap-1.5 truncate font-medium",
          // I nomi delle fonti esterne arrivano in minuscolo; quelli scritti
          // dall'utente vanno lasciati come li ha scritti.
          a.fonte !== "piatto" && a.fonte !== "manuale" && "capitalize"
        )}
      >
        {/* L'avviso sta qui, prima ancora di scegliere: se i valori di questo
            risultato non tornano è meglio saperlo adesso che dopo averlo
            registrato nel diario. */}
        <AvvisoDati valori={a.per100} />
        <span className="truncate">
          {a.nome}
          {a.marca ? (
            <span className="font-normal text-muted-foreground"> · {a.marca}</span>
          ) : null}
        </span>
      </span>
      <span className="text-xs text-muted-foreground">
        {Math.round(a.per100.kcal)} kcal / 100 g · {fonteLabel(a.fonte)}
        {dettaglio ? ` · ${dettaglio}` : ""}
      </span>
    </>
  );
}

/** "1,5 piatto (525 g)" se c'e' una porzione, altrimenti "525 g". */
function quantitaLeggibile(a: AlimentoRicerca, grammi: number): string {
  const porzione = Number(a.porzione_g ?? 0);
  if (porzione <= 0) return `${Math.round(grammi)} g`;
  const n = Math.round((grammi / porzione) * 10) / 10;
  const nome = pluralePorzione(a.porzione_nome?.trim() || "porzione", n);
  return `${String(n).replace(".", ",")} ${nome} (${Math.round(grammi)} g)`;
}

/** Inserimento di un alimento non presente in nessun archivio. */
function FormManuale({
  onContinua,
  onAnnulla,
}: {
  onContinua: (a: AlimentoRicerca) => void;
  onAnnulla: () => void;
}) {
  const [nome, setNome] = useState("");
  const [marca, setMarca] = useState("");
  const [porzioneNome, setPorzioneNome] = useState("");
  const [porzioneG, setPorzioneG] = useState("");
  const [campi, setCampi] = useState<Record<Nutriente, string>>({
    kcal: "",
    proteine: "",
    carboidrati: "",
    grassi: "",
    fibre: "",
    zuccheri: "",
    sale: "",
  });
  const [errore, setErrore] = useErroreModulo();
  const bozza = useBozza(
    BOZZA_MANUALE,
    { nome, marca, porzioneNome, porzioneG, campi },
    (b) => {
      setNome(b.nome);
      setMarca(b.marca);
      setPorzioneNome(b.porzioneNome);
      setPorzioneG(b.porzioneG);
      setCampi(b.campi);
    }
  );

  function continua() {
    if (!nome.trim()) {
      setErrore("Indica il nome dell'alimento.");
      return;
    }
    const per100: ValoriNutrizionali = {
      kcal: parseNumero(campi.kcal),
      proteine: parseNumero(campi.proteine),
      carboidrati: parseNumero(campi.carboidrati),
      grassi: parseNumero(campi.grassi),
      fibre: parseNumero(campi.fibre),
      zuccheri: parseNumero(campi.zuccheri),
      sale: parseNumero(campi.sale),
    };
    if (per100.kcal <= 0) {
      setErrore("Indica almeno le calorie per 100 g.");
      return;
    }
    const g = parseNumero(porzioneG);
    // La bozza resta: qui non si è salvato ancora niente, e da "Indietro" si
    // deve ritrovare quello che si è scritto. La toglie chi lo mette nel diario.
    onContinua({
      nome: nome.trim(),
      marca: marca.trim(),
      fonte: "manuale",
      per100,
      porzione_nome: g > 0 ? porzioneNome.trim() || "porzione" : null,
      porzione_g: g > 0 ? g : null,
    });
  }

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <AvvisoBozza ripresa={bozza.ripresa} onRicomincia={bozza.ricomincia} />
      <p className="text-sm text-muted-foreground">
        Valori <span className="font-medium">per 100 g</span>, come sulle
        etichette.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Nome"
          aria-label="Nome dell'alimento"
          className={inputClass}
        />
        <input
          value={marca}
          onChange={(e) => setMarca(e.target.value)}
          placeholder="Marca (facoltativa)"
          aria-label="Marca"
          className={inputClass}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {NUTRIENTI.map((nu) => (
          <NumberField
            key={nu.value}
            label={`${nu.label} (${nu.unita})`}
            value={campi[nu.value]}
            onChange={(v) => setCampi((prev) => ({ ...prev, [nu.value]: v }))}
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-xs text-muted-foreground">
            Porzione (facoltativa): nome
          </span>
          <input
            value={porzioneNome}
            onChange={(e) => setPorzioneNome(e.target.value)}
            placeholder="fetta, barretta, piatto…"
            className={inputClass}
          />
        </label>
        <NumberField
          label="Peso porzione (g)"
          value={porzioneG}
          onChange={setPorzioneG}
        />
      </div>
      <MessaggioErrore tentativo={errore ?? undefined}>{errore?.testo}</MessaggioErrore>
      <div className="flex gap-3">
        <button onClick={continua} className={bottonePrimarioClass}>
          Continua
        </button>
        <button
          onClick={() => {
            bozza.chiudi();
            onAnnulla();
          }}
          className={bottoneClass}
        >
          Annulla
        </button>
      </div>
    </div>
  );
}
