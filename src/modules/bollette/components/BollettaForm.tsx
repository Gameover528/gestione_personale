"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createBolletta, updateBolletta, removeAllegato } from "../queries";
import { getBollettePreferenze } from "@/modules/impostazioni/queries";
import {
  type Bolletta,
  type BollettaInput,
  type TipoBolletta,
  type StatoBolletta,
  type StatoDivisione,
  TIPI,
  DIVISIONI,
  LIMITE_ALLEGATO_BYTE,
  quotaAltra,
} from "../types";
import { formatCurrency, importoInCampo, parseImporto } from "@/lib/utils";
import { AvvisoBozza, useBozza } from "@/core/bozza";
import {
  NumberInput,
  bottoneClass,
  bottonePrimarioClass,
  inputClass,
} from "@/core/components/controls";

/**
 * Carica un PDF e ne restituisce il percorso.
 *
 * Passa da una route invece che da una server action: quelle si fermano a
 * 1 MB, e una bolletta scansionata li supera. La dimensione si controlla anche
 * qui, prima di spedire: aspettare il caricamento di 30 MB per sentirsi dire
 * di no è tempo e traffico buttati, soprattutto da telefono.
 */
function controllaDimensione(f: File): void {
  if (f.size > LIMITE_ALLEGATO_BYTE) {
    const mb = (f.size / 1024 / 1024).toLocaleString("it-IT", { maximumFractionDigits: 1 });
    throw new Error(
      `"${f.name}" pesa ${mb} MB: il massimo è ${LIMITE_ALLEGATO_BYTE / 1024 / 1024} MB.`
    );
  }
}

async function caricaPdf(f: File): Promise<string> {
  controllaDimensione(f);
  const res = await fetch("/api/allegati", {
    method: "POST",
    body: f,
    headers: { "Content-Type": "application/pdf" },
  });
  const corpo = (await res.json().catch(() => null)) as { path?: string; error?: string } | null;
  if (!res.ok || !corpo?.path) {
    throw new Error(corpo?.error ?? `Caricamento di "${f.name}" non riuscito. Riprova.`);
  }
  return corpo.path;
}

/** Campo file: alto come gli altri e con il pulsante interno leggibile. */
const fileClass =
  "min-h-11 w-full rounded-md border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-sm file:font-medium lg:min-h-0";

