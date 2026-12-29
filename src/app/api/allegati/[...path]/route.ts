import { NextResponse } from "next/server";
import { getAllegatiKv } from "@/lib/cf";
import { getSessionUser } from "@/lib/auth/session";

/**
 * Restituisce un allegato, solo a chi l'ha caricato.
 *
 * Il file esce sempre come PDF e chiuso in sé stesso, qualunque cosa ci sia
 * dentro. Gli allegati caricati prima che il caricamento controllasse la
 * firma %PDF portano ancora il tipo dichiarato allora dal browser: uno di
 * quelli poteva essere un .svg o un .html, e servito col suo tipo sarebbe
 * stato una pagina con script sull'origine dell'app. Oggi lo vedrebbe solo
 * chi l'ha caricato, ma il giorno che una bolletta si condivide diventerebbe
 * un XSS. Quindi:
 * - Content-Type fisso: quello salvato nei metadati non si usa più;
 * - nosniff: il browser non prova a indovinare un altro tipo;
 * - Content-Disposition inline con un nome .pdf: si apre nel visore del
 *   browser e, se si salva, si salva come PDF;
 * - una CSP che vieta tutto. Sui percorsi normali (…/uuid.pdf) arriva al
 *   browser quella del middleware, che ha la precedenza e blocca comunque gli
 *   script senza nonce. Ma il middleware salta i percorsi che finiscono in
 *   .svg, .png e simili, cioè proprio gli allegati vecchi col nome di
 *   un'immagine: lì non mette né CSP né nosniff, e valgono questi.
 * Un file che non è un PDF, così, nel visore dà "impossibile aprire" invece
 * di venire interpretato.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Non autenticato" }, { status: 401 });

  const { path: segments } = await params;
  const path = segments.join("/");

  // Ogni allegato è salvato sotto "<user_id>/...": si può accedere solo ai propri.
  if (!path.startsWith(`${user.id}/`)) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 403 });
  }

  const value = await getAllegatiKv().get(path, "arrayBuffer");
  if (!value) return NextResponse.json({ error: "Non trovato" }, { status: 404 });

  return new Response(value, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="allegato.pdf"',
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox; frame-ancestors 'self'",
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}

export const dynamic = "force-dynamic";
