"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { getAmbiente } from "@/core/versioni/ambiente";
import { nuovoSegreto, sfidaS256 } from "@/lib/oauth/token";
import {
  COOKIE_SYNC,
  ORIGINE_PROD,
  PERCORSO_CONSENSO,
  PERCORSO_RITORNO,
  RITORNO_DEV,
  eLocale,
} from "@/lib/sync/config";

/**
 * Sviluppo: comincia la copia dei propri dati da produzione.
 *
 * Non legge niente: prepara stato e verifier PKCE, li tiene in un cookie che
 * vede solo il ritorno, e manda il browser alla pagina di consenso di
 * produzione. Il resto lo fa api/sync/ritorno quando si torna (vedi
 * src/lib/sync/config.ts per il giro intero).
 *
 * Riservata al superadmin e all'ambiente di sviluppo; in locale una sola
 * istanza fa da tutte e due le parti.
 */
export async function avviaSincronizzazioneAction(): Promise<void> {
  const user = await requireSessionUser();
  if (user.ruolo !== "superadmin" || getAmbiente() !== "dev") redirect("/impostazioni/backup");

  const host = (await headers()).get("host");
  const locale = eLocale(host);
  /*
    In locale la "produzione" è sempre localhost, sulla stessa porta. Per
    provare il giro come online si parte da 127.0.0.1: due origini diverse,
    quindi il ritorno è una navigazione vera. Partendo da localhost tutto è
    la stessa origine, Next segue il redirect dal server e il cookie dello
    stato, che vale solo sul percorso di ritorno, non arriva.
  */
  const origine = locale ? `http://localhost:${host?.split(":")[1] ?? "80"}` : ORIGINE_PROD;
  const ritorno = locale ? `http://${host}${PERCORSO_RITORNO}` : RITORNO_DEV;

  const state = nuovoSegreto();
  const verifier = nuovoSegreto();
  (await cookies()).set(COOKIE_SYNC, JSON.stringify({ state, verifier }), {
    httpOnly: true,
    secure: true,
    // Lax basta: si torna da produzione con una navigazione normale (GET).
    sameSite: "lax",
    path: PERCORSO_RITORNO,
    maxAge: 10 * 60,
  });

  const u = new URL(PERCORSO_CONSENSO, origine);
  u.searchParams.set("ritorno", ritorno);
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", await sfidaS256(verifier));
  redirect(u.toString());
}
