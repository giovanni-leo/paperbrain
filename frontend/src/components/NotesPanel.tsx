import { useEffect, useState } from "react";
import type { Document, Note, Notebook, Tag } from "../lib/types";

function emptyDraft(notebookId: string, tagId: string): { title: string; body: string; notebookId: string; tagIds: string[]; documentId: string } {
  return { title: "", body: "", notebookId, tagIds: tagId ? [tagId] : [], documentId: "" };
}

export function NotesPanel({
  notes,
  notebooks,
  tags,
  documents,
  defaultNotebookId,
  defaultTagId,
  onCreate,
  onUpdate,
  onDelete,
}: {
  notes: Note[];
  notebooks: Notebook[];
  tags: Tag[];
  documents: Document[];
  defaultNotebookId: string;
  defaultTagId: string;
  onCreate: (payload: {
    title: string;
    body: string;
    notebook_id: string | null;
    document_id: string | null;
    tag_ids: string[];
  }) => Promise<void>;
  onUpdate: (
    id: string,
    payload: Partial<{ title: string; body: string; notebook_id: string | null; document_id: string | null; tag_ids: string[] }>,
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState(emptyDraft(defaultNotebookId, defaultTagId));

  useEffect(() => {
    if (selectedId === "new") {
      setDraft(emptyDraft(defaultNotebookId, defaultTagId));
    } else if (selectedId) {
      const note = notes.find((n) => n.id === selectedId);
      if (note) {
        setDraft({
          title: note.title,
          body: note.body,
          notebookId: note.notebook_id ?? "",
          tagIds: note.tags.map((t) => t.id),
          documentId: note.document_id ?? "",
        });
      }
    }
  }, [selectedId, notes, defaultNotebookId, defaultTagId]);

  function toggleTag(id: string) {
    setDraft((prev) => ({
      ...prev,
      tagIds: prev.tagIds.includes(id) ? prev.tagIds.filter((t) => t !== id) : [...prev.tagIds, id],
    }));
  }

  async function handleSave() {
    const payload = {
      title: draft.title || "Senza titolo",
      body: draft.body,
      notebook_id: draft.notebookId || null,
      document_id: draft.documentId || null,
      tag_ids: draft.tagIds,
    };
    if (selectedId === "new") {
      await onCreate(payload);
    } else if (selectedId) {
      await onUpdate(selectedId, payload);
    }
    setSelectedId(null);
  }

  return (
    <div className="notes-panel">
      <div className="notes-list">
        <button className="button" onClick={() => setSelectedId("new")}>
          + Nuova nota
        </button>
        {notes.map((note) => (
          <button
            key={note.id}
            className={"note-row" + (selectedId === note.id ? " active" : "")}
            onClick={() => setSelectedId(note.id)}
          >
            <strong>{note.title}</strong>
            <span className="muted small">{note.body.slice(0, 80)}</span>
            {note.tags.length > 0 && (
              <div className="tag-row">
                {note.tags.map((t) => (
                  <span key={t.id} className="tag-chip small">
                    {t.name}
                  </span>
                ))}
              </div>
            )}
          </button>
        ))}
        {notes.length === 0 && <p className="muted">Nessuna nota ancora.</p>}
      </div>

      {selectedId && (
        <div className="note-editor">
          <input
            className="note-title-input"
            placeholder="Titolo"
            value={draft.title}
            onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
          />
          <textarea
            placeholder="Scrivi qui la tua nota…"
            value={draft.body}
            onChange={(e) => setDraft((p) => ({ ...p, body: e.target.value }))}
            rows={14}
          />
          <label>
            Notebook
            <select
              value={draft.notebookId}
              onChange={(e) => setDraft((p) => ({ ...p, notebookId: e.target.value }))}
            >
              <option value="">— nessuno —</option>
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Documento collegato
            <select
              value={draft.documentId}
              onChange={(e) => setDraft((p) => ({ ...p, documentId: e.target.value }))}
            >
              <option value="">— nessuno —</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </label>
          <label>Tag</label>
          <div className="tag-cloud">
            {tags.map((tag) => (
              <button
                type="button"
                key={tag.id}
                className={"tag-chip" + (draft.tagIds.includes(tag.id) ? " active" : "")}
                onClick={() => toggleTag(tag.id)}
              >
                {tag.name}
              </button>
            ))}
          </div>
          <div className="modal-actions">
            <button onClick={() => setSelectedId(null)} type="button" className="secondary">
              Annulla
            </button>
            {selectedId !== "new" && (
              <button
                className="danger"
                type="button"
                onClick={async () => {
                  await onDelete(selectedId);
                  setSelectedId(null);
                }}
              >
                Elimina
              </button>
            )}
            <button onClick={handleSave} type="button">
              Salva
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
