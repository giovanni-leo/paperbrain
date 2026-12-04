import { useEffect, useState } from "react";
import type { Credentials, Document, Tag } from "../lib/types";

const TEXT_STATUS_LABELS: Record<NonNullable<Document["text_status"]>, string> = {
  pending: "Testo in attesa di lettura…",
  processing: "Lettura del testo in corso…",
  done: "Testo indicizzato: cercabile nel contenuto.",
  failed: "Testo non leggibile: cercabile solo per titolo e nome file.",
};

export function DocumentPreviewPane({
  doc,
  tags,
  creds,
  fileUrl,
  onSave,
  onDelete,
}: {
  doc: Document | null;
  tags: Tag[];
  creds: Credentials;
  fileUrl: string | null;
  onSave: (payload: { title?: string; tag_ids?: string[] }) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [tagSearch, setTagSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) return;
    setTitle(doc.title);
    setTagIds(doc.tags.map((t) => t.id));
    setTagSearch("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);

  const isImage = doc?.mime_type.startsWith("image/") ?? false;
  const isPdf = doc?.mime_type === "application/pdf";

  useEffect(() => {
    if (!doc || !fileUrl || (!isImage && !isPdf)) {
      setPreviewSrc(null);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;
    fetch(fileUrl, { headers: { Authorization: "Basic " + btoa(`${creds.username}:${creds.password}`) } })
      .then((r) => r.blob())
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewSrc(objectUrl);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id, fileUrl]);

  if (!doc) {
    return (
      <div className="preview-pane preview-pane-empty">
        <p className="muted">Seleziona un documento per vederne l'anteprima.</p>
      </div>
    );
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onSave({ title, tag_ids: tagIds });
    } finally {
      setSaving(false);
    }
  }

  function toggleTag(id: string) {
    setTagIds((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  }

  const linkedTags = tagIds.map((id) => tags.find((t) => t.id === id)).filter((t): t is Tag => !!t);
  const tagSearchTrimmed = tagSearch.trim().toLowerCase();
  const tagMatches = tagSearchTrimmed
    ? tags.filter((t) => !tagIds.includes(t.id) && t.name.toLowerCase().includes(tagSearchTrimmed)).slice(0, 20)
    : [];
  const dirty =
    title !== doc.title ||
    JSON.stringify([...tagIds].sort()) !== JSON.stringify(doc.tags.map((t) => t.id).sort());

  return (
    <div className="preview-pane">
      <div className="preview-pane-media">
        {previewSrc && isImage && <img src={previewSrc} alt={doc.title} />}
        {previewSrc && isPdf && <iframe title={doc.title} src={previewSrc} />}
        {!previewSrc && <div className="preview-placeholder">Anteprima non disponibile</div>}
      </div>
      <div className="preview-pane-form">
        <label>
          Titolo
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <p className="muted small">{doc.original_filename}</p>
        <p className="muted small">{TEXT_STATUS_LABELS[doc.text_status ?? "pending"]}</p>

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
          {fileUrl && (
            <a className="button secondary" href={fileUrl} target="_blank" rel="noreferrer">
              Scarica
            </a>
          )}
          <button className="danger" onClick={onDelete} type="button">
            Elimina
          </button>
          <button onClick={handleSave} disabled={saving || !dirty} type="button">
            {saving ? "Salvataggio…" : "Salva"}
          </button>
        </div>
      </div>
    </div>
  );
}
