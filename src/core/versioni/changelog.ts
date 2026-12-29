/**
 * Registro delle versioni.
 *
 * NUMERAZIONE — CalVer (calver.org): un rilascio si chiama con la sua data,
 * `2026.09.15`, e `2026.09.15.2` se ne capitano due nello stesso giorno.
 * Non semver, perché semver risponde a "se aggiorno mi si rompe
 * l'integrazione?" e qui non c'è nessuna integrazione da rompere: ci sono
 * persone che usano l'app. A loro la data dice subito quanto è vecchio quello
 * che stanno guardando e da quando è cambiato qualcosa, mentre "0.6.0" era un
 * numero scelto a sentimento — tanto che le vecchie voci portavano etichette
 * (`0.5.1`, `0.6.0`) di rilasci che non sono mai esistiti.
 *
 * VOCI — formato Keep a Changelog (keepachangelog.com): ogni modifica è una
 * riga sola, asciutta come un messaggio di commit ma scritta per chi usa
 * l'app, classificata in Aggiunto / Modificato / Corretto / Rimosso /
 * Sicurezza. Così chi legge trova a colpo d'occhio la categoria che gli
 * interessa invece di scorrere un elenco piatto.
 *
 * COME SI LAVORA
 * 1. Mentre si sviluppa, ogni modifica si aggiunge a `NON_RILASCIATO`, nello
 *    stesso commit del codice che descrive.
 * 2. Quando il lavoro va in produzione, quelle righe diventano un nuovo
 *    `Rilascio` in testa a `RILASCI` con la data del giorno, e
 *    `NON_RILASCIATO` torna vuoto.
 *
 * Ogni modifica si scrive quindi **una volta sola**: prima era descritta nella
 * voce di sviluppo e poi riscritta nel riassunto di produzione, con il doppio
 * del lavoro e il rischio che le due versioni divergessero.
 *
 * `migrazioni` elenca cosa va applicato al database perché quel rilascio
 * funzioni: è una lista di controllo prima del merge, non un dettaglio
 * tecnico. Ci siamo già fermati due volte per una migration dimenticata.
 */

export type Ambiente = "dev" | "prod";

export type Categoria =
  | "aggiunto"
  | "modificato"
  | "corretto"
  | "rimosso"
  | "sicurezza";

/** Ordine in cui le categorie compaiono, e come si chiamano a schermo. */
export const CATEGORIE: { valore: Categoria; label: string }[] = [
  { valore: "aggiunto", label: "Aggiunto" },
  { valore: "modificato", label: "Modificato" },
  { valore: "corretto", label: "Corretto" },
  { valore: "rimosso", label: "Rimosso" },
  { valore: "sicurezza", label: "Sicurezza" },
];

export interface Modifica {
  categoria: Categoria;
  /** Una riga, in italiano, per chi usa l'app. */
  testo: string;
}

export interface Rilascio {
  /** CalVer: "2026.09.15", o "2026.09.15.2" per il secondo dello stesso giorno. */
  versione: string;
  data: string;
  modifiche: Modifica[];
  /** Cosa applicare al database perché funzioni (numero migration o descrizione). */
  migrazioni?: string[];
}

/**
 * Quello che sta su sviluppo e non è ancora andato in produzione.
 * `null` quando dev e produzione sono allineati.
 */
/**
 * Quello che sta su sviluppo e non è ancora in produzione.
 *
 * Non ha una data scritta a mano: ce l'aveva, ed è rimasta ferma per tre
 * settimane mentre le voci qui sotto crescevano, raccontando a chi leggeva una
 * cosa falsa. La data che conta è quella della build, che la pagina prende da
 * sé — un campo che bisogna ricordarsi di aggiornare è un campo che prima o poi
 * mente.
 */
export interface NonRilasciato {
  modifiche: Modifica[];
  migrazioni?: string[];
}

/**
 * Quando è stato compilato il codice in esecuzione, cioè quando è stato
 * pubblicato. Arriva da next.config.mjs, sostituita al momento della build.
 */
export function dataBuild(): string | null {
  return process.env.DATA_BUILD ?? null;
}

