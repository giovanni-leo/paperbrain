import { useEffect, useMemo, useState } from "react";
import type { Document, Note, Tag } from "../lib/types";

function emptyDraft(tagId: string): { title: string; body: string; tagIds: string[]; documentIds: string[] } {
  return { title: "", body: "", tagIds: tagId ? [tagId] : [], documentIds: [] };
}

export function NotesPanel({
  notes,
  tags,
  documents,
  defaultTagId,
  onCreate,
  onUpdate,
  onDelete,
  onOpenDocument,
}: {
  notes: Note[];
  tags: Tag[];
  documents: Document[];
  defaultTagId: string;
  onCreate: (payload: {
    title: string;
    body: string;
    tag_ids: string[];
    document_ids: string[];
  }) => Promise<void>;
  onUpdate: (
    id: string,
    payload: Partial<{ title: string; body: string; tag_ids: string[]; document_ids: string[] }>,
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenDocument: (doc: Document) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState(emptyDraft(defaultTagId));
  const [docSearch, setDocSearch] = useState("");
  const [tagSearch, setTagSearch] = useState("");

  useEffect(() => {
    setDocSearch("");
    setTagSearch("");
    if (selectedId === "new") {
      setDraft(emptyDraft(defaultTagId));
    } else if (selectedId) {
      const note = notes.find((n) => n.id === selectedId);
      if (note) {
        setDraft({
          title: note.title,
          body: note.body,
          tagIds: note.tags.map((t) => t.id),
          documentIds: note.documents.map((d) => d.id),
        });
      }
    }
  }, [selectedId, notes, defaultTagId]);

  function toggleTag(id: string) {
    setDraft((prev) => ({
      ...prev,
      tagIds: prev.tagIds.includes(id) ? prev.tagIds.filter((t) => t !== id) : [...prev.tagIds, id],
    }));
  }

  function toggleDocument(id: string) {
    setDraft((prev) => ({
      ...prev,
      documentIds: prev.documentIds.includes(id)
        ? prev.documentIds.filter((d) => d !== id)
        : [...prev.documentIds, id],
    }));
  }

  const documentsById = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);
  const tagsById = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const linkedDocuments = draft.documentIds
    .map((id) => documentsById.get(id))
    .filter((d): d is Document => !!d);

  const docSearchTrimmed = docSearch.trim().toLowerCase();
  const docMatches = docSearchTrimmed
    ? documents
        .filter((d) => !draft.documentIds.includes(d.id))
        .filter((d) => d.title.toLowerCase().includes(docSearchTrimmed))
        .slice(0, 20)
    : [];

  const linkedTags = draft.tagIds.map((id) => tagsById.get(id)).filter((t): t is Tag => !!t);
  const tagSearchTrimmed = tagSearch.trim().toLowerCase();
  const tagMatches = tagSearchTrimmed
    ? tags.filter((t) => !draft.tagIds.includes(t.id) && t.name.toLowerCase().includes(tagSearchTrimmed)).slice(0, 20)
    : [];

  async function handleSave() {
    const payload = {
      title: draft.title || "Senza titolo",
      body: draft.body,
      tag_ids: draft.tagIds,
      document_ids: draft.documentIds,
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
            {(note.tags.length > 0 || note.documents.length > 0) && (
              <div className="tag-row">
                {note.tags.map((t) => (
                  <span key={t.id} className="tag-chip small">
                    {t.name}
                  </span>
                ))}
                {note.documents.map((d) => (
                  <span
                    key={d.id}
                    className="doc-chip small"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDocument(d);
                    }}
                  >
                    📎 {d.title}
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
          <label>Documenti collegati</label>
          <div className="tag-cloud">
            {linkedDocuments.map((doc) => (
              <button
                type="button"
                key={doc.id}
                className="tag-chip active"
                onClick={() => toggleDocument(doc.id)}
                title="Clicca per scollegare"
              >
                📎 {doc.title} ✕
              </button>
            ))}
            {linkedDocuments.length === 0 && <span className="muted small">Nessun documento collegato.</span>}
          </div>
          <input
            type="text"
            placeholder="Cerca un documento da collegare…"
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
          />
          {docMatches.length > 0 && (
            <div className="tag-cloud">
              {docMatches.map((doc) => (
                <button
                  type="button"
                  key={doc.id}
                  className="tag-chip"
                  onClick={() => {
                    toggleDocument(doc.id);
                    setDocSearch("");
                  }}
                >
                  + 📎 {doc.title}
                </button>
              ))}
            </div>
          )}
          {docSearchTrimmed && docMatches.length === 0 && (
            <span className="muted small">Nessun documento trovato.</span>
          )}
          <label>Tag</label>
          <div className="tag-cloud">
            {linkedTags.map((tag) => (
              <button type="button" key={tag.id} className="tag-chip active" onClick={() => toggleTag(tag.id)}>
                {tag.name} ✕
              </button>
            ))}
            {linkedTags.length === 0 && <span className="muted small">Nessun tag.</span>}
          </div>
          <input
            type="text"
            placeholder="Cerca un tag da aggiungere…"
            value={tagSearch}
            onChange={(e) => setTagSearch(e.target.value)}
          />
          {tagMatches.length > 0 && (
            <div className="tag-cloud">
              {tagMatches.map((tag) => (
                <button
                  type="button"
                  key={tag.id}
                  className="tag-chip"
                  onClick={() => {
                    toggleTag(tag.id);
                    setTagSearch("");
                  }}
                >
                  + {tag.name}
                </button>
              ))}
            </div>
          )}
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
