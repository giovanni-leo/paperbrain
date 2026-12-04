export interface Tag {
  id: string;
  name: string;
  color: string | null;
}

export interface Notebook {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface Document {
  id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  notebook_id: string | null;
  created_at: string;
  updated_at: string;
  tags: Tag[];
}

export interface Note {
  id: string;
  title: string;
  body: string;
  notebook_id: string | null;
  document_id: string | null;
  created_at: string;
  updated_at: string;
  tags: Tag[];
  documents: Document[];
}

export interface Credentials {
  username: string;
  password: string;
}
