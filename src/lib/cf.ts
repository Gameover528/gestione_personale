import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Binding D1 (definito in wrangler.jsonc come "DB"). */
export function getDb(): D1Database {
  const { env } = getCloudflareContext();
  return env.DB;
}

/** Binding Workers KV per gli allegati PDF (definito in wrangler.jsonc come "ALLEGATI"). */
export function getAllegatiKv(): KVNamespace {
  const { env } = getCloudflareContext();
  return env.ALLEGATI;
}

/**
 * Il Worker di produzione visto da quello di sviluppo (service binding PROD,
 * solo in env.dev di wrangler.jsonc). Non dà accesso al database: è solo il
 * modo di chiamare /api/sync/esporta da Worker a Worker, che con un fetch
 * pubblico fra due *.workers.dev dello stesso account non passerebbe.
 * null in produzione e in locale.
 */
export function getServizioProd(): Fetcher | null {
  const { env } = getCloudflareContext();
  return env.PROD ?? null;
}
