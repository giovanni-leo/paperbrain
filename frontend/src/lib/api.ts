import type { Credentials, Document, Note, Notebook, Tag } from "./types";

const API_BASE = "/api";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function authHeader(creds: Credentials): string {
  return "Basic " + btoa(`${creds.username}:${creds.password}`);
}

async function request<T>(
  creds: Credentials,
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: authHeader(creds),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail ? JSON.stringify(body.detail) : detail;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function jsonHeaders(): HeadersInit {
  return { "Content-Type": "application/json" };
}

export async function checkAuth(creds: Credentials): Promise<void> {
  await request<Document[]>(creds, "/documents");
}

export const documentsApi = {
  list: (creds: Credentials, params?: { q?: string; tagId?: string; notebookId?: string }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set("q", params.q);
    if (params?.tagId) search.set("tag_id", params.tagId);
    if (params?.notebookId) search.set("notebook_id", params.notebookId);
    const qs = search.toString();
    return request<Document[]>(creds, `/documents${qs ? `?${qs}` : ""}`);
  },
  upload: (
    creds: Credentials,
    file: File,
    meta: { title?: string; notebookId?: string; tagIds?: string[] },
  ) => {
    const form = new FormData();
    form.append("file", file);
    if (meta.title) form.append("title", meta.title);
    if (meta.notebookId) form.append("notebook_id", meta.notebookId);
    if (meta.tagIds?.length) form.append("tag_ids", meta.tagIds.join(","));
    return request<Document>(creds, "/documents", { method: "POST", body: form });
  },
  update: (
    creds: Credentials,
    id: string,
    payload: { title?: string; notebook_id?: string | null; tag_ids?: string[] },
  ) =>
    request<Document>(creds, `/documents/${id}`, {
      method: "PATCH",
      headers: jsonHeaders(),
      body: JSON.stringify(payload),
    }),
  remove: (creds: Credentials, id: string) =>
    request<void>(creds, `/documents/${id}`, { method: "DELETE" }),
  fileUrl: (id: string) => `${API_BASE}/documents/${id}/file`,
};

export const tagsApi = {
  list: (creds: Credentials) => request<Tag[]>(creds, "/tags"),
  create: (creds: Credentials, name: string) =>
    request<Tag>(creds, "/tags", {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ name }),
    }),
  remove: (creds: Credentials, id: string) => request<void>(creds, `/tags/${id}`, { method: "DELETE" }),
};

export const notebooksApi = {
  list: (creds: Credentials) => request<Notebook[]>(creds, "/notebooks"),
  create: (creds: Credentials, name: string, description?: string) =>
    request<Notebook>(creds, "/notebooks", {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ name, description }),
    }),
  remove: (creds: Credentials, id: string) =>
    request<void>(creds, `/notebooks/${id}`, { method: "DELETE" }),
};

export const notesApi = {
  list: (creds: Credentials, params?: { q?: string; tagId?: string; notebookId?: string }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set("q", params.q);
    if (params?.tagId) search.set("tag_id", params.tagId);
    if (params?.notebookId) search.set("notebook_id", params.notebookId);
    const qs = search.toString();
    return request<Note[]>(creds, `/notes${qs ? `?${qs}` : ""}`);
  },
  create: (
    creds: Credentials,
    payload: {
      title: string;
      body?: string;
      notebook_id?: string | null;
      document_id?: string | null;
      tag_ids?: string[];
      document_ids?: string[];
    },
  ) =>
    request<Note>(creds, "/notes", {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify(payload),
    }),
  update: (
    creds: Credentials,
    id: string,
    payload: Partial<{
      title: string;
      body: string;
      notebook_id: string | null;
      document_id: string | null;
      tag_ids: string[];
      document_ids: string[];
    }>,
  ) =>
    request<Note>(creds, `/notes/${id}`, {
      method: "PATCH",
      headers: jsonHeaders(),
      body: JSON.stringify(payload),
    }),
  remove: (creds: Credentials, id: string) => request<void>(creds, `/notes/${id}`, { method: "DELETE" }),
};

export interface ImportJobStatus {
  job_id: string;
  status: "pending" | "running" | "completed" | "failed";
  total: number;
  processed: number;
  documents_created: number;
  notes_created: number;
  skipped: number;
  errors: string[];
}

export const importApi = {
  // Plain fetch() gives no upload progress, and a large .enex (real PDF
  // attachments, base64-encoded) can take minutes to upload on a slow
  // home connection — XHR lets the UI show that it's actually working.
  startEnexImport: (
    creds: Credentials,
    file: File,
    tag: string | undefined,
    onUploadProgress?: (pct: number) => void,
  ): Promise<{ job_id: string }> => {
    const form = new FormData();
    form.append("file", file);
    if (tag) form.append("tag", tag);
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE}/imports/enex`);
      xhr.setRequestHeader("Authorization", authHeader(creds));
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onUploadProgress) {
          onUploadProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new ApiError(xhr.status, "Risposta non valida dal server"));
          }
        } else {
          let detail = xhr.statusText;
          try {
            const body = JSON.parse(xhr.responseText);
            detail = body.detail ? JSON.stringify(body.detail) : detail;
          } catch {
            // ignore non-JSON error bodies
          }
          reject(new ApiError(xhr.status, detail));
        }
      };
      xhr.onerror = () => reject(new ApiError(0, "Errore di rete durante il caricamento"));
      xhr.send(form);
    });
  },
  getEnexStatus: (creds: Credentials, jobId: string) =>
    request<ImportJobStatus>(creds, `/imports/enex/${jobId}`),
};
