import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth/session";
import { getServizioProd } from "@/lib/cf";
import { getAmbiente } from "@/core/versioni/ambiente";
import { importaDatiSync } from "@/lib/sync/importa";
import {
  COOKIE_ESITO,
  COOKIE_SYNC,
  ORIGINE_PROD,
  PERCORSO_ESPORTA,
  eLocale,
  type DatiSync,
  type EsitoSync,
} from "@/lib/sync/config";

/**
 * Sviluppo: il ritorno dalla pagina di consenso di produzione.
 *
 * Controlla che lo stato sia quello lasciato alla partenza (così nessuno può
 * far importare a qualcun altro dati scelti da lui), scambia codice e
 * verifier con produzione e scrive i dati ricevuti. L'esito resta in un
 * cookie per la pagina del backup: nell'indirizzo ci sarebbe finito testo
 * che chiunque può scrivere in un link.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  // L'host vero viene dall'intestazione: in locale req.url dice sempre
  // localhost, anche quando si è arrivati da 127.0.0.1.
  const host = req.headers.get("host") ?? url.host;
  const origineQui = `${url.protocol}//${host}`;
  const indietro = new URL("/impostazioni/backup", origineQui);
  if (getAmbiente() !== "dev") return NextResponse.redirect(indietro, 303);

  const jar = await cookies();
  const salvato = jar.get(COOKIE_SYNC)?.value;
  jar.delete({ name: COOKIE_SYNC, path: url.pathname });

  const fine = (esito: EsitoSync) => {
    // Un cookie regge circa 4 KB: con tante migration mancanti gli avvisi
    // lo farebbero scartare, e la pagina non direbbe niente.
    if (esito.avvisi) esito.avvisi = esito.avvisi.slice(0, 8).map((a) => a.slice(0, 160));
    jar.set(COOKIE_ESITO, JSON.stringify(esito), {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/impostazioni/backup",
      maxAge: 120,
    });
    return NextResponse.redirect(indietro, 303);
  };

  const user = await getSessionUser();
  if (!user || user.ruolo !== "superadmin") return fine({ ok: false, errore: "permessi" });

  let atteso: { state?: unknown; verifier?: unknown } = {};
  try {
    atteso = salvato ? JSON.parse(salvato) : {};
  } catch {}
  const state = url.searchParams.get("state");
  if (
    typeof atteso.state !== "string" ||
    typeof atteso.verifier !== "string" ||
    !state ||
    !uguali(state, atteso.state)
  ) {
    return fine({ ok: false, errore: "stato" });
  }
  if (url.searchParams.get("error")) return fine({ ok: false, errore: "annullato" });

  const codice = url.searchParams.get("code");
  if (!codice) return fine({ ok: false, errore: "scambio" });

  // Da Worker a Worker col service binding; in locale la stessa istanza.
  const servizio = getServizioProd();
  const origine = eLocale(host) ? `http://localhost:${host.split(":")[1] ?? "80"}` : ORIGINE_PROD;
  const richiesta = new Request(`${origine}${PERCORSO_ESPORTA}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codice, verifier: atteso.verifier }),
  });

  let dati: DatiSync;
  try {
    const risposta = servizio ? await servizio.fetch(richiesta) : await fetch(richiesta);
    if (!risposta.ok) return fine({ ok: false, errore: "scambio" });
    dati = (await risposta.json()) as DatiSync;
  } catch {
    return fine({ ok: false, errore: "scambio" });
  }
  if (dati?.formato !== 1 || typeof dati.email !== "string") {
    return fine({ ok: false, errore: "scambio" });
  }

  // Lo stesso account su prod e su dev si riconosce dall'email: chi è entrato
  // in produzione con un altro account non riempie questo con dati non suoi.
  if (dati.email.toLowerCase() !== user.email.toLowerCase()) {
    return fine({ ok: false, errore: "email", email: dati.email });
  }

  try {
    const { riepilogo, avvisi } = await importaDatiSync(dati, user.id);
    return fine({ ok: true, riepilogo, avvisi });
  } catch {
    return fine({ ok: false, errore: "copia" });
  }
}

/** Confronto a tempo costante fra due stringhe. */
function uguali(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const dynamic = "force-dynamic";
