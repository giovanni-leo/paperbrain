# Paperbrain

Archivio documenti self-hosted con note libere, tag e notebook — pensato per unire
la flessibilità di Evernote con la solidità di Paperless-ngx.

## Stato attuale (MVP)

- Upload di file di qualsiasi formato (PDF, immagini, Office, testo, …)
- Organizzazione in notebook e tag, sia per i documenti sia per le note
- Note libere collegabili opzionalmente a un documento
- Ricerca per titolo/nome file (documenti) e per titolo/corpo (note)
- Anteprima in-app per immagini e PDF, download dell'originale
- Autenticazione HTTP Basic con un singolo utente amministratore

## Roadmap

- **Fase 2 — OCR e indicizzazione**: estrazione testo da scansioni/immagini
  (Tesseract) e ricerca full-text sul contenuto dei documenti (il campo
  `content_text` è già presente nel modello dati, pronto per essere popolato).
- **Fase 3 — Estrazione AI**: riassunti, tagging automatico e risposta a
  domande sui documenti tramite l'API Claude; estrazione di campi strutturati
  (es. data, importo, mittente di una fattura).
- Autenticazione multi-utente, versionamento dei documenti, OCR asincrono in coda.

## Architettura

- **backend/** — FastAPI + SQLAlchemy, Postgres in produzione, file originali
  su un volume Docker.
- **frontend/** — React + Vite + TypeScript, servito da Caddy, che fa anche da
  reverse proxy verso `/api` e ottiene da solo un certificato HTTPS vero
  (Let's Encrypt) tramite l'API di DuckDNS — utile quando le porte 80/443
  del router sono già occupate da un altro servizio sulla stessa rete.
- **docker-compose.yml** — orchestrazione completa: Postgres, backend, frontend.

## Avvio (self-hosted con Docker, raggiungibile da internet via HTTPS)

Serve un hostname gratuito da [DuckDNS](https://www.duckdns.org): accedi con
Google/GitHub, crea un sottodominio (es. `paperbrain-leo` →
`paperbrain-leo.duckdns.org`) e copia il token mostrato in cima alla pagina.

```bash
cp .env.example .env
```

Modifica `.env`:
- `APP_PASSWORD` (e idealmente `POSTGRES_PASSWORD`)
- `DOMAIN`: il sottodominio DuckDNS appena creato
- `DUCKDNS_TOKEN`: il token copiato dalla pagina DuckDNS
- `HTTPS_PORT`: la porta pubblica che userai (default `8443`, utile quando
  le porte 80/443 del router sono già assegnate ad altri servizi)

Poi:

```bash
docker compose up -d --build
```

**Sul router**, inoltra la porta pubblica scelta (es. **8443**) verso la
porta 443 di questo server. Non serve toccare le porte 80/443 esistenti:
Caddy ottiene il certificato tramite una verifica DNS (via API DuckDNS),
che non richiede alcuna porta aperta per la verifica stessa.

L'app sarà raggiungibile su `https://<DOMAIN>:<HTTPS_PORT>` (es.
`https://paperbrain-leo.duckdns.org:8443`). Accedi con
`APP_USERNAME`/`APP_PASSWORD` definiti in `.env`. Il certificato viene
rinnovato automaticamente da Caddy; i dati del certificato sono persistiti
nel volume `caddy_data`, quindi un rebuild dell'immagine non richiede di
richiederlo da capo (evita di avvicinarsi ai rate limit di Let's Encrypt).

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

## Note di sicurezza

L'autenticazione è volutamente semplice (un solo utente, HTTP Basic),
pensata per un uso personale. Davanti a Caddy, con HTTPS attivo, le
credenziali viaggiano cifrate — a differenza di un'esposizione diretta su
HTTP semplice. Resta comunque un singolo livello di protezione esposto su
internet: usa una password lunga e unica in `APP_PASSWORD`. Se in futuro
servissero più utenti o un login più robusto (es. un secondo fattore), è un
miglioramento da aggiungere prima di condividere l'accesso con altre
persone.
