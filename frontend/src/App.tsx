import { useCallback, useEffect, useState } from "react";
import { ApiError, askApi, documentsApi, tagsApi } from "./lib/api";
import type { AskResponse, Credentials, Document, Tag } from "./lib/types";
import { Login } from "./components/Login";
import { Sidebar } from "./components/Sidebar";
import { UploadDropzone } from "./components/UploadDropzone";
import { DocumentCard } from "./components/DocumentCard";
import { DocumentPreviewPane } from "./components/DocumentPreviewPane";
import { ImportEnex } from "./components/ImportEnex";
import { AnswerPanel } from "./components/AnswerPanel";

const STORAGE_KEY = "paperbrain-credentials";

function App() {
  const [creds, setCreds] = useState<Credentials | null>(() => {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  });
  const [authError, setAuthError] = useState<string | null>(null);

  const [documents, setDocuments] = useState<Document[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);

  const [tagId, setTagId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [indexPending, setIndexPending] = useState(0);

  const [askEnabled, setAskEnabled] = useState(false);
  const [askQuestion, setAskQuestion] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<AskResponse | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshAll = useCallback(
    async (c: Credentials) => {
      try {
        const [docs, tgs] = await Promise.all([
          documentsApi.list(c, { q: search || undefined, tagId: tagId ?? undefined }),
          tagsApi.list(c),
        ]);
        setDocuments(docs);
        setTags(tgs);
        setLoadError(null);
      } catch (err) {
        if (err instanceof ApiError) setLoadError(err.message);
      }
    },
    [search, tagId],
  );

  useEffect(() => {
    if (creds) refreshAll(creds);
  }, [creds, refreshAll]);

  useEffect(() => {
    if (!creds) return;
    askApi
      .config(creds)
      .then((c) => setAskEnabled(c.enabled))
      .catch(() => {});
  }, [creds]);

  useEffect(() => {
    if (!creds) return;
    const poll = () =>
      documentsApi
        .indexingStatus(creds)
        .then((s) => setIndexPending(s.pending))
        .catch(() => {});
    poll();
    const timer = setInterval(poll, 15000);
    return () => clearInterval(timer);
  }, [creds]);

  useEffect(() => {
    const answerDocs = askResult?.documents ?? [];
    if (selectedDocId && ![...documents, ...answerDocs].some((d) => d.id === selectedDocId)) {
      setSelectedDocId(null);
    }
  }, [documents, askResult, selectedDocId]);

  async function handleLogin(c: Credentials) {
    try {
      await documentsApi.list(c);
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(c));
      setAuthError(null);
      setCreds(c);
    } catch {
      setAuthError("Credenziali non valide");
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(STORAGE_KEY);
    setCreds(null);
  }

  async function handleAsk() {
    const question = search.trim();
    if (!creds || !askEnabled || !question || asking) return;
    setAskQuestion(question);
    setAskResult(null);
    setAskError(null);
    setAsking(true);
    try {
      setAskResult(await askApi.ask(creds, question, tagId));
    } catch (err) {
      setAskError(err instanceof ApiError ? err.message : "Impossibile ottenere una risposta");
    } finally {
      setAsking(false);
    }
  }

  function closeAnswer() {
    setAskQuestion(null);
    setAskResult(null);
    setAskError(null);
  }

  async function handleUploadFiles(files: FileList) {
    if (!creds) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await documentsApi.upload(creds, file, {
          tagIds: tagId ? [tagId] : undefined,
        });
      }
      await refreshAll(creds);
    } finally {
      setUploading(false);
    }
  }

  if (!creds) {
    return <Login onLogin={handleLogin} error={authError} />;
  }

  const selectedDoc =
    documents.find((d) => d.id === selectedDocId) ??
    askResult?.documents.find((d) => d.id === selectedDocId) ??
    null;

  return (
    <div className="app-shell">
      <Sidebar
        tags={tags}
        activeTagId={tagId}
        onImportClick={() => setShowImport(true)}
        onLogout={handleLogout}
        onSelectTag={(id) => {
          setTagId(id);
          setSelectedDocId(null);
        }}
        onCreateTag={async (payload) => {
          try {
            await tagsApi.create(creds, payload);
            await refreshAll(creds);
          } catch (err) {
            alert(err instanceof ApiError ? err.message : "Impossibile creare il tag");
          }
        }}
        onUpdateTag={async (id, payload) => {
          await tagsApi.update(creds, id, payload);
          await refreshAll(creds);
        }}
        onDeleteTag={async (id) => {
          try {
            await tagsApi.remove(creds, id);
            if (tagId === id) setTagId(null);
            await refreshAll(creds);
          } catch (err) {
            alert(err instanceof ApiError ? err.message : "Impossibile eliminare il tag");
          }
        }}
      />

      <div className="doc-list-pane">
        <header className="top-bar">
          <h1>Paperbrain</h1>
          <input
            className="search-box"
            placeholder={askEnabled ? "Cerca, o fai una domanda e premi Invio…" : "Cerca nel titolo e nel testo…"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAsk();
            }}
          />
          {askEnabled && search.trim() && !asking && (
            <span className="muted small search-hint">Invio: chiedi all'assistente</span>
          )}
        </header>

        {askQuestion && (
          <AnswerPanel
            question={askQuestion}
            result={askResult}
            loading={asking}
            error={askError}
            onOpenDocument={(doc) => setSelectedDocId(doc.id)}
            onClose={closeAnswer}
          />
        )}

        {loadError && <p className="error">{loadError}</p>}

        <UploadDropzone onFiles={handleUploadFiles} />
        {uploading && <p className="muted small">Caricamento in corso…</p>}
        {indexPending > 0 && (
          <p className="muted small">
            Lettura del testo in corso: {indexPending} {indexPending === 1 ? "documento" : "documenti"} in coda.
          </p>
        )}

        <div className="doc-grid">
          {documents.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              creds={creds}
              active={doc.id === selectedDocId}
              onOpen={() => setSelectedDocId(doc.id)}
            />
          ))}
          {documents.length === 0 && !askQuestion && <p className="muted">Nessun documento trovato.</p>}
        </div>
      </div>

      <DocumentPreviewPane
        doc={selectedDoc}
        tags={tags}
        creds={creds}
        fileUrl={selectedDoc ? documentsApi.fileUrl(selectedDoc.id) : null}
        onSave={async (payload) => {
          if (!selectedDoc) return;
          await documentsApi.update(creds, selectedDoc.id, payload);
          await refreshAll(creds);
        }}
        onDelete={async () => {
          if (!selectedDoc) return;
          await documentsApi.remove(creds, selectedDoc.id);
          setSelectedDocId(null);
          await refreshAll(creds);
        }}
      />

      {showImport && (
        <div className="modal-backdrop" onClick={() => setShowImport(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-form">
              <ImportEnex
                creds={creds}
                onImported={() => refreshAll(creds)}
              />
              <div className="modal-actions">
                <button className="secondary" onClick={() => setShowImport(false)}>
                  Chiudi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
