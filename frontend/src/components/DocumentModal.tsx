import { useEffect, useState } from "react";
import type { Credentials, Document, Notebook, Tag } from "../lib/types";

export function DocumentModal({
  doc,
  notebooks,
  tags,
  creds,
  fileUrl,
  onClose,
  onSave,
  onDelete,
}: {
  doc: Document;
  notebooks: Notebook[];
  tags: Tag[];
  creds: Credentials;
  fileUrl: string;
  onClose: () => void;
  onSave: (payload: { title?: string; notebook_id?: string | null; tag_ids?: string[] }) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [title, setTitle] = useState(doc.title);
  const [notebookId, setNotebookId] = useState(doc.notebook_id ?? "");
  const [tagIds, setTagIds] = useState<string[]>(doc.tags.map((t) => t.id));
  const [saving, setSaving] = useState(false);

  const isImage = doc.mime_type.startsWith("image/");
  const isPdf = doc.mime_type === "application/pdf";
  // The browser needs the Authorization header for the file request, so we
  // fetch it as a blob and preview that instead of pointing <img>/<iframe> at fileUrl directly.
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!isImage && !isPdf) return;
    let objectUrl: string | null = null;
    fetch(fileUrl, { headers: { Authorization: "Basic " + btoa(`${creds.username}:${creds.password}`) } })
      .then((r) => r.blob())
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        setPreviewSrc(objectUrl);
      });
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileUrl]);

  async function handleSave() {
    setSaving(true);
    try {
      await onSave({ title, notebook_id: notebookId || null, tag_ids: tagIds });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  function toggleTag(id: string) {
    setTagIds((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-body-split">
          <div className="modal-preview">
            {previewSrc && isImage && <img src={previewSrc} alt={doc.title} />}
            {previewSrc && isPdf && <iframe title={doc.title} src={previewSrc} />}
            {!previewSrc && <div className="preview-placeholder">Anteprima non disponibile</div>}
          </div>
          <div className="modal-form">
            <label>
              Titolo
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <p className="muted small">{doc.original_filename}</p>

            <label>
              Notebook
              <select value={notebookId} onChange={(e) => setNotebookId(e.target.value)}>
                <option value="">— nessuno —</option>
                {notebooks.map((nb) => (
                  <option key={nb.id} value={nb.id}>
                    {nb.name}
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
                  className={"tag-chip" + (tagIds.includes(tag.id) ? " active" : "")}
                  onClick={() => toggleTag(tag.id)}
                >
                  {tag.name}
                </button>
              ))}
            </div>

            <div className="modal-actions">
              <a className="button secondary" href={fileUrl} target="_blank" rel="noreferrer">
                Scarica
              </a>
              <button className="danger" onClick={onDelete} type="button">
                Elimina
              </button>
              <button onClick={handleSave} disabled={saving} type="button">
                {saving ? "Salvataggio…" : "Salva"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
