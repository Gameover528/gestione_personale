"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { creaAbbonamentoAction, type AbbonamentoResult } from "../queries";
import { FREQUENZE, oggiISO } from "../types";
import {
  bottonePrimarioClass,
  inputClass,
} from "@/core/components/controls";
import { MessaggioErrore } from "@/core/components/MessaggioErrore";

const initialState: AbbonamentoResult = {};

export function AbbonamentoForm() {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(creaAbbonamentoAction, initialState);

  useEffect(() => {
    if (state.ok) router.push("/abbonamenti");
  }, [state.ok, router]);

  return (
    <form action={formAction} className="max-w-lg space-y-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="nome" className="text-sm font-medium">
          Nome
        </label>
        <input
          id="nome"
          name="nome"
          required
          placeholder="Es. Netflix, Assicurazione auto, Palestra…"
          className={inputClass}
        />
      </div>

      <div className="flex gap-4">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="importo" className="text-sm font-medium">
            Importo per rata
          </label>
          <input
            id="importo"
            name="importo"
            type="number"
            step="0.01"
            min="0"
            required
            className={inputClass}
          />
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="frequenza" className="text-sm font-medium">
            Frequenza
          </label>
          <select id="frequenza" name="frequenza" defaultValue="mensile" className={inputClass}>
            {FREQUENZE.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="data_inizio" className="text-sm font-medium">
          Data di inizio
        </label>
        <input
          id="data_inizio"
          name="data_inizio"
          type="date"
          defaultValue={oggiISO()}
          required
          className={inputClass}
        />
        <p className="text-xs text-muted-foreground">
          Se la scegli nel passato, le rate già scadute da allora a oggi verranno create
          subito automaticamente.
        </p>
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="addebito_automatico"
          defaultChecked
          className="mt-0.5 h-5 w-5 shrink-0 accent-primary-anello"
        />
        <span>
          <span className="font-medium">Addebito automatico</span>
          <span className="block text-xs text-muted-foreground">
            Lo paga la banca o la carta da sola: ogni rata, alla scadenza, si segna
            pagata. Toglila se le paghi a mano.
          </span>
        </span>
      </label>

      <div className="flex flex-col gap-1">
        <label htmlFor="note" className="text-sm font-medium">
          Note (facoltative)
        </label>
        <textarea id="note" name="note" rows={2} className={inputClass} />
      </div>

      <MessaggioErrore tentativo={state}>{state.error}</MessaggioErrore>

      <button
        type="submit"
        disabled={isPending}
        className={bottonePrimarioClass}
      >
        {isPending ? "Creazione…" : "Crea abbonamento"}
      </button>
    </form>
  );
}
