/// <reference types="@cloudflare/workers-types" />

/**
 * Estende l'interfaccia CloudflareEnv generata da `wrangler types`
 * (cloudflare-env.d.ts, rigenerata automaticamente e non versionata) con il
 * binding presente solo nell'ambiente di sviluppo: il Worker di produzione,
 * raggiungibile da Worker a Worker per chiamare /api/sync/esporta (vedi
 * src/lib/sync/config.ts). Non dà accesso al database di produzione: fino a
 * novembre 2026 qui c'era DB_PROD, tolto per la voce SIC-04 dell'audit.
 * Non esiste in produzione né in locale: va sempre trattato come
 * possibilmente assente.
 */
interface CloudflareEnv {
  PROD?: Fetcher;
}
