"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { getAmbiente } from "@/core/versioni/ambiente";
import { creaCodice } from "@/lib/oauth/token";
import { AMBITO_SYNC, eLocale, ritornoAmmesso } from "@/lib/sync/config";

/**
 * Produzione: la decisione presa sulla pagina del consenso alla copia.
 *
 * Come per le chat, i campi arrivano dal client e si ricontrolla tutto:
 * l'indirizzo di ritorno, la sfida PKCE, e che chi conferma sia un
 * superadmin. Il codice nasce solo qui, da un modulo inviato: aprire un
 * indirizzo non basta a farlo partire.
 */
export async function autorizzaSync(formData: FormData): Promise<void> {
  const host = (await headers()).get("host");
  if (getAmbiente() !== "prod" && !eLocale(host)) redirect("/");

  const utente = await requireSessionUser();
  const ritorno = String(formData.get("ritorno") || "");
  const state = String(formData.get("state") || "");
  const challenge = String(formData.get("code_challenge") || "");
  const decisione = String(formData.get("decisione") || "");

  if (!ritornoAmmesso(ritorno, host)) redirect("/");

  const u = new URL(ritorno);
  u.searchParams.set("state", state);

  if (decisione !== "consenti") {
    u.searchParams.set("error", "access_denied");
    redirect(u.toString());
  }
  // Una sfida S256 è sempre di 43 caratteri base64url.
  if (utente.ruolo !== "superadmin" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
    u.searchParams.set("error", "invalid_request");
    redirect(u.toString());
  }

  const codice = await creaCodice(utente.id, challenge, ritorno, AMBITO_SYNC);
  u.searchParams.set("code", codice);
  redirect(u.toString());
}
