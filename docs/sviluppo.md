# Sviluppo e gestione

Tutto quello che serve per lavorare al progetto. Per capire *cosa fa* l'app e come si usa, vedi il [README](../README.md).

---

## Stack

- **Next.js 16** (App Router, TypeScript, React 19), compilato con Turbopack.
  - **Il middleware resta `src/middleware.ts`**, anche se Next 16 lo dà per deprecato e suggerisce `proxy.ts`. Il motivo è che `proxy.ts` gira solo sul runtime Node.js, e su Workers OpenNext lo dichiara *sperimentale e non supportato*. `middleware.ts` invece gira sul runtime edge, che è la strada supportata. L'avviso «The "middleware" file convention is deprecated» in build è quindi atteso. Si passa a `proxy.ts` quando OpenNext lo supporterà.
  - **Ogni versione principale di Next è supportata per 2 anni**, e OpenNext si rifiuta di compilarne una scaduta. Next 15 è scaduto il 21/10/2026, e dal giorno dopo la pipeline falliva. Next 16 scade il **21/10/2027**: l'aggiornamento a Next 17 va fatto prima.
- **Cloudflare Workers** come hosting, tramite l'adapter [OpenNext](https://opennext.js.org/cloudflare): nessun server da gestire.
- **D1** (SQLite gestito da Cloudflare) per tutti i dati: bollette, abbonamenti, diario, piatti, esercizi, allenamenti, schede, preferenze, utenti e sessioni.
- **Workers KV** per gli allegati PDF delle bollette e per la cache delle GIF degli esercizi.
- **Autenticazione scritta in casa** (niente Auth0/Supabase): email + password con PBKDF2, sessioni su cookie httpOnly, tutto in `src/lib/auth/`. Nessuna registrazione pubblica: gli account si creano con uno script.
- **Tailwind CSS**, **Recharts** (grafici), **dnd-kit** (drag-and-drop della dashboard).

Gira interamente sul piano gratuito di Cloudflare. Vale la pena sapere che quel piano dà **circa 10 ms di CPU per richiesta**: quando lo si sfora il browser riceve l'errore 1102 ("Worker exceeded resource limits"). È già successo mandando al client l'intero catalogo esercizi con le istruzioni — vedi il commento in `src/modules/esercizio/queries.ts`.

---

## Sviluppo locale

```bash
npm install
npm run dev
```

App su http://localhost:3000. Le variabili D1/KV non passano da `.env`: sono binding definiti in `wrangler.jsonc`, disponibili anche in `next dev` grazie a `initOpenNextCloudflareForDev()` in `next.config.mjs`.

Il database locale parte vuoto (solo schema): per provare l'app serve almeno un utente.

```bash
node scripts/seed-users.mjs "email" "password"
npx wrangler d1 execute gestione-personale-db --local --file=./d1/seed-users.sql
rm d1/seed-users.sql   # contiene l'hash della password: non si tiene e non si committa
```

Altri comandi: `npm run typecheck`, `npm run build`, `npm run preview` (build reale + anteprima sul runtime Workers: più fedele di `npm run dev` per provare qualcosa prima di pubblicarlo).

---

## I tre database

| | comando | chi lo usa |
|---|---|---|
| locale | `--local` | `npm run dev` e `npm run preview` sulla tua macchina |
| sviluppo | `--remote` su `gestione-personale-db-dev` | il worker `gestione-personale-dev` |
| produzione | `--remote` su `gestione-personale-db` | il sito vero |

⚠️ **Ogni comando `wrangler d1 execute` va scritto con `--local` o `--remote` esplicito.** Sono database separati: una modifica fatta in locale non si vede in produzione e viceversa. Lo stesso vale per `kv key put`.

```bash
# interrogare i dati veri
npx wrangler d1 execute gestione-personale-db --remote --command "select * from bollette order by created_at desc limit 5"

# log del worker di produzione, quando qualcosa non va live
npx wrangler tail

# export di backup (D1 non ne fa di automatici scaricabili)
npx wrangler d1 export gestione-personale-db --remote --output=backup.sql
```

### Portare i propri dati da produzione a sviluppo

Il worker di sviluppo **non ha accesso** al database di produzione: fino a novembre 2026 aveva il binding `DB_PROD`, cioè lettura e scrittura su tutti i dati veri a ogni push su `develop` (audit, SIC-04). Adesso c'è un giro di consenso, lo stesso delle chat collegate:

