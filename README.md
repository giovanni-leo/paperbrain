# Paperbrain

Archivio documenti self-hosted con tag gerarchici — pensato per unire la
flessibilità dei tag di Evernote con la solidità di Paperless-ngx.

## Stato attuale (MVP)

- Upload di file di qualsiasi formato (PDF, immagini, Office, testo, …)
- Un solo archivio: tutta la classificazione passa dai tag, organizzabili in
  un albero gerarchico (tag genitori/figli) come in Evernote
- Interfaccia a tre colonne: albero dei tag a sinistra, elenco a thumbnail
  dei documenti del tag selezionato al centro, anteprima completa del
  documento a destra (prima pagina per i PDF, con possibilità di scorrere
  le pagine successive)
- Ricerca full-text su titolo, nome file e contenuto dei documenti: il testo
  dei PDF digitali viene estratto con `pdftotext`, quello di scansioni e
  immagini con OCR (Tesseract, italiano/inglese/francese/tedesco, configurabile
  con `OCR_LANGUAGES`). L'estrazione gira in background a bassa priorità;
  l'indice Postgres ignora gli accenti e riconosce le varianti delle parole
- Domande in linguaggio naturale (Invio nella barra di ricerca), es. "il numero
  di telefono di Mario Rossi nei documenti del tag Casa": Claude individua i
  tag e le parole da cercare, legge il testo dei documenti pertinenti e
  risponde indicando i documenti usati. Il testo di quei documenti viene
  inviato all'API Anthropic solo quando fai una domanda
- Anteprima in-app per immagini e PDF, download dell'originale
- Autenticazione HTTP Basic con un singolo utente amministratore

## Roadmap

- **Estrazione AI**: riassunti, tagging automatico e risposta a
  domande sui documenti tramite l'API Claude; estrazione di campi strutturati
  (es. data, importo, mittente di una fattura).
- Autenticazione multi-utente, versionamento dei documenti.

## Architettura

- **backend/** — FastAPI + SQLAlchemy, Postgres in produzione, file originali
  su un volume Docker.
- **frontend/** — React + Vite + TypeScript, servito da Caddy, che fa anche da
  reverse proxy verso `/api`. Usa un certificato HTTPS autofirmato (vedi
  nota sotto) finché le porte 80/443 del router restano occupate da un
  altro servizio sulla stessa rete.
- **docker-compose.yml** — orchestrazione completa: Postgres, backend, frontend.

## Avvio (self-hosted con Docker, raggiungibile da internet via HTTPS)

```bash
cp .env.example .env
```

Modifica `.env`:
- `APP_PASSWORD` (e idealmente `POSTGRES_PASSWORD`)
- `DOMAIN`: l'hostname pubblico con cui raggiungerai l'app (es. un hostname
  DynDNS del tuo router, tipo `leo.internet-box.ch`)
- `HTTPS_PORT`: la porta pubblica che userai (default `5000`, dato che
  80/443 sono già assegnate a un altro servizio sulla stessa rete)
- `ANTHROPIC_API_KEY` (facoltativo): chiave API Anthropic per fare domande
  ai documenti dalla barra di ricerca (premendo Invio). Senza chiave la
  ricerca normale funziona comunque

Poi:

```bash
docker compose up -d --build
```

**Sul router**, inoltra la porta pubblica scelta (es. **5000**) verso la
porta 443 di questo server.

L'app sarà raggiungibile su `https://<DOMAIN>:<HTTPS_PORT>` (es.
`https://leo.internet-box.ch:5000`). Accedi con `APP_USERNAME`/`APP_PASSWORD`
definiti in `.env`.

**Certificato autofirmato**: non essendo possibile ottenere un certificato
pubblico per questo hostname al momento (nessun accesso API al suo DNS, e
le porte richieste dagli altri metodi di verifica sono occupate), Caddy usa
un certificato firmato dalla propria CA interna. Il browser mostrerà un
avviso di sicurezza la prima volta su ogni dispositivo: è normale, basta
procedere/accettare. Il traffico resta comunque cifrato.

Quando la porta 443 (o la 80) si libererà sul router, passare a un
certificato pubblico reale è un cambiamento di una riga: in
`frontend/Caddyfile` rimuovi la riga `tls internal` e ricostruisci
(`docker compose up -d --build`) — Caddy otterrà da solo un certificato
Let's Encrypt.

> Se accedi da un dispositivo collegato alla stessa rete di casa, verifica
> che il router supporti il "NAT loopback/hairpinning": alcuni router non
> permettono di richiamare dall'interno il proprio hostname/IP pubblico. Se
> non funzionasse dalla LAN, da fuori casa funzionerà comunque regolarmente.

## Sviluppo locale (senza Docker)

Backend (richiede Python 3.12+):

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
DATABASE_URL="sqlite:///./dev.db" UPLOAD_DIR=./uploads APP_PASSWORD=dev \
  uvicorn app.main:app --reload
```

Frontend (richiede Node 20+), in un altro terminale:

```bash
cd frontend
npm install
npm run dev
```

Il dev server di Vite inoltra automaticamente le richieste `/api` al backend
su `localhost:8000` (vedi `frontend/vite.config.ts`).

## Importazione da Evernote

Per esportare da Evernote: tasto destro sul notebook → **Esporta
notebook...** → formato **Evernote XML Format (.enex)**.

Paperbrain tiene solo documenti, quindi dal file `.enex` vengono importati
gli allegati di ogni nota (uno o più), ciascuno come documento separato; il
testo della nota non viene importato. I tag che ogni nota aveva già in
Evernote vengono mantenuti (note diverse possono avere tag diversi); è
possibile indicare anche un tag aggiuntivo da applicare, in più, a tutto
quanto importato.

Pulsante **Importa ENEX** nell'interfaccia: scegli il file `.enex` ed
eventualmente un tag aggiuntivo, poi avvia l'importazione. L'elaborazione
avviene in background (serve per export grandi, anche di migliaia di note)
e la pagina mostra l'avanzamento in tempo reale — sia del caricamento del
file sia dell'elaborazione — con il conteggio di documenti creati ed
eventuali errori per singola nota (l'importazione prosegue comunque sul
resto del file).

## Note di sicurezza

L'autenticazione è volutamente semplice (un solo utente, HTTP Basic),
pensata per un uso personale. Davanti a Caddy, con HTTPS attivo, le
credenziali viaggiano cifrate — a differenza di un'esposizione diretta su
HTTP semplice. Resta comunque un singolo livello di protezione esposto su
internet: usa una password lunga e unica in `APP_PASSWORD`. Se in futuro
servissero più utenti o un login più robusto (es. un secondo fattore), è un
miglioramento da aggiungere prima di condividere l'accesso con altre
persone.