export const NON_RILASCIATO: NonRilasciato | null = {
  migrazioni: [
  ],
  modifiche: [
    { categoria: "corretto", testo: "In palestra senza rete le serie non si perdono più: se un numero non si salva compare un avviso, resta sul telefono e riparte da solo quando torna la connessione o riapri l'app, da qualunque pagina. Prima restava a schermo ma non era salvato." },
    { categoria: "corretto", testo: "Creare un allenamento, avviare una scheda, aggiungere o togliere esercizi e le azioni sugli utenti dicono quando non sono riusciti. Vale anche per «Annulla» nelle notifiche." },
    { categoria: "aggiunto", testo: "Una ricetta, un alimento o una bolletta a metà si ritrovano: se chiudi per sbaglio, torni indietro o ricarichi la pagina, l'app riprende quello che stavi scrivendo." },
    { categoria: "corretto", testo: "Nelle ricette si scrivono i grammi con la virgola, come 2,5: prima diventavano 25." },
    { categoria: "corretto", testo: "«Usa questi valori» nel calcolatore degli obiettivi non registra più una pesata di oggi col peso vecchio, e non cancella la nota della pesata. Il peso entra nel registro solo se lo cambi e solo quando salvi." },
    { categoria: "corretto", testo: "Gli importi di bollette e abbonamenti accettano la virgola e le migliaia, come 47,90 e 1.234,56." },
    { categoria: "aggiunto", testo: "«Segna come pagata» e «Segna come divisa» offrono Annulla, e dicono se il salvataggio non riesce." },
    { categoria: "corretto", testo: "Se il salvataggio di un piatto si interrompe, la ricetta resta com'era invece di perdere gli ingredienti." },
  ],
};

