import { useEffect, useRef, useState } from "react";
import { importApi, type ImportJobStatus } from "../lib/api";
import type { Credentials } from "../lib/types";

export function ImportEnex({
  creds,
  onImported,
}: {
  creds: Credentials;
  onImported: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [tag, setTag] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<ImportJobStatus | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  async function handleStart() {
    if (!file || !tag.trim()) return;
    setError(null);
    setStarting(true);
    try {
      const { job_id } = await importApi.startEnexImport(creds, file, tag.trim());
      setJob(null);
      pollRef.current = setInterval(async () => {
        try {
          const status = await importApi.getEnexStatus(creds, job_id);
          setJob(status);
          if (status.status === "completed" || status.status === "failed") {
            if (pollRef.current) clearInterval(pollRef.current);
            onImported();
          }
        } catch {
          if (pollRef.current) clearInterval(pollRef.current);
        }
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossibile avviare l'importazione");
    } finally {
      setStarting(false);
    }
  }

  const running = job && (job.status === "pending" || job.status === "running");
  const pct = job && job.total > 0 ? Math.round((job.processed / job.total) * 100) : 0;

  return (
    <div className="import-enex">
      <h2>Importa da Evernote (.enex)</h2>
      <p className="muted">
        Carica un file .enex esportato da Evernote (tasto destro sul notebook → Esporta notebook…).
        Ogni nota diventa una nota in Paperbrain; gli eventuali allegati diventano documenti,
        collegati alla nota e taggati insieme ad essa.
      </p>

      <div className="import-form">
        <label>
          File .enex
          <input
            type="file"
            accept=".enex"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            disabled={!!running}
          />
        </label>
        <label>
          Tag da applicare
          <input
            type="text"
            placeholder="es. privato"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            disabled={!!running}
          />
        </label>
        <button onClick={handleStart} disabled={!file || !tag.trim() || starting || !!running}>
          {running ? "Importazione in corso…" : "Avvia importazione"}
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {job && (
        <div className="import-progress">
          <div className="progress-bar">
            <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
          </div>
          <p>
            {job.processed} / {job.total} note elaborate ({pct}%) — stato: {job.status}
          </p>
          <p className="muted small">
            {job.notes_created} note create · {job.documents_created} documenti creati
            {job.skipped > 0 && ` · ${job.skipped} saltate per errore`}
          </p>
          {job.errors.length > 0 && (
            <details>
              <summary>{job.errors.length} errori</summary>
              <ul className="import-errors">
                {job.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
