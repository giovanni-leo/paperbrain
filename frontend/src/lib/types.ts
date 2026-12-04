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
  tags: Tag[];
}

export interface Note {
  id: string;
  title: string;
  body: string;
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