1. su sviluppo, Impostazioni › Backup › **Sincronizza ora** (solo superadmin) apre la pagina `/sync/autorizza` di produzione;
2. lì, entrati come superadmin, **Consenti** crea un codice monouso da 60 secondi, legato a PKCE, che torna solo a `https://gestione-personale-dev…/api/sync/ritorno`;
3. sviluppo scambia il codice con `POST /api/sync/esporta` di produzione (via il service binding `PROD`) e riceve solo i dati di chi ha dato il consenso, che sostituiscono i suoi su sviluppo.

Gli indirizzi ammessi stanno in `src/lib/sync/config.ts`. Il giro funziona solo se **produzione e sviluppo hanno la stessa versione** di questo codice: dopo un push su `develop` la copia riparte quando la stessa versione arriva su `main`.

**In locale** una sola istanza fa da tutte e due le parti: parti da `http://127.0.0.1:3000/impostazioni/backup` (sviluppo) ed entra anche su `http://localhost:3000` (produzione). Servono due origini diverse: partendo da `localhost` Next segue il redirect dal server e il cookie dello stato non arriva.

---

## Migrazioni: si applicano a mano

**La pipeline non tocca il database.** I file in `d1/migrations/` si lanciano a mano, e vanno lanciati **prima** di pubblicare il codice che li richiede — altrimenti il codice nuovo cerca tabelle che non esistono ancora.

```bash
npx wrangler d1 execute gestione-personale-db --local  --file=./d1/migrations/0011_qualcosa.sql
npx wrangler d1 execute gestione-personale-db-dev --remote --file=./d1/migrations/0011_qualcosa.sql
npx wrangler d1 execute gestione-personale-db --remote --file=./d1/migrations/0011_qualcosa.sql
```

Non c'è una tabella che tenga il conto di cosa è già passato, e va bene così: la domanda vera non è «l'ho lanciata?» ma «il suo effetto c'è?». Una migration registrata ma passata a metà risponderebbe sì alla prima e no alla seconda.

```bash
npm run migrazioni            # tutti e tre i database
npm run migrazioni local dev  # solo quelli indicati
```

Legge i file in `d1/migrations/`, ricava le tabelle e le colonne che dovrebbero esistere, interroga i database e dice **cosa manca e su quale**, con il comando pronto da incollare. Esce con codice 1 se manca qualcosa, quindi si può mettere davanti a un merge.

Controlla tabelle e colonne, non indici, tipi o dati caricati: il catalogo esercizi non caricato, per dire, non lo vede.

**Una migration può passare a metà.** È successo con la `0009`: alcune istruzioni erano andate, altre no, e le schede non si vedevano. Da lì la `0010`, scritta per essere rilanciabile senza danni. Se una migration fallisce a metà strada, la riparazione si scrive come nuovo file idempotente invece di rilanciare quello vecchio.

Il catalogo esercizi non è una migration ma un caricamento dati:

```bash
npx wrangler d1 execute gestione-personale-db --remote --file=./d1/seed-esercizi.sql
```

---

## Pubblicare

Basta il push: ci pensa `.github/workflows/deploy.yml`.

- `develop` → worker di sviluppo (`gestione-personale-dev`)
- `main` → produzione

Il deploy a mano (`npm run deploy:dev`, `npm run deploy:prod`) serve solo a pubblicare senza passare da git.

L'app sa in che ambiente gira dalla variabile `AMBIENTE` in `wrangler.jsonc` (`dev` o `prod`).

---

## Registro delle versioni

Vive in `src/core/versioni/changelog.ts` e si vede in **Impostazioni › Versioni**. Due convenzioni, entrambe standard:

