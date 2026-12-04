import { useCallback, useEffect, useState } from "react";
import { ApiError, documentsApi, notebooksApi, notesApi, tagsApi } from "./lib/api";
import type { Credentials, Document, Note, Notebook, Tag } from "./lib/types";
import { Login } from "./components/Login";
import { Sidebar } from "./components/Sidebar";
import { UploadDropzone } from "./components/UploadDropzone";
import { DocumentCard } from "./components/DocumentCard";
import { DocumentModal } from "./components/DocumentModal";
import { NotesPanel } from "./components/NotesPanel";
import { ImportEnex } from "./components/ImportEnex";

const STORAGE_KEY = "paperbrain-credentials";

type View = "documents" | "notes" | "import";

function App() {
  const [creds, setCreds] = useState<Credentials | null>(() => {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  });
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<View>("documents");
  const [documents, setDocuments] = useState<Document[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);

  const [notebookId, setNotebookId] = useState<string | null>(null);
  const [tagId, setTagId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [openDoc, setOpenDoc] = useState<Document | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshAll = useCallback(
    async (c: Credentials) => {
      try {
        const [docs, nts, nbs, tgs] = await Promise.all([
          documentsApi.list(c, { q: search || undefined, tagId: tagId ?? undefined, notebookId: notebookId ?? undefined }),
          notesApi.list(c, { q: search || undefined, tagId: tagId ?? undefined, notebookId: notebookId ?? undefined }),
          notebooksApi.list(c),
          tagsApi.list(c),
        ]);
        setDocuments(docs);
        setNotes(nts);
        setNotebooks(nbs);
        setTags(tgs);
        setLoadError(null);
      } catch (err) {
        if (err instanceof ApiError) setLoadError(err.message);
      }
    },
    [search, tagId, notebookId],
  );

  useEffect(() => {
    if (creds) refreshAll(creds);
  }, [creds, refreshAll]);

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

  async function handleUploadFiles(files: FileList) {
    if (!creds) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await documentsApi.upload(creds, file, {
          notebookId: notebookId ?? undefined,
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

  return (
    <div className="app-shell">
      <Sidebar
        notebooks={notebooks}
        tags={tags}
        activeNotebookId={notebookId}
        activeTagId={tagId}
        onSelectNotebook={setNotebookId}
        onSelectTag={setTagId}
        onCreateNotebook={async (name) => {
          try {
            await notebooksApi.create(creds, name);
            await refreshAll(creds);
          } catch (err) {
            alert(err instanceof ApiError ? err.message : "Impossibile creare il notebook");
          }
        }}
        onCreateTag={async (name) => {
          try {
            await tagsApi.create(creds, name);
            await refreshAll(creds);
          } catch (err) {
            alert(err instanceof ApiError ? err.message : "Impossibile creare il tag");
          }
        }}
      />

      <main className="main-pane">
        <header className="top-bar">
          <h1>Paperbrain</h1>
          <div className="view-switch">
            <button className={view === "documents" ? "active" : ""} onClick={() => setView("documents")}>
              Documenti
            </button>
            <button className={view === "notes" ? "active" : ""} onClick={() => setView("notes")}>
              Note
            </button>
            <button className={view === "import" ? "active" : ""} onClick={() => setView("import")}>
              Import ENEX
            </button>
          </div>
          <input
            className="search-box"
            placeholder="Cerca…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="secondary" onClick={handleLogout}>
            Esci
          </button>
        </header>

        {loadError && <p className="error">{loadError}</p>}

        {view === "documents" && (
          <>
            <UploadDropzone onFiles={handleUploadFiles} />
            {uploading && <p className="muted">Caricamento in corso…</p>}
            <div className="doc-grid">
              {documents.map((doc) => (
                <DocumentCard key={doc.id} doc={doc} onOpen={() => setOpenDoc(doc)} />
              ))}
              {documents.length === 0 && <p className="muted">Nessun documento trovato.</p>}
            </div>
          </>
        )}

        {view === "notes" && (
          <NotesPanel
            notes={notes}
            notebooks={notebooks}
            tags={tags}
            documents={documents}
            defaultNotebookId={notebookId ?? ""}
            defaultTagId={tagId ?? ""}
            onCreate={async (payload) => {
              await notesApi.create(creds, payload);
              await refreshAll(creds);
            }}
            onUpdate={async (id, payload) => {
              await notesApi.update(creds, id, payload);
              await refreshAll(creds);
            }}
            onDelete={async (id) => {
              await notesApi.remove(creds, id);
              await refreshAll(creds);
            }}
            onOpenDocument={(doc) => setOpenDoc(doc)}
          />
        )}

        {view === "import" && (
          <ImportEnex creds={creds} onImported={() => refreshAll(creds)} />
        )}
      </main>

      {openDoc && (
        <DocumentModal
          doc={openDoc}
          notebooks={notebooks}
          tags={tags}
          creds={creds}
          fileUrl={documentsApi.fileUrl(openDoc.id)}
          onClose={() => setOpenDoc(null)}
          onSave={async (payload) => {
            await documentsApi.update(creds, openDoc.id, payload);
            await refreshAll(creds);
          }}
          onDelete={async () => {
            await documentsApi.remove(creds, openDoc.id);
            setOpenDoc(null);
            await refreshAll(creds);
          }}
        />
      )}
    </div>
  );
}

export default App;