export function BollettaForm({ initial }: { initial?: Bolletta }) {
  const router = useRouter();
  const editing = Boolean(initial);

  const [fornitore, setFornitore] = useState(initial?.fornitore ?? "");
  const [tipo, setTipo] = useState<TipoBolletta>(initial?.tipo ?? "luce");
  const [importo, setImporto] = useState(
    initial ? importoInCampo(Number(initial.importo)) : ""
  );
  const [dataScadenza, setDataScadenza] = useState(
    initial?.data_scadenza ?? ""
  );
  const [stato, setStato] = useState<StatoBolletta>(
    initial?.stato ?? "da_pagare"
  );
  const [dataPagamento, setDataPagamento] = useState(
    initial?.data_pagamento ?? ""
  );
  const [periodoInizio, setPeriodoInizio] = useState(
    initial?.periodo_inizio ?? ""
  );
  const [periodoFine, setPeriodoFine] = useState(initial?.periodo_fine ?? "");
  const [divisione, setDivisione] = useState<StatoDivisione>(
    initial?.divisione ?? "non_condivisa"
  );
  const [personeTue, setPersoneTue] = useState(
    initial ? String(initial.persone_tue) : "3"
  );
  const [personeAltre, setPersoneAltre] = useState(
    initial ? String(initial.persone_altre) : "2"
  );

  /** Da quando una bozza ha rimesso le sue persone, i valori di default no. */
  const personeRiprese = useRef(false);
  /** Le persone delle Preferenze, anche se una bozza non le ha fatte usare. */
  const personePreferite = useRef<{ tue: string; altre: string } | null>(null);

  // Per una nuova bolletta, precompila la divisione con i valori di default
  // impostati in Impostazioni → Preferenze moduli.
  useEffect(() => {
    if (editing) return;
    // Solo una precompilazione: se non arriva restano i valori di partenza.
    getBollettePreferenze()
      .then((p) => {
        personePreferite.current = { tue: String(p.persone_tue), altre: String(p.persone_altre) };
        if (personeRiprese.current) return;
        setPersoneTue(String(p.persone_tue));
        setPersoneAltre(String(p.persone_altre));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [note, setNote] = useState(initial?.note ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [allegatoPath, setAllegatoPath] = useState<string | null>(
    initial?.allegato_path ?? null
  );
  const [filePagamento, setFilePagamento] = useState<File | null>(null);
  const [pagamentoPath, setPagamentoPath] = useState<string | null>(
    initial?.pagamento_path ?? null
  );

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // I PDF non si possono tenere da parte: vanno riscelti, e l'avviso lo dice.
  const [toccato, setToccato] = useState(false);
  /** Le persone le ha scelte chi scrive, non le Preferenze. */
  const [personeToccate, setPersoneToccate] = useState(false);
  /** Per ridisegnare vuoti i campi file: il browser tiene il nome da sé. */
  const [giroFile, setGiroFile] = useState(0);
  const bozza = useBozza(
    initial ? `bolletta:${initial.id}` : "bolletta:nuova",
    { fornitore, tipo, importo, dataScadenza, stato, dataPagamento, periodoInizio, periodoFine, divisione, personeTue, personeAltre, personeToccate, note },
    (b) => {
      setFornitore(b.fornitore);
      setTipo(b.tipo);
      setImporto(b.importo);
      setDataScadenza(b.dataScadenza);
      setStato(b.stato);
      setDataPagamento(b.dataPagamento);
      setPeriodoInizio(b.periodoInizio);
      setPeriodoFine(b.periodoFine);
      setDivisione(b.divisione);
      // Se le aveva messe il modulo, valgono le Preferenze di adesso.
      setPersoneToccate(b.personeToccate);
      if (b.personeToccate) {
        personeRiprese.current = true;
        setPersoneTue(b.personeTue);
        setPersoneAltre(b.personeAltre);
      }
      setNote(b.note);
    },
    toccato
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (!periodoInizio || !periodoFine) {
        throw new Error("Indica il periodo di riferimento (dal e al).");
      }
      if (periodoFine < periodoInizio) {
        throw new Error("Il periodo 'al' non puo' precedere il 'dal'.");
      }
      const euro = parseImporto(importo);
      if (Number.isNaN(euro)) {
        throw new Error("L'importo non si legge: scrivilo così, 47,90 oppure 1.234,56.");
      }

      // Il tipo dichiarato dal browser è solo un primo filtro (alcuni telefoni
      // non lo dichiarano affatto): il controllo vero lo fa il server.
      if (file && file.type && file.type !== "application/pdf") {
        throw new Error("L'allegato deve essere un PDF.");
      }
      if (filePagamento && filePagamento.type && filePagamento.type !== "application/pdf") {
        throw new Error("La ricevuta di pagamento deve essere un PDF.");
      }

      // Prima di caricarne uno si controllano TUTTI E DUE: se la ricevuta è
      // troppo grande lo si dice subito, senza aver già spedito la bolletta.
      if (file) controllaDimensione(file);
      if (filePagamento) controllaDimensione(filePagamento);

      // I file appena caricati: se poi qualcosa fallisce — il secondo
      // caricamento o il salvataggio — vanno tolti, altrimenti restano in KV
      // senza nessuna bolletta che li citi, uno in più a ogni nuovo tentativo.
      const caricati: string[] = [];
      let path = allegatoPath;
      let pagPath = pagamentoPath;
      const payload = (): BollettaInput => ({
        fornitore: fornitore.trim(),
        tipo,
        importo: euro,
        data_scadenza: dataScadenza,
        stato,
        data_pagamento: stato === "pagata" ? dataPagamento || null : null,
        periodo_inizio: periodoInizio,
        periodo_fine: periodoFine,
        divisione,
        persone_tue:
          divisione === "non_condivisa" ? 3 : parseInt(personeTue || "0", 10),
        persone_altre:
          divisione === "non_condivisa" ? 2 : parseInt(personeAltre || "0", 10),
        note: note.trim() || null,
        allegato_path: path,
        pagamento_path: pagPath,
      });

      try {
        if (file) {
          path = await caricaPdf(file);
          caricati.push(path);
        }
        if (filePagamento) {
          pagPath = await caricaPdf(filePagamento);
          caricati.push(pagPath);
        }
        if (editing && initial) {
          await updateBolletta(initial.id, payload());
        } else {
          await createBolletta(payload());
        }
      } catch (err) {
        await Promise.allSettled(caricati.map((p) => removeAllegato(p)));
        throw err;
      }

      /*
        Solo ORA, a bolletta salvata, si cancellano i PDF che non le servono
        più: quelli tolti con "Rimuovi" e quelli sostituiti da un file nuovo.
        Prima "Rimuovi" cancellava subito il file, e se poi si premeva Annulla
        la bolletta restava collegata a un documento che non esisteva più.
        Se una cancellazione fallisce resta un file in più, non un file in meno.
      */
      const superati = [
        initial?.allegato_path !== path ? initial?.allegato_path : null,
        initial?.pagamento_path !== pagPath ? initial?.pagamento_path : null,
      ].filter((p): p is string => !!p);
      await Promise.allSettled(superati.map((p) => removeAllegato(p)));

      bozza.chiudi();
      router.push("/bollette");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore durante il salvataggio");
      setSaving(false);
    }
  }

  // "Rimuovi" toglie il PDF dal modulo, non dall'archivio: il file si cancella
  // solo se poi si salva (vedi handleSubmit). Fino ad allora si può tornare
  // indietro con "Ripristina", o con Annulla.
  function handleRemoveAllegato() {
    setAllegatoPath(null);
    setFile(null);
  }

  function handleRemovePagamento() {
    setPagamentoPath(null);
    setFilePagamento(null);
  }

  return (
    <form
      onSubmit={handleSubmit}
      // Le persone di default arrivano da sole dopo l'apertura: c'è una bozza
      // da tenere solo se qualcuno ha toccato un campo.
      onChange={() => setToccato(true)}
      className="max-w-xl space-y-4"
    >
      <AvvisoBozza
        ripresa={bozza.ripresa}
        onRicomincia={() => {
          bozza.ricomincia();
          setToccato(false);
          // "Da capo" è com'era il modulo appena aperto: con le persone delle
          // Preferenze, e con gli allegati di partenza.
          personeRiprese.current = false;
          setPersoneTue(initial ? String(initial.persone_tue) : (personePreferite.current?.tue ?? "3"));
          setPersoneAltre(initial ? String(initial.persone_altre) : (personePreferite.current?.altre ?? "2"));
          setGiroFile((g) => g + 1);
          setFile(null);
          setFilePagamento(null);
          setAllegatoPath(initial?.allegato_path ?? null);
          setPagamentoPath(initial?.pagamento_path ?? null);
        }}
        nota="Se avevi scelto un PDF, sceglilo di nuovo."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Fornitore">
          <input
            required
            value={fornitore}
            onChange={(e) => setFornitore(e.target.value)}
            className={inputClass}
            placeholder="Es. Enel, Iren…"
          />
        </Field>
        <Field label="Tipo">
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoBolletta)}
            className={inputClass}
          >
            {TIPI.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Importo (€)">
          <NumberInput required value={importo} onChange={setImporto} placeholder="47,90" />
        </Field>
        <Field label="Data scadenza">
          <input
            required
            type="date"
            value={dataScadenza}
            onChange={(e) => setDataScadenza(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Periodo dal">
          <input
            required
            type="date"
            value={periodoInizio}
            onChange={(e) => setPeriodoInizio(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Periodo al">
          <input
            required
            type="date"
            value={periodoFine}
            onChange={(e) => setPeriodoFine(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Stato">
          <select
            value={stato}
            onChange={(e) => setStato(e.target.value as StatoBolletta)}
            className={inputClass}
          >
            <option value="da_pagare">Da pagare</option>
            <option value="pagata">Pagata</option>
          </select>
        </Field>
        {stato === "pagata" && (
          <Field label="Data pagamento">
            <input
              type="date"
              value={dataPagamento ?? ""}
              onChange={(e) => setDataPagamento(e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        <Field label="Divisione spesa">
          <select
            value={divisione}
            onChange={(e) => setDivisione(e.target.value as StatoDivisione)}
            className={inputClass}
          >
            {DIVISIONI.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {divisione !== "non_condivisa" && (
        <div className="rounded-md border bg-muted/40 p-4">
          <p className="mb-3 text-sm font-medium">
            Ripartizione quota (paghi tu, recuperi la quota altrui)
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Persone tue">
              <input
                type="number"
                min="0"
                value={personeTue}
                onChange={(e) => {
                  setPersoneToccate(true);
                  setPersoneTue(e.target.value);
                }}
                className={inputClass}
              />
            </Field>
            <Field label="Persone altra famiglia">
              <input
                type="number"
                min="0"
                value={personeAltre}
                onChange={(e) => {
                  setPersoneToccate(true);
                  setPersoneAltre(e.target.value);
                }}
                className={inputClass}
              />
            </Field>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Da recuperare dall&apos;altra famiglia:{" "}
            <span className="font-semibold text-foreground">
              {formatCurrency(
                quotaAltra(
                  parseImporto(importo) || 0,
                  parseInt(personeTue || "0", 10),
                  parseInt(personeAltre || "0", 10)
                )
              )}
            </span>
          </p>
        </div>
      )}

      <Field label="Note">
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={inputClass}
          rows={3}
        />
      </Field>

      <Field label="Allegato PDF (bolletta)">
        {allegatoPath ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">PDF allegato</span>
            <button
              type="button"
              onClick={handleRemoveAllegato}
              className="text-destructive hover:underline"
            >
              Rimuovi
            </button>
          </div>
        ) : (
          <>
            <input
              key={giroFile}
              type="file"
              accept="application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className={fileClass}
            />
            {initial?.allegato_path && (
              <AvvisoRimozione
                sostituito={!!file}
                onRipristina={() => {
                  setAllegatoPath(initial.allegato_path);
                  setFile(null);
                }}
              />
            )}
          </>
        )}
      </Field>

      <Field label="Ricevuta di pagamento (PDF)">
        {pagamentoPath ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">Ricevuta allegata</span>
            <button
              type="button"
              onClick={handleRemovePagamento}
              className="text-destructive hover:underline"
            >
              Rimuovi
            </button>
          </div>
        ) : (
          <>
            <input
              key={giroFile}
              type="file"
              accept="application/pdf"
              onChange={(e) => setFilePagamento(e.target.files?.[0] ?? null)}
              className={fileClass}
            />
            {initial?.pagamento_path && (
              <AvvisoRimozione
                sostituito={!!filePagamento}
                onRipristina={() => {
                  setPagamentoPath(initial.pagamento_path);
                  setFilePagamento(null);
                }}
              />
            )}
          </>
        )}
      </Field>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className={bottonePrimarioClass}
        >
          {saving ? "Salvataggio…" : editing ? "Salva modifiche" : "Crea bolletta"}
        </button>
        <button
          type="button"
          onClick={() => {
            bozza.chiudi();
            router.back();
          }}
          className={bottoneClass}
        >
          Annulla
        </button>
      </div>
    </form>
  );
}

/** Il PDF precedente sparirà solo al salvataggio: lo si dice, e si può tornare indietro. */
function AvvisoRimozione({
  sostituito,
  onRipristina,
}: {
  sostituito: boolean;
  onRipristina: () => void;
}) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
      {sostituito
        ? "Il PDF precedente verrà sostituito quando salvi."
        : "Il PDF precedente verrà cancellato quando salvi."}
      {/* Alto 44 px su telefono: è il pulsante che si cerca dopo un tocco
          sbagliato, e sta subito sotto il campo file. */}
      <button
        type="button"
        onClick={onRipristina}
        className="inline-flex min-h-11 items-center px-1 font-medium text-primary-testo hover:underline lg:min-h-0"
      >
        Ripristina
      </button>
    </p>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}