- **[CalVer](https://calver.org)** per i numeri: un rilascio si chiama con la sua data, `2026.09.15`, e `2026.09.15.2` se ne capitano due nello stesso giorno.
- **[Keep a Changelog](https://keepachangelog.com)** per le voci: una riga ciascuna, classificate in Aggiunto / Modificato / Corretto / Rimosso / Sicurezza, scritte per chi usa l'app e non per chi legge il codice.

Come si lavora:

1. Mentre sviluppi, ogni modifica va in **`NON_RILASCIATO`**, nello stesso commit del codice che descrive.
2. Quando quel lavoro arriva in produzione, quelle righe diventano un nuovo `Rilascio` in testa a `RILASCI`, con la data del giorno, e `NON_RILASCIATO` torna a `null`.

Il campo `migrazioni` elenca cosa va applicato al database perché quel rilascio funzioni. Sul non rilasciato è una lista di controllo prima di pubblicare, con tanto di avviso giallo; sui rilasci passati resta come storia, in una riga.

---

## Account

Ci sono tre modi di far nascere un account:

1. **Registrazione pubblica** (`/registrati`): chiunque può chiedere un accesso. L'account nasce `in_attesa` e non vede un solo dato finché un amministratore non lo approva da **Impostazioni › Utenti**. Contro i programmi automatici c'è Turnstile (sotto).
2. **Creazione da Impostazioni › Utenti**, che crea account già attivi.
3. **Da terminale**, per il primo account di un ambiente nuovo:

```bash
node scripts/seed-users.mjs "nuovaemail@esempio.it" "passwordSicura"
npx wrangler d1 execute gestione-personale-db --remote --file=./d1/seed-users.sql
rm d1/seed-users.sql
```

Gli stati di un account sono `attivo`, `in_attesa`, `sospeso`, `bloccato`. Solo `attivo` vede l'app: `getSessionUser()` risponde "nessun utente" per tutti gli altri, ed è da quella funzione che dipendono tutte le query.

### Turnstile

Il filtro anti-bot della registrazione. Tre cose che si sbagliano facilmente, tutte e tre incontrate sul serio.

**1. Le `vars` non si ereditano fra ambienti.** `TURNSTILE_SITEKEY` va ripetuta sia nelle `vars` di primo livello sia in `env.dev.vars` di `wrangler.jsonc`. Se manca su un ambiente, lì il codice ripiega sulla chiave di prova, che genera un token finto — e il segreto vero lo rifiuta: la registrazione non funziona per nessuno. Wrangler lo segnala, ma è una riga facile da non leggere.

**2. Il segreto non sta nel file di configurazione.** Va messo per ogni ambiente:

```bash
npx wrangler secret put TURNSTILE_SECRET            # produzione
npx wrangler secret put TURNSTILE_SECRET --env dev  # sviluppo
```

In locale i segreti non ci sono: si mettono in un file **`.dev.vars`** nella radice (escluso da git), che `wrangler dev` e `npm run preview` leggono da soli:

```
TURNSTILE_SECRET=1x0000000000000000000000000000000AA
```

Quella è la chiave di prova che accetta tutto. Senza `.dev.vars`, in `npm run preview` la registrazione viene **rifiutata**: fuori dallo sviluppo, quando le chiavi mancano, `verificaTurnstile` dice di no invece di lasciare passare. È voluto — una registrazione chiusa si nota, una finta-protetta no.

**3. Ogni hostname va dichiarato sul widget.** Cloudflare accetta solo nomi completi, niente caratteri jolly. Se manca, il widget non compare e in console si legge **errore 110200**. Vanno aggiunti tutti:

- `gestione-personale.personalmanage.workers.dev`
- `gestione-personale-dev.personalmanage.workers.dev`
- `localhost` (per `npm run preview`)

Nota: `workers.dev` è nella *public suffix list*, e ci sono segnalazioni di hostname `*.workers.dev` che Turnstile non accetta come dovrebbe. Se dopo averli aggiunti l'errore 110200 resta sui siti pubblicati, la strada è un dominio proprio.

`turnstileConfigurato()` in `src/lib/auth/turnstile.ts` dice se ci sono chiavi vere: serve a non credersi protetti quando non lo si è.

La CSP consente l'iframe del widget con `frame-src https://challenges.cloudflare.com`; lo script lo carichiamo noi col nonce della richiesta.

---

## Icone dell'app installabile (PWA)

Il manifest è generato da `src/app/manifest.ts`; le icone stanno in `public/`.

Due cose che si dimenticano facilmente:

- **`/manifest.webmanifest` deve restare pubblico.** Il browser lo scarica *prima* dell'installazione, quando non c'è ancora nessuna sessione: se il middleware lo rimanda al login, l'app non si installa. C'è un'eccezione esplicita in `src/middleware.ts`.
- **Safari non legge le icone SVG.** L'`apple-touch-icon` deve essere un PNG opaco, altrimenti sulla schermata Home dell'iPhone compare una miniatura della pagina al posto dell'icona.

Le sorgenti restano gli SVG; i PNG si rigenerano da lì con `sharp` (già fra le dipendenze):

```bash
node -e "
const sharp = require('sharp');
const { readFileSync } = require('node:fs');
const normale = readFileSync('public/icon.svg');
const maskable = readFileSync('public/icon-maskable.svg');
(async () => {
  await sharp(normale).resize(192, 192).png().toFile('public/icon-192.png');
  await sharp(normale).resize(512, 512).png().toFile('public/icon-512.png');
  await sharp(maskable).resize(512, 512).png().toFile('public/icon-maskable-512.png');
  await sharp(normale).resize(180, 180).flatten({ background: '#2563eb' }).png().toFile('public/apple-touch-icon.png');
})();
"
```

Non c'è service worker: l'app si installa e parte a schermo pieno, ma non funziona offline.

---

## Server MCP

`/api/mcp` espone all'app due attrezzi di **sola lettura** per una chat: `leggi_diario` e `leggi_peso`. Gli attrezzi stanno in `src/lib/mcp/attrezzi.ts`, il protocollo in `src/app/api/mcp/route.ts`.

L'accesso è protetto da **OAuth**: chi collega una chat passa dalla pagina del consenso dentro l'app, e ne esce un token legato al suo account. Il giro è descritto sotto.

Per lo sviluppo c'è una scorciatoia che salta tutto, da mettere in `.dev.vars` (escluso da git, e un Worker pubblicato non ce l'ha):

```
MCP_LOCALE=1
MCP_UTENTE=tuaemail@esempio.it
```

Con quelle due, le chiamate passano senza token e per l'utente indicato. Senza, serve il token: è il comportamento di produzione. **Non vanno mai messe in `wrangler.jsonc`.**

### Il giro OAuth

Cinque pezzi, tutti sull'app:

| pezzo | dove |
|---|---|
| «questa risorsa è protetta, si entra da lì» | `/.well-known/oauth-protected-resource/...` |
| «io rilascio i permessi, ecco come» | `/.well-known/oauth-authorization-server` |
| la pagina del consenso | `/oauth/authorize` |
| lo scambio codice → token | `/oauth/token` |
| vedere e staccare i collegamenti | Impostazioni › Profilo |

Il client è **uno solo, scritto nel codice e senza segreto** (`gestione-personale-chat`): è un client pubblico, e la sicurezza si regge su tre cose — il consenso dell'utente, l'elenco chiuso degli indirizzi di ritorno, e PKCE con S256, che è obbligatorio.

Codici e token sono salvati **come impronta SHA-256**, mai in chiaro. Il codice d'autorizzazione vive 60 secondi e si consuma al primo tentativo, riuscito o no. Il token d'accesso dura un'ora, quello di rinnovo sei mesi e **si sostituisce a ogni uso**: se qualcuno ne copia uno, il secondo che lo usa trova la porta chiusa, e la cosa si nota.

### Scrittura

Gli attrezzi che modificano stanno in `src/lib/mcp/scrittura.ts` e sono dietro un **permesso a parte** (`scrittura`): un collegamento nato per leggere non comincia a scrivere perché è cambiato il codice, e per averlo si rifà il consenso chiedendo `scope=lettura scrittura`. Chi ha solo la lettura non vede nemmeno gli attrezzi di scrittura nell'elenco.

Tre difese, nell'ordine in cui scattano:

1. **I valori devono tornare.** Per aggiungere un alimento servono anche proteine, carboidrati e grassi, e le calorie devono essere coerenti entro il 10% — lo stesso `valida()` usato sui dati di Open Food Facts. In app è un avviso, qui è un rifiuto: davanti all'app c'è una persona che vede il triangolo, davanti all'attrezzo no.
2. **Provenienza visibile.** Tutto nasce con `fonte = 'chat'`, e il diario lo mostra come «da una chat».
3. **Si disfa solo il proprio.** `annulla_aggiunta` filtra su `fonte = 'chat'`: una riga scritta dall'app non si cancella da lì, qualunque id le si passi.

### Per collegare una chat

Su claude.ai → Impostazioni → Connettori → Aggiungi connettore personalizzato:

- **URL**: `https://<dominio>/api/mcp`
- **Autenticazione**: *Accedi ora*
- **Client OAuth**: *Usa il tuo client OAuth*, identificativo `gestione-personale-chat`, nessun segreto

Il connettore manda al consenso dentro l'app; da lì in poi la chat legge con il token.

Per provarlo: `npm run preview`, poi

```bash
curl -s -X POST http://localhost:8788/api/mcp -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Per collegarlo a una chat serve un ponte, perché i client parlano con i server locali via stdio:

```bash
npx mcp-remote http://localhost:8788/api/mcp
```

Note di protocollo: trasporto *Streamable HTTP* ridotto all'osso — si risponde a una POST con un singolo oggetto JSON, niente SSE e niente sessioni. `GET` e `DELETE` rispondono 405, come la specifica prevede per chi non offre flussi. L'intestazione `Origin` viene controllata (la specifica lo impone: senza, una pagina web qualunque potrebbe parlare col server locale).

---

## Setup da zero (nuovo account Cloudflare)

```bash
npm install
npx wrangler login

npx wrangler d1 create gestione-personale-db
# copia il "database_id" in wrangler.jsonc → d1_databases[0].database_id

npx wrangler kv namespace create ALLEGATI
# copia l'"id" in wrangler.jsonc → kv_namespaces[0].id

# tutte le migration, in ordine
for f in d1/migrations/*.sql; do
  npx wrangler d1 execute gestione-personale-db --remote --file="$f"
done
npx wrangler d1 execute gestione-personale-db --remote --file=./d1/seed-esercizi.sql

node scripts/seed-users.mjs "tuaemail@esempio.it" "passwordSicura"
npx wrangler d1 execute gestione-personale-db --remote --file=./d1/seed-users.sql
rm d1/seed-users.sql
```

Se serve la ricerca alimenti USDA (opzionale): `npx wrangler secret put USDA_API_KEY`. Poi `npm run deploy`.

`scripts/migrate-data.mjs` serve solo a un'eventuale migrazione una tantum da un vecchio progetto Supabase: per un setup pulito non serve.

---

## Struttura

```
src/
  middleware.ts            sessione, protezione delle rotte, CSP e header di sicurezza
  app/
    login/                 pagina di accesso
    auth/signout/          logout
    manifest.ts            manifest PWA
    api/allegati/          serve i PDF da KV, protetta
    api/backup/            export dei dati
    api/esercizio-gif/     GIF degli esercizi, scaricate una volta e messe in cache su KV
    (app)/                 area protetta: una cartella per modulo
  core/
    modules/               tipi + registro centrale di macro-aree e moduli
    navigazione/           sidebar, barra in basso su telefono
    components/            UI condivisa
    dashboard/             griglia widget drag-and-drop + preferenze
    theme/                 temi e colore dell'app
    versioni/              registro delle versioni
  lib/
    cf.ts                  accesso ai binding Cloudflare (D1, KV)
    auth/                  password, sessioni, ruoli, freno ai tentativi di accesso
    utils.ts               formattazione € e date
  modules/
    bollette/  abbonamenti/  alimentazione/  esercizio/  impostazioni/
d1/
  migrations/              schema, un file per modifica
  seed-esercizi.sql        catalogo di 1500 esercizi
scripts/
  seed-users.mjs           crea account
  genera-catalogo-esercizi.mjs  rigenera seed-esercizi.sql da ExerciseDB
  migrate-data.mjs         migrazione una tantum dal vecchio Supabase
```

---

## Aggiungere un modulo

1. Crea `src/modules/<nome>/module.config.ts` che esporta un `ModuleConfig` (id, label, icona, `basePath` univoco, voci `nav`, eventuali `widgets`).
2. Aggiungilo all'array `moduli` della macro-area giusta in `src/core/modules/registry.ts`. Per una macro-area nuova, aggiungi una voce a `macroAree`.
3. Aggiungi le pagine sotto `src/app/(app)/<nome>/`.
4. Se servono tabelle nuove, scrivi una migration in `d1/migrations/` e applicala (locale, dev, prod).
5. Aggiungi le voci al registro delle versioni.

Sidebar, menu e dashboard si aggiornano da soli.

---

## Regole da non dimenticare

- **Le query sono Server Action** (`"use server"` in cima a `queries.ts`). Un file `"use server"` può esportare **solo funzioni async**: una costante esportata fa fallire la build.
- **Gli argomenti di una Server Action arrivano dal client.** Il tipo TypeScript non protegge niente a runtime: un `Object.keys(input)` usato per costruire SQL è una falla di injection, e lo è stata davvero. Le colonne modificabili si dichiarano in un'allowlist e si filtra su quella.
- **Filtra sempre su `user_id`** preso dalla sessione (`requireSessionUser()` in `src/lib/auth/session.ts`). D1 non ha row-level security: l'isolamento fra utenti è responsabilità del codice.
- **`src/app/layout.tsx` deve sempre importare `"./globals.css"`**: la funzione "organizza importazioni" di alcuni editor lo toglie scambiandolo per inutilizzato. Se lo stile sparisce, è la prima cosa da guardare.
- **I file generati dagli script** (`d1/seed-users.sql`, `d1/migrate-data.sql`, `allegati-migrati/`) contengono dati e segreti reali: sono esclusi da git e vanno cancellati dopo l'uso.
- **Negli elenchi lunghi, `prefetch={false}`** sui link: senza, ogni risultato di ricerca fa partire una richiesta al worker.
