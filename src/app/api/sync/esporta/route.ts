import { NextResponse } from "next/server";
import { getDb } from "@/lib/cf";
import { getAmbiente } from "@/core/versioni/ambiente";
import { consumaCodice, pkceCorrisponde } from "@/lib/oauth/token";
import {
  colonneDi,
  dipendenzeDi,
  ordinaPerDipendenze,
  tabelleUtente,
} from "@/lib/dati-utente";
import { AMBITO_SYNC, eLocale, ritornoAmmesso, type DatiSync } from "@/lib/sync/config";

/**
 * Produzione: consegna a sviluppo i dati di chi ha dato il consenso.
 *
 * Non c'è sessione, perché chi chiama è il Worker di sviluppo e non un
 * browser: a dire di chi sono i dati è il codice monouso nato dal consenso
 * (vedi src/lib/sync/config.ts). Per averli servono insieme
 * - il codice, che vale 60 secondi, si consuma alla prima prova ed è stato
 *   mandato solo all'indirizzo di ritorno di sviluppo;
 * - il verifier PKCE, che non è mai uscito da sviluppo;
 * - un codice nato per questo giro (ambito sync-dev), non per le chat;
 * - che chi l'ha concesso sia ancora un superadmin attivo.
 * Qualunque cosa manchi, la risposta è la stessa e non dice quale.
 */
export async function POST(req: Request) {
  const host = req.headers.get("host") ?? new URL(req.url).host;
  if (getAmbiente() !== "prod" && !eLocale(host)) {
    return new NextResponse(null, { status: 404 });
  }

  const rifiuto = () =>
    NextResponse.json(
      { error: "invalid_grant" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return rifiuto();
  }
  const { codice, verifier } = (corpo ?? {}) as Record<string, unknown>;
  if (
    typeof codice !== "string" ||
    typeof verifier !== "string" ||
    codice.length > 100 ||
    verifier.length > 200
  ) {
    return rifiuto();
  }

  // Da qui il codice è bruciato, comunque vada.
  const risolto = await consumaCodice(codice);
  if (!risolto) return rifiuto();
  if (risolto.ambito !== AMBITO_SYNC) return rifiuto();
  if (!ritornoAmmesso(risolto.redirectUri, host)) return rifiuto();
  if (!(await pkceCorrisponde(verifier, risolto.codeChallenge))) return rifiuto();

  const db = getDb();
  const utente = await db
    .prepare("select id, email, nome, ruolo, stato from users where id = ?")
    .bind(risolto.userId)
    .first<{ id: string; email: string; nome: string | null; ruolo: string; stato: string }>();
  // Il consenso l'ha dato un superadmin, ma fra il consenso e lo scambio
  // può essere stato bloccato o declassato: conta com'è adesso.
  if (!utente || utente.ruolo !== "superadmin" || utente.stato !== "attivo") {
    return rifiuto();
  }

  // Le stesse tabelle del backup: tutte quelle con user_id, tranne l'accesso.
  const [schema, dipendenze] = await Promise.all([colonneDi(db), dipendenzeDi(db)]);
  const tabelle = tabelleUtente(schema);
  const ordine = ordinaPerDipendenze([...tabelle.keys()], dipendenze);

  const dati: DatiSync = {
    formato: 1,
    email: utente.email,
    nome: utente.nome,
    dipendenze,
    tabelle: await Promise.all(
      ordine.map(async (nome) => {
        // user_id resta qui: su sviluppo la persona ha un altro id.
        const colonne = tabelle.get(nome)!.filter((c) => c !== "user_id");
        const { results } = await db
          .prepare(`select ${colonne.join(", ")} from ${nome} where user_id = ?`)
          .bind(utente.id)
          .all<Record<string, unknown>>();
        return { nome, colonne, righe: results ?? [] };
      })
    ),
  };

  return NextResponse.json(dati, { headers: { "Cache-Control": "no-store" } });
}

export const dynamic = "force-dynamic";
