export interface Tag {
  id: string;
  name: string;
  color: string | null;
  parent_id: string | null;
  item_count: number;
}

export interface Document {
  id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  created_at: string;
  updated_at: string;
  text_status: "pending" | "processing" | "done" | "failed" | null;
  tags: Tag[];
}

export interface AskResponse {
  answer: string;
  documents: Document[];
  documents_read: number;
  scope_tags: string[];
}

export interface IndexingStatus {
  pending: number;
  done: number;
  failed: number;
}

export interface Credentials {
  username: string;
  password: string;
}
