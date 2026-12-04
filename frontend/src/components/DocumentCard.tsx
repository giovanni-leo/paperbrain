import { documentsApi } from "../lib/api";
import type { Credentials, Document } from "../lib/types";
import { Thumbnail } from "./Thumbnail";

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

export function DocumentCard({
  doc,
  creds,
  active,
  onOpen,
}: {
  doc: Document;
  creds: Credentials;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <button className={"card doc-card" + (active ? " active" : "")} onClick={onOpen}>
      <Thumbnail
        url={documentsApi.thumbnailUrl(doc.id)}
        creds={creds}
        alt={doc.title}
        fallback={<div className="doc-icon">{iconFor(doc.mime_type)}</div>}
      />
      <div className="doc-title" title={doc.title}>
        {doc.title}
      </div>
      <div className="doc-meta muted">{formatSize(doc.file_size)}</div>
    </button>
  );
}
