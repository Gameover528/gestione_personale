"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ErroreModulo {
  testo: string;
  /** L'id del campo da correggere; assente se l'errore non è di un campo. */
  campo?: string;
}

/**
 * Lo stato dell'errore per i moduli che lo tengono da sé.
 *
 * Un oggetto e non una stringa: premere due volte "Registra" col campo vuoto
 * dà due volte lo stesso testo, e con una stringa React non ridisegna —
 * niente focus e niente annuncio la seconda volta. Un oggetto nuovo a ogni
 * invio, passato come `tentativo`, fa ripartire tutti e due.
 */
export function useErroreModulo() {
  const [errore, imposta] = useState<ErroreModulo | null>(null);
  const setErrore = useCallback(
    (testo: string | null, campo?: string) => imposta(testo ? { testo, campo } : null),
    []
  );
  return [errore, setErrore] as const;
}

/**
 * L'errore di un modulo, detto anche a chi non lo vede.
 *
 * Prima ogni modulo scriveva il suo paragrafo rosso: compariva sullo schermo
 * e basta. Chi usa un lettore di schermo premeva "Accedi" e non sentiva
 * niente, né che c'era un errore né quale. Qui il messaggio è una regione
 * `alert`, quindi viene letto quando compare.
 *
 * `campo` è l'id del campo da correggere: il focus ci torna, così si è già
 * nel punto giusto, e se il campo ha `aria-describedby` con l'`id` di questo
 * messaggio il lettore di schermo rilegge l'errore insieme al campo. Serve
 * anche al secondo tentativo sbagliato: il testo è lo stesso di prima, e una
 * regione che non cambia non viene riannunciata. Per quel caso `tentativo`
 * è un valore che cambia a ogni invio (lo stato restituito dall'azione va
 * benissimo). Se non c'è un campo solo da indicare (la registrazione, dove
 * l'errore può riguardare uno qualunque), con `tentativo` il focus va sul
 * messaggio stesso, che così viene letto e portato dentro lo schermo.
 *
 * Senza testo non disegna niente.
 */
export function MessaggioErrore({
  children,
  id,
  campo,
  tentativo,
  className,
}: {
  children?: ReactNode;
  id?: string;
  campo?: string;
  tentativo?: unknown;
  className?: string;
}) {
  const presente = Boolean(children);
  const paragrafo = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!presente) return;
    if (campo) document.getElementById(campo)?.focus();
    else if (tentativo !== undefined) paragrafo.current?.focus();
  }, [presente, campo, tentativo]);

  if (!presente) return null;
  return (
    <p
      ref={paragrafo}
      id={id}
      role="alert"
      tabIndex={-1}
      className={cn("text-sm text-destructive outline-none", className)}
    >
      {children}
    </p>
  );
}
