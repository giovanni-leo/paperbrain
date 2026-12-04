import type { AskResponse, Document } from "../lib/types";

export function AnswerPanel({
  question,
  result,
  loading,
  error,
  onOpenDocument,
  onClose,
}: {
  question: string;
  result: AskResponse | null;
  loading: boolean;
  error: string | null;
  onOpenDocument: (doc: Document) => void;
  onClose: () => void;
}) {
  return (
    <section className="answer-panel">
      <div className="answer-header">
        <span className="answer-question">{question}</span>
        <button type="button" className="ghost-link" onClick={onClose} aria-label="Chiudi risposta">
          ✕
        </button>
      </div>
      {loading && <p className="muted small">Sto cercando e leggendo i documenti…</p>}
      {error && <p className="error small">{error}</p>}
      {result && (
        <>
          <p className="answer-text">{result.answer}</p>
          {result.documents.length > 0 && (
            <div className="tag-row">
              {result.documents.map((doc) => (
                <button type="button" key={doc.id} className="doc-chip" onClick={() => onOpenDocument(doc)}>
                  {doc.title}
                </button>
              ))}
            </div>
          )}
          <p className="muted small">
            {result.documents_read} {result.documents_read === 1 ? "documento letto" : "documenti letti"}
            {result.scope_tags.length > 0 && ` nei tag: ${result.scope_tags.join(", ")}`}
          </p>
        </>
      )}
    </section>
  );
}
