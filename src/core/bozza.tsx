"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
  LE BOZZE: quello che si sta scrivendo non si perde.

  Un tocco sul velo, Esc, Indietro o un ricaricamento buttavano via una ricetta
  di dieci ingredienti senza dire niente. Invece di chiedere "Scartare le
  modifiche?" (che non può comparire su Indietro, e che nell'app non si usa: si
  disfa, non si conferma) quello che si scrive resta da parte e torna quando si
  riapre il modulo.

  Sta in sessionStorage: vale per questa scheda del browser e sparisce quando
  la si chiude. Uscendo dall'account si svuota (svuotaBozze); se invece la
  sessione scade e nella stessa scheda entra un altro, le bozze del primo si
  buttano (usaBozzeDi). Chi rientra col suo account ritrova la sua.
*/
const PREFISSO = "bozza:";
let proprietario = "";

/**
 * Di chi sono le bozze. Lo chiama la cornice dell'app mentre disegna, prima
 * di qualunque modulo che ne legga una.
 */
export function usaBozzeDi(utente: string): void {
  if (typeof window === "undefined" || proprietario === utente) return;
  proprietario = utente;
  try {
    for (const k of Object.keys(sessionStorage)) {
      if (k.startsWith(PREFISSO) && !k.startsWith(`${PREFISSO}${utente}:`)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {}
}

const nome = (chiave: string) => `${PREFISSO}${proprietario}:${chiave}`;

/** Quello che si salva: i valori e quelli da cui si era partiti. */
interface Bozza {
  base: Record<string, unknown>;
  valore: Record<string, unknown>;
}

/**
 * La bozza riportata su com'è il modulo adesso.
 *
 * Si riprendono solo i campi toccati da chi scriveva. Fra la bozza e la
 * riapertura il dato può essere cambiato: una bolletta con una nota a metà
 * viene segnata pagata dall'elenco, e rimettere tutta la bozza la farebbe
 * tornare da pagare. Se è cambiato proprio un campo toccato, vale quello
 * salvato.
 */
function riporta(bozza: Bozza, adesso: Record<string, unknown>): Record<string, unknown> {
  const t = JSON.stringify;
  const esito = { ...adesso };
  for (const k of Object.keys(adesso)) {
    const toccato = k in bozza.valore && t(bozza.valore[k]) !== t(bozza.base[k]);
    if (toccato && t(bozza.base[k]) === t(adesso[k])) esito[k] = bozza.valore[k];
  }
  return esito;
}

function leggi(chiave: string): string | null {
  try {
    return sessionStorage.getItem(nome(chiave));
  } catch {
    return null;
  }
}

function scrivi(chiave: string, valore: string | null): void {
  try {
    if (valore === null) sessionStorage.removeItem(nome(chiave));
    else sessionStorage.setItem(nome(chiave), valore);
  } catch {
    // Navigazione privata o spazio finito: si resta senza bozza, come prima.
  }
}

export function bozzaPresente(chiave: string): boolean {
  return leggi(chiave) !== null;
}

/** Il dato è stato salvato da un'altra parte rispetto al modulo della bozza. */
export function scartaBozza(chiave: string): void {
  scrivi(chiave, null);
}

/** Da chiamare all'uscita dall'account. */
export function svuotaBozze(): void {
  try {
    for (const k of Object.keys(sessionStorage)) {
      if (k.startsWith(PREFISSO)) sessionStorage.removeItem(k);
    }
  } catch {}
}

/**
 * Tiene da parte `valore` mentre cambia e lo ridà alla riapertura.
 *
 * `valore` dev'essere fatto solo di dati (niente File). È "sporco" quando è
 * diverso da com'era all'apertura, o quando lo dice `sporco` se il modulo
 * riempie da sé qualche campo dopo l'apertura.
 */
export function useBozza<T extends Record<string, unknown>>(
  chiave: string,
  valore: T,
  ripristina: (v: T) => void,
  sporco?: boolean
) {
  const testo = JSON.stringify(valore);
  const iniziale = useRef(testo);
  const [ripresa, setRipresa] = useState(false);
  /** Un modulo ripreso è sporco anche se non si è ancora toccato niente. */
  const ripresaRef = useRef(false);
  /** Salvato o scartato: da qui in poi non si scrive più niente. */
  const chiusa = useRef(false);
  const primo = useRef(true);

  // Dopo il montaggio e non nello stato iniziale: il server non ha la bozza, e
  // il primo disegno dev'essere uguale al suo.
  useEffect(() => {
    const salvata = leggi(chiave);
    if (!salvata) return;
    try {
      const riportata = riporta(JSON.parse(salvata) as Bozza, JSON.parse(iniziale.current));
      if (JSON.stringify(riportata) === iniziale.current) {
        scrivi(chiave, null);
        return;
      }
      ripresaRef.current = true;
      ripristina(riportata as T);
      setRipresa(true);
    } catch {
      scrivi(chiave, null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiave]);

  useEffect(() => {
    if (primo.current) {
      primo.current = false;
      return;
    }
    if (chiusa.current) return;
    const daTenere = ripresaRef.current || (sporco ?? testo !== iniziale.current);
    scrivi(chiave, daTenere ? `{"base":${iniziale.current},"valore":${testo}}` : null);
  }, [chiave, testo, sporco]);

  /** Il modulo è stato salvato, o si è scelto di non tenerlo. */
  const chiudi = useCallback(() => {
    chiusa.current = true;
    scrivi(chiave, null);
  }, [chiave]);

  /** Torna a com'era all'apertura, buttando la bozza. */
  const ricomincia = () => {
    ripresaRef.current = false;
    ripristina(JSON.parse(iniziale.current) as T);
    setRipresa(false);
    scrivi(chiave, null);
  };

  return { ripresa, chiudi, ricomincia };
}

/** Dice che il modulo non è vuoto perché si è ripreso, e come ricominciare. */
export function AvvisoBozza({
  ripresa,
  onRicomincia,
  nota,
}: {
  ripresa: boolean;
  onRicomincia: () => void;
  nota?: string;
}) {
  if (!ripresa) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border bg-muted/40 px-3 py-2 text-sm"
    >
      <span>
        Ho ripreso quello che stavi scrivendo.{nota ? ` ${nota}` : ""}
      </span>
      <button
        type="button"
        onClick={onRicomincia}
        className="inline-flex min-h-11 items-center font-medium text-primary-testo hover:underline lg:min-h-0"
      >
        Ricomincia da capo
      </button>
    </div>
  );
}
