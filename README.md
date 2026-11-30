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
- **frontend/** — React + Vite + TypeScript, servito da nginx (che fa anche da
  reverse proxy verso `/api`).
- **docker-compose.yml** — orchestrazione completa: Postgres, backend, frontend.

## Avvio (self-hosted con Docker)

```bash
cp .env.example .env
```

Modifica `.env` impostando almeno `APP_PASSWORD` (e idealmente
`POSTGRES_PASSWORD`), poi:

```bash
docker compose up -d --build
```

L'app sarà disponibile su `http://localhost:8080` (o la porta indicata da
`HTTP_PORT`). Accedi con `APP_USERNAME`/`APP_PASSWORD` definiti in `.env`.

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

L'autenticazione è volutamente semplice (un solo utente, HTTP Basic) perché
pensata per un uso personale dietro una rete fidata o un reverse proxy con
TLS. Se esponi l'app su internet, mettila dietro HTTPS (es. Caddy, Traefik o
nginx con certificato) e valuta un livello di autenticazione più robusto
prima di aggiungere utenti multipli.