/** Dal più recente al più vecchio: l'ordine in cui vengono mostrati. */
export const RILASCI: Rilascio[] = [
  {
    versione: "2026.12.29",
    data: "2026-12-29",
    modifiche: [
      { categoria: "modificato", testo: "I grafici usano gli stessi colori qualunque tinta tu abbia scelto per l'app, e niente più rosso o verde dove non c'è un giudizio." },
      { categoria: "modificato", testo: "«Spesa per tipo» è un elenco di barre con nome e importo, dalla voce più cara: prima era una ciambella a sette colori che si leggeva solo passandoci sopra." },
      { categoria: "modificato", testo: "Disdire un abbonamento dal dettaglio non chiede più conferma: lo fa subito e offre «Annulla», come dall'elenco. Un abbonamento sospeso, se annulli, torna sospeso." },
      { categoria: "modificato", testo: "Notifiche, finestre e menu dal basso si aprono con un breve movimento, le barre si riempiono quando arrivano i dati e bottoni e schede rispondono al tocco. Se sul telefono hai chiesto meno movimento, l'app resta ferma." },
      { categoria: "corretto", testo: "In modifica della dashboard i pulsanti per spostare e togliere un riquadro, il cambio tema e i colori del Profilo sono abbastanza grandi da toccarli col dito." },
      { categoria: "corretto", testo: "Le scritte rosse, come «Scaduta», si leggono bene anche con il tema scuro." },
      { categoria: "corretto", testo: "Sui grafici, facendo scorrere il dito a destra e a sinistra si leggono i valori dei giorni, invece di spostare la pagina." },
      { categoria: "corretto", testo: "Con qualunque colore scelto nel Profilo, collegamenti, voce attiva della barra e contorno del campo selezionato si leggono bene: prima con Verde, Verde acqua o Ciano nel tema chiaro quasi sparivano." },
      { categoria: "aggiunto", testo: "Un abbonamento disdetto si può riattivare, dall'elenco o dal dettaglio: le rate ripartono da oggi. Dopo una riattivazione la dashboard indica la vera prossima rata, non più una data già passata." },
      { categoria: "corretto", testo: "Se riordinare la dashboard non riesce a salvare, i riquadri tornano come prima e l'app lo dice. Prima «Salvato» compariva anche quando il salvataggio falliva." },
      { categoria: "corretto", testo: "Nelle Preferenze un salvataggio fallito viene segnalato, e un campo lasciato vuoto non diventa più 0: le persone della divisione vanno da 1 a 20." },
      { categoria: "corretto", testo: "Aperti dal diario, gli obiettivi mostrano il calcolatore già compilato con i tuoi dati, invece che vuoto." },
      { categoria: "sicurezza", testo: "L'ambiente di sviluppo non può più leggere né scrivere il database di produzione. Per portare i propri dati su sviluppo si conferma su produzione, e arrivano solo quelli di chi ha confermato." },
      { categoria: "corretto", testo: "Se un obiettivo è rispettato, superato o non raggiunto ora lo dicono una parola e un'icona, non solo il verde o il rosso." },
      { categoria: "corretto", testo: "Gli errori dei moduli (accesso, registrazione, abbonamenti, piatti, peso e gli altri) vengono letti dai lettori di schermo, e dopo un accesso sbagliato si torna sul campo da correggere." },
      { categoria: "corretto", testo: "Nel tema scuro i grafici si leggono: il riquadro con i valori sotto il dito non è più bianco e le scritte degli assi sono più chiare." },
      { categoria: "corretto", testo: "La ricerca degli alimenti non insiste più quando Open Food Facts chiede di rallentare: aspetta un minuto e intanto lo dice subito, invece di far attendere a ogni lettera." },
      { categoria: "corretto", testo: "Se aggiungere un alimento col «+» dei recenti non riesce, per esempio senza rete, l'app lo dice: prima non compariva niente e il pasto sembrava registrato." },
      { categoria: "sicurezza", testo: "Gli allegati delle bollette si aprono sempre e solo come PDF, anche quelli caricati prima che l'app controllasse il tipo di file." },
    ],
  },
  {
    versione: "2026.10.23",
    data: "2026-10-23",
    migrazioni: [
      "0014 — password da cambiare al primo accesso",
      "0015 — addebito automatico degli abbonamenti",
    ],
    modifiche: [
      { categoria: "sicurezza", testo: "Una password scelta da un amministratore, per un account nuovo o come password temporanea, va cambiata al primo accesso e scade: dopo 24 ore la temporanea, dopo 7 giorni quella di un account nuovo. La password di un amministratore la può reimpostare solo il superadmin." },
      { categoria: "aggiunto", testo: "Abbonamenti con addebito automatico, attivo di default: le rate si segnano pagate da sole alla scadenza. Nel dettaglio di un abbonamento un pulsante segna pagate tutte insieme le rate arretrate, con Annulla." },
      { categoria: "corretto", testo: "I carboidrati si contano allo stesso modo ovunque, fibre comprese: nel diario, in Andamento, nei riquadri e nelle risposte della chat collegata. Prima lo stesso giorno aveva due valori diversi." },
      { categoria: "corretto", testo: "Se il server non risponde, riquadri, elenchi e dettagli lo dicono e offrono «Riprova», invece di restare su «Caricamento…» per sempre." },
      { categoria: "corretto", testo: "Gli obiettivi aperti dal diario non si possono più salvare vuoti per sbaglio prima che i valori siano arrivati." },
      { categoria: "corretto", testo: "Finestre e menu si usano anche da tastiera e con i lettori di schermo: il focus entra nella finestra, Esc la chiude e alla chiusura si torna al pulsante da cui si era partiti." },
      { categoria: "aggiunto", testo: "In Impostazioni › Profilo c'è la guida per collegare una chat di Claude, con l'indirizzo e il codice pronti da copiare. Prima la funzione non si vedeva finché non la si era già usata." },
      { categoria: "corretto", testo: "Su iPhone i campi non fanno più ingrandire la pagina a ogni tocco." },
      { categoria: "corretto", testo: "L'elenco degli allenamenti non si ferma più ai 30 più recenti: «Mostra allenamenti precedenti» carica quelli prima." },
      { categoria: "corretto", testo: "Il bilancio energetico confronta l'obiettivo con le calorie mangiate, come il diario. Prima sottraeva anche gli allenamenti, già compresi nell'obiettivo, e chi si allenava sembrava avere più margine di quello vero. Superare un obiettivo minimo non è più segnato in rosso." },
      { categoria: "modificato", testo: "Il calcolatore degli obiettivi è pensato per adulti: non scende sotto 1200 kcal per le donne e 1500 per gli uomini, con un indice di massa corporea sopra 30 calcola le proteine su un peso di riferimento, e ricorda che non sostituisce il parere di un medico." },
      { categoria: "modificato", testo: "Le notifiche con «Annulla» restano 10 secondi e si fermano finché ci tieni sopra il dito o il mouse. Gli errori restano finché non li chiudi." },
      { categoria: "corretto", testo: "Le scritte verdi e gialle, come «Pagata» o «Salvato», si leggono bene anche con il tema chiaro." },
      { categoria: "sicurezza", testo: "L'app gira su Next.js 16, una versione ancora supportata che riceve le correzioni di sicurezza. Next.js 15 è uscito dal supporto il 21 ottobre." },
      { categoria: "aggiunto", testo: "Quando esce una nuova versione, l'app aperta lo dice e si aggiorna con un tocco. Prima, dopo un rilascio, i salvataggi fallivano finché non la si chiudeva e riapriva." },
      { categoria: "corretto", testo: "Da telefono si arriva a Peso, Piatti, Catalogo esercizi e Miei esercizi: il menu in alto («Vai a») elenca le pagine che non stanno nella barra in basso. Prima da telefono non c'era modo di raggiungerle." },
      { categoria: "corretto", testo: "Con 100 o più allenamenti registrati, Andamento e i riquadri della dashboard Salute andavano in errore." },
      { categoria: "corretto", testo: "Negli allenamenti e nelle schede un carico scritto con la virgola, come 62,5, veniva salvato vuoto. Ora si accetta, e un valore che non è un numero viene segnato in rosso invece di cancellare quello salvato." },
      { categoria: "corretto", testo: "Pressa a 45°, hack squat e gli altri esercizi alla pressa chiedono ripetizioni e carico, non minuti e chilometri. Le loro calorie stimate sono più basse, e più realistiche." },
      { categoria: "sicurezza", testo: "Una chat collegata non può più sostituire una pesata scritta da te: può correggere e togliere soltanto le sue, come promette la pagina del consenso." },
      { categoria: "corretto", testo: "Dopo il login si torna alla pagina che si voleva aprire. Prima si finiva sempre sulla dashboard, e il collegamento di una chat si interrompeva a metà." },
      { categoria: "corretto", testo: "Il «+» della barra in basso aggiunge al giorno che stai guardando nel diario, non sempre a oggi." },
      { categoria: "corretto", testo: "«Rimuovi» sul PDF di una bolletta lo cancella solo quando salvi: con Annulla il documento resta, e prima di salvare si può ripristinare." },
      { categoria: "corretto", testo: "Si caricano PDF fino a 10 MB: prima il limite era 1 MB, e oltre compariva un errore tecnico. Un file che non è un PDF viene rifiutato con un messaggio chiaro." },
      { categoria: "corretto", testo: "La ricerca degli alimenti usa il nuovo motore di Open Food Facts, molto più affidabile del vecchio, e non mostra più lo stesso prodotto dieci volte." },
      { categoria: "corretto", testo: "Errori e pagine inesistenti hanno una pagina in italiano, con un modo per tornare indietro anche dall'app installata." },
      { categoria: "corretto", testo: "Il backup contiene tutti i tuoi dati: prima mancavano abbonamenti, allenamenti, schede, esercizi personali e pesate, senza che il file lo dicesse. In testa al file c'è quante righe ci sono di ciascuna cosa." },
      { categoria: "corretto", testo: "La sincronizzazione da produzione copia anche allenamenti, schede, esercizi personali e pesate, e quindi le calorie bruciate: si fermava alle tabelle che esistevano quando era stata scritta. Se su sviluppo manca una migration lo dice, invece di saltare i dati in silenzio." },
      { categoria: "corretto", testo: "Nel grafico delle calorie le bruciate stanno nella stessa colonna delle mangiate, sopra di loro: prima erano due barre affiancate e il netto della giornata non si leggeva." },
    ],
  },
  {
    versione: "2026.10.12",
    data: "2026-10-12",
    migrazioni: [
      "0011 — registro del peso",
      "0012 — collegamento delle chat",
      "0013 — permesso di scrittura per le chat",
    ],
    modifiche: [
      // --- Accessi
      { categoria: "aggiunto", testo: "Chi vuole provare l'app può chiedere un accesso da sé: la richiesta resta in attesa finché un amministratore non la approva, e fino ad allora l'account non vede nessun dato." },
      { categoria: "aggiunto", testo: "In Impostazioni › Utenti le richieste da approvare compaiono per prime, con Approva e Rifiuta." },
      { categoria: "sicurezza", testo: "Il modulo di registrazione è protetto dal filtro anti-bot di Cloudflare e dallo stesso freno del login: troppe richieste dallo stesso indirizzo di rete vengono rallentate." },

      // --- Chat collegate
      { categoria: "aggiunto", testo: "Puoi collegare una chat di Claude al tuo account e chiederle cosa hai mangiato o come sta andando il peso: vede quello e nient'altro dell'app." },
      { categoria: "aggiunto", testo: "In Impostazioni › Profilo vedi le chat collegate: se ognuna legge soltanto o puo' anche scrivere, quand'e' stata usata l'ultima volta, e la stacchi quando vuoi." },
      { categoria: "aggiunto", testo: "Una chat può anche segnare pasti e pesate, se glielo concedi: è un permesso a parte, e i collegamenti già fatti restano in sola lettura finché non li rifai." },
      { categoria: "sicurezza", testo: "Quello che una chat aggiunge al diario deve avere valori nutrizionali coerenti, o viene rifiutato: è lo stesso controllo usato per i dati delle banche dati esterne. Resta segnato come arrivato da una chat, e solo quello può essere tolto da lì." },

      // --- Peso
      { categoria: "aggiunto", testo: "Nuova sezione Peso: segni quanto pesi, con una nota se serve, e vedi l'andamento nel tempo invece del solo numero di oggi." },
      { categoria: "modificato", testo: "Le calorie bruciate di un allenamento usano il peso di quel periodo e non quello attuale: prima, dimagrendo, i numeri degli allenamenti passati cambiavano da soli." },
      { categoria: "modificato", testo: "Il calcolo degli obiettivi usa l'ultima pesata, e il peso che scrivi li' viene registrato come pesata di oggi: il peso sta in un posto solo." },

      // --- Sviluppo
      { categoria: "corretto", testo: "Solo per chi sviluppa: in locale l'app ora risponde ai clic e si aggiorna da sola a ogni modifica. Le regole di sicurezza bloccavano il server di sviluppo di Next; in produzione non cambia nulla." },

      // --- Alimentazione
      { categoria: "corretto", testo: "Gli obiettivi nutrizionali si potevano togliere: svuotare un campo e salvare lo cancellava a schermo, ma ricaricando l'obiettivo era tornato." },
      { categoria: "modificato", testo: "Nei grafici i colori delle serie non seguono piu' il colore scelto per l'app: con certi temi due linee finivano per essere dello stesso colore." },
      { categoria: "modificato", testo: "In Andamento il periodo (7, 30, 90 giorni) sta sulla stessa riga della scelta fra Alimentazione e Allenamento, a destra." },
      { categoria: "modificato", testo: "La media delle calorie dice ora su quanti giorni e' calcolata: conta solo quelli con qualcosa di segnato, perche' un giorno non compilato non e' un giorno a digiuno." },
      { categoria: "modificato", testo: "\"Copia giorno\" e \"Obiettivi\" si aprono in una finestra sopra il diario: non si perde piu' il giorno che stavi guardando." },
      { categoria: "aggiunto", testo: "Prima di copiare un giorno vedi l'elenco di cosa verrebbe copiato, pasto per pasto, e il pulsante dice quante voci sono." },
      { categoria: "modificato", testo: "In Aggiungi si parte dalla ricerca: sotto la casella vuota ci sono gli ultimi alimenti che hai segnato, che lasciano il posto ai risultati appena scrivi." },
      { categoria: "modificato", testo: "La scheda \"A mano\" e' diventata un \"+\" accanto alla ricerca: apre una finestra dove scegli se creare un alimento singolo o una ricetta fatta di ingredienti, e in entrambi i casi finisce subito nel diario." },
      { categoria: "corretto", testo: "I riquadri dei pasti nel diario avevano gli angoli sporgenti: l'intestazione grigia usciva dalla cornice arrotondata." },
      { categoria: "modificato", testo: "Le voci di menu si chiamano \"Diario\" e \"Dashboard\": dicono cosa si trova dietro, invece di nominare l'argomento." },
      { categoria: "corretto", testo: "L'app si installa davvero sul telefono: il file che il browser legge per installarla era protetto dal login, e quindi irraggiungibile." },
      { categoria: "corretto", testo: "Su iPhone l'icona sulla schermata Home e' quella dell'app, non una miniatura della pagina." },
      { categoria: "modificato", testo: "Nel registro delle versioni gli interventi sul database dei rilasci gia' pubblicati sono una riga di storia e non piu' un avviso: riguardavano chi pubblica, non chi usa l'app." },
      { categoria: "corretto", testo: "La pagina Versioni dice quando e' stato pubblicato quello che stai guardando: prima mostrava una data scritta a mano, rimasta indietro di tre settimane rispetto alle modifiche elencate sotto." },
    ],
  },
  {
    versione: "2026.09.15",
    data: "2026-09-15",
    migrazioni: [
      "0007 — freno ai tentativi di accesso",
      "0008 — esercizi e allenamenti",
      "0009 — schede",
      "0010 — riparazione tabelle schede",
      "Caricamento del catalogo esercizi (d1/seed-esercizi.sql)",
    ],
    modifiche: [
      // --- Qualità dei dati nutrizionali
      { categoria: "aggiunto", testo: "Gli alimenti con valori nutrizionali che non tornano mostrano un triangolo di avviso, con scritto cosa non torna: vale nella ricerca, nel diario e fra i piatti, anche per quelli registrati tempo fa." },
      { categoria: "modificato", testo: "Nel diario i carboidrati comprendono le fibre, come fanno le altre app: il riquadro separato delle fibre non c'è più." },

      // --- Area Salute
      { categoria: "aggiunto", testo: "Nuova area Salute, con le sezioni Cibo ed Esercizio." },
      { categoria: "aggiunto", testo: "Gli esercizi si cercano in italiano: scrivi \"panca piana\" o \"alzate laterali\" e trovi le voci giuste, anche se il catalogo è in inglese." },
      { categoria: "aggiunto", testo: "Puoi dare il tuo nome a un esercizio del catalogo: resta trovabile anche col nome originale." },
      { categoria: "aggiunto", testo: "Un allenamento si può registrare in qualsiasi giorno, e la data si corregge anche dopo." },
      { categoria: "aggiunto", testo: "Catalogo di 1500 esercizi, cercabili per nome, attrezzo o muscolo." },
      { categoria: "aggiunto", testo: "Figura del corpo con i muscoli lavorati illuminati, più dimostrazione animata e istruzioni passo passo." },
      { categoria: "aggiunto", testo: "Registrazione degli allenamenti: serie, ripetizioni, carichi e calorie stimate." },
      { categoria: "aggiunto", testo: "Schede di allenamento ricorrenti, da avviare o da richiamare dentro una sessione già aperta." },
      { categoria: "aggiunto", testo: "Esercizi personali, con la mappa muscolare che si accende mentre li componi." },
      { categoria: "aggiunto", testo: "Riquadro del bilancio energetico: mangiate meno bruciate, confrontate con l'obiettivo." },
      { categoria: "aggiunto", testo: "Andamento diviso in Cibo e Allenamento, sotto lo stesso periodo." },
      { categoria: "aggiunto", testo: "Obiettivo di giorni di allenamento a settimana, nelle preferenze." },
      { categoria: "modificato", testo: "Nel grafico delle calorie le bruciate scendono dalla cima delle mangiate: si legge quanto è entrato e quanto ne è stato tolto." },
      { categoria: "rimosso", testo: "Tolto dalla sezione Allenamento il grafico che ripeteva lo stesso confronto già presente in Cibo." },

      // --- Uso quotidiano
      { categoria: "modificato", testo: "Bollette e abbonamenti si usano col pollice: schede al posto della tabella, pulsanti più grandi, filtri raccolti dietro un pulsante." },
      { categoria: "aggiunto", testo: "Dopo una cancellazione compare \"Annulla\" per qualche secondo, al posto della finestra di conferma." },
      { categoria: "modificato", testo: "Ogni riquadro della dashboard chiede i dati una volta sola." },
      { categoria: "modificato", testo: "La sincronizzazione da produzione porta solo i dati del tuo account, senza toccare gli altri profili di prova." },

      // --- Sicurezza
      { categoria: "sicurezza", testo: "Chiusa una falla nel salvataggio di bollette e diario che permetteva di leggere dati di altri account." },
      { categoria: "sicurezza", testo: "Il login non lascia più capire se un'email è registrata, e si blocca per qualche minuto dopo 8 tentativi falliti." },
      { categoria: "sicurezza", testo: "Ogni pagina dichiara al browser regole di sicurezza: non è incorniciabile da altri siti e i moduli non possono inviare dati altrove." },
      { categoria: "sicurezza", testo: "L'export di backup non resta in nessuna cache e le sessioni scadute vengono ripulite." },

      // --- Correzioni
      { categoria: "corretto", testo: "Le schede non comparivano: mancavano le loro tabelle sul database." },
      { categoria: "corretto", testo: "Quando la lettura dei dati fallisce l'app lo dice, invece di restare in caricamento all'infinito." },
      { categoria: "corretto", testo: "Aprire un allenamento o una scheda non dà più, ogni tanto, la pagina di errore del server: l'elenco degli esercizi non si scarica più per intero a ogni apertura." },
    ],
  },
  {
    versione: "2026.09.11",
    data: "2026-09-11",
    modifiche: [
      { categoria: "aggiunto", testo: "Sezione Abbonamenti: spese ricorrenti con le rate generate da sé, sospensione e ripresa, e quanto pesano al mese." },
      { categoria: "aggiunto", testo: "Archivio dei piatti personali con porzioni, e alimenti recenti da riaggiungere in un tocco." },
      { categoria: "aggiunto", testo: "Pagina Andamento dell'alimentazione, con le medie del periodo." },
      { categoria: "aggiunto", testo: "Profilo: nome, colore dell'app, tema e password in un unico posto, con reset assistito per chi amministra." },
      { categoria: "modificato", testo: "Dashboard: il riquadro principale è sempre in testa, gli altri si scelgono da un pannello con le anteprime e si riordinano trascinandoli, anche col dito." },
      { categoria: "modificato", testo: "Su telefono la navigazione è passata in basso, con l'azione più usata al centro." },
      { categoria: "modificato", testo: "Molte meno chiamate al server durante gli inserimenti." },
      { categoria: "modificato", testo: "La ricerca degli alimenti è ordinata per pertinenza." },
      { categoria: "corretto", testo: "La sessione scaduta riporta al login invece di mostrare un errore." },
    ],
  },
  {
    versione: "2026.08.26",
    data: "2026-08-26",
    modifiche: [
      { categoria: "aggiunto", testo: "L'app gira su Cloudflare con database D1: nessun servizio esterno, pubblicazione automatica a ogni rilascio." },
      { categoria: "aggiunto", testo: "Ruoli utente e gestione degli account dalle impostazioni." },
      { categoria: "aggiunto", testo: "Tema scuro." },
      { categoria: "aggiunto", testo: "Bollette: divisione della spesa con un'altra famiglia, periodi di competenza, allegati e ricevute in PDF, statistiche per tipo e andamento mensile." },
      { categoria: "aggiunto", testo: "Alimentazione: diario dei pasti, ricerca su Open Food Facts e USDA, obiettivi nutrizionali, ricette con ingredienti." },
      { categoria: "aggiunto", testo: "Dashboard personalizzabile con widget riordinabili." },
    ],
  },
];

/** Il rilascio attualmente in produzione. */
export function ultimoRilascio(): Rilascio | undefined {
  return RILASCI[0];
}

/**
 * Come si chiama la versione in esecuzione. In produzione è l'ultimo rilascio;
 * su sviluppo non esiste un numero, perché sviluppo non è un rilascio ma
 * "quello che c'è adesso su develop".
 */
export function etichettaVersione(ambiente: Ambiente): string {
  if (ambiente === "prod") return ultimoRilascio()?.versione ?? "—";
  return NON_RILASCIATO ? "sviluppo" : (ultimoRilascio()?.versione ?? "—");
}

/** Raggruppa le modifiche per categoria, nell'ordine di CATEGORIE. */
export function perCategoria(
  modifiche: Modifica[]
): { categoria: Categoria; label: string; testi: string[] }[] {
  return CATEGORIE.map(({ valore, label }) => ({
    categoria: valore,
    label,
    testi: modifiche.filter((m) => m.categoria === valore).map((m) => m.testo),
  })).filter((g) => g.testi.length > 0);
}
