import type { Document } from "../lib/types";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function iconFor(mime: string): string {
  if (mime.startsWith("image/")) return "🖼️";
  if (mime === "application/pdf") return "📄";
  if (mime.includes("word")) return "📝";
  if (mime.includes("sheet") || mime.includes("excel")) return "📊";
  if (mime.startsWith("text/")) return "📃";
  return "📁";
}

export function DocumentCard({ doc, onOpen }: { doc: Document; onOpen: () => void }) {
  return (
    <button className="card doc-card" onClick={onOpen}>
      <div className="doc-icon">{iconFor(doc.mime_type)}</div>
      <div className="doc-title" title={doc.title}>
        {doc.title}
      </div>
      <div className="doc-meta muted">{formatSize(doc.file_size)}</div>
      {doc.tags.length > 0 && (
        <div className="tag-row">
          {doc.tags.map((t) => (
            <span key={t.id} className="tag-chip small">
              {t.name}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}
