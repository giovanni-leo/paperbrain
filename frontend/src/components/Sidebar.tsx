import { useState } from "react";
import type { Notebook, Tag } from "../lib/types";

export function Sidebar({
  notebooks,
  tags,
  activeNotebookId,
  activeTagId,
  onSelectNotebook,
  onSelectTag,
  onCreateNotebook,
  onCreateTag,
}: {
  notebooks: Notebook[];
  tags: Tag[];
  activeNotebookId: string | null;
  activeTagId: string | null;
  onSelectNotebook: (id: string | null) => void;
  onSelectTag: (id: string | null) => void;
  onCreateNotebook: (name: string) => Promise<void>;
  onCreateTag: (name: string) => Promise<void>;
}) {
  const [newNotebook, setNewNotebook] = useState("");
  const [newTag, setNewTag] = useState("");

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <h3>Notebook</h3>
        <ul className="nav-list">
          <li>
            <button
              className={activeNotebookId === null ? "active" : ""}
              onClick={() => onSelectNotebook(null)}
            >
              Tutti i documenti
            </button>
          </li>
          {notebooks.map((nb) => (
            <li key={nb.id}>
              <button
                className={activeNotebookId === nb.id ? "active" : ""}
                onClick={() => onSelectNotebook(nb.id)}
              >
                {nb.name}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="inline-add"
          onSubmit={async (e) => {
            e.preventDefault();
            const name = newNotebook.trim();
            if (name) {
              await onCreateNotebook(name);
              setNewNotebook("");
            }
          }}
        >
          <input
            placeholder="Nuovo notebook"
            value={newNotebook}
            onChange={(e) => setNewNotebook(e.target.value)}
          />
          <button type="submit">+</button>
        </form>
      </div>

      <div className="sidebar-section">
        <h3>Tag</h3>
        <div className="tag-cloud">
          <button
            className={"tag-chip" + (activeTagId === null ? " active" : "")}
            onClick={() => onSelectTag(null)}
          >
            Tutti
          </button>
          {tags.map((tag) => (
            <button
              key={tag.id}
              className={"tag-chip" + (activeTagId === tag.id ? " active" : "")}
              onClick={() => onSelectTag(tag.id)}
            >
              {tag.name}
            </button>
          ))}
        </div>
        <form
          className="inline-add"
          onSubmit={async (e) => {
            e.preventDefault();
            const name = newTag.trim();
            if (name) {
              await onCreateTag(name);
              setNewTag("");
            }
          }}
        >
          <input
            placeholder="Nuovo tag"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
          />
          <button type="submit">+</button>
        </form>
      </div>
    </aside>
  );
}
