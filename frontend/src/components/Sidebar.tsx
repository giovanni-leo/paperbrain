import { useMemo, useState } from "react";
import type { Tag } from "../lib/types";

function TagParentPicker({
  tags,
  value,
  excludeId,
  onChange,
}: {
  tags: Tag[];
  value: string | null;
  excludeId?: string;
  onChange: (id: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const selected = value ? tags.find((t) => t.id === value) ?? null : null;
  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? tags.filter((t) => t.id !== excludeId && t.name.toLowerCase().includes(trimmed)).slice(0, 20)
    : [];

  if (selected) {
    return (
      <div className="tag-cloud">
        <button type="button" className="tag-chip active" onClick={() => onChange(null)}>
          {selected.name} ✕
        </button>
      </div>
    );
  }

  return (
    <div>
      <input
        placeholder="Cerca tag genitore… (vuoto = nessuno)"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {matches.length > 0 && (
        <div className="tag-cloud">
          {matches.map((t) => (
            <button
              type="button"
              key={t.id}
              className="tag-chip"
              onClick={() => {
                onChange(t.id);
                setQuery("");
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface EditState {
  editingTagId: string | null;
  editName: string;
  editParentId: string | null;
  editError: string | null;
}

interface EditActions {
  onStartEdit: (tag: Tag) => void;
  onCancelEdit: () => void;
  onEditNameChange: (name: string) => void;
  onEditParentChange: (id: string | null) => void;
  onSaveEdit: () => void;
  onDeleteTag: (id: string) => void;
}

interface DragState {
  draggedId: string | null;
  overId: string | null;
}

interface DragActions {
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onDragEnterRow: (id: string) => void;
  onDragLeaveRow: (id: string) => void;
  onDropOnRow: (id: string) => void;
}

function TagRow({
  tag,
  depth,
  hasChildren,
  isExpanded,
  onToggleExpand,
  activeTagId,
  edit,
  actions,
  drag,
  dragActions,
  tags,
  onSelectTag,
}: {
  tag: Tag;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
  onToggleExpand: (id: string) => void;
  activeTagId: string | null;
  edit: EditState;
  actions: EditActions;
  drag: DragState;
  dragActions: DragActions;
  tags: Tag[];
  onSelectTag: (id: string) => void;
}) {
  const isEditing = edit.editingTagId === tag.id;

  if (isEditing) {
    return (
      <div className="tag-edit-form" style={{ marginLeft: depth * 14 }}>
        <input value={edit.editName} onChange={(e) => actions.onEditNameChange(e.target.value)} />
        <label className="muted small">Tag genitore</label>
        <TagParentPicker
          tags={tags}
          value={edit.editParentId}
          excludeId={tag.id}
          onChange={actions.onEditParentChange}
        />
        {edit.editError && <p className="error small">{edit.editError}</p>}
        <div className="modal-actions tag-edit-actions">
          <button type="button" className="secondary" onClick={actions.onCancelEdit}>
            Annulla
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (confirm(`Eliminare il tag "${tag.name}"?`)) actions.onDeleteTag(tag.id);
            }}
          >
            Elimina
          </button>
          <button type="button" onClick={actions.onSaveEdit}>
            Salva
          </button>
        </div>
      </div>
    );
  }

  const isDragging = drag.draggedId === tag.id;
  const isDragOver = drag.overId === tag.id && drag.draggedId !== null && drag.draggedId !== tag.id;

  return (
    <div
      className={"tag-tree-row" + (isDragging ? " dragging" : "") + (isDragOver ? " drag-over" : "")}
      style={{ paddingLeft: depth * 14 }}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        dragActions.onDragStart(tag.id);
      }}
      onDragEnd={dragActions.onDragEnd}
      onDragOver={(e) => e.preventDefault()}
      onDragEnter={() => dragActions.onDragEnterRow(tag.id)}
      onDragLeave={() => dragActions.onDragLeaveRow(tag.id)}
      onDrop={(e) => {
        e.preventDefault();
        dragActions.onDropOnRow(tag.id);
      }}
    >
      {hasChildren ? (
        <button
          type="button"
          className="tag-tree-toggle"
          onClick={() => onToggleExpand(tag.id)}
          aria-label={isExpanded ? "Comprimi" : "Espandi"}
        >
          {isExpanded ? "▾" : "▸"}
        </button>
      ) : (
        <span className="tag-tree-toggle-spacer" />
      )}
      <button
        type="button"
        className={"tag-tree-label" + (activeTagId === tag.id ? " active" : "")}
        onClick={() => onSelectTag(tag.id)}
        title={tag.name}
      >
        {tag.name} <span className="muted small">({tag.item_count})</span>
      </button>
      <button type="button" className="tag-tree-edit" onClick={() => actions.onStartEdit(tag)} title="Modifica tag">
        ✎
      </button>
    </div>
  );
}

function TagTreeNode({
  tag,
  depth,
  childrenByParent,
  expanded,
  activeTagId,
  edit,
  actions,
  drag,
  dragActions,
  tags,
  onToggleExpand,
  onSelectTag,
}: {
  tag: Tag;
  depth: number;
  childrenByParent: Map<string | null, Tag[]>;
  expanded: Set<string>;
  activeTagId: string | null;
  edit: EditState;
  actions: EditActions;
  drag: DragState;
  dragActions: DragActions;
  tags: Tag[];
  onToggleExpand: (id: string) => void;
  onSelectTag: (id: string) => void;
}) {
  const children = childrenByParent.get(tag.id) ?? [];
  const isExpanded = expanded.has(tag.id);

  return (
    <div>
      <TagRow
        tag={tag}
        depth={depth}
        hasChildren={children.length > 0}
        isExpanded={isExpanded}
        onToggleExpand={onToggleExpand}
        activeTagId={activeTagId}
        edit={edit}
        actions={actions}
        drag={drag}
        dragActions={dragActions}
        tags={tags}
        onSelectTag={onSelectTag}
      />
      {isExpanded &&
        children.map((child) => (
          <TagTreeNode
            key={child.id}
            tag={child}
            depth={depth + 1}
            childrenByParent={childrenByParent}
            expanded={expanded}
            activeTagId={activeTagId}
            edit={edit}
            actions={actions}
            drag={drag}
            dragActions={dragActions}
            tags={tags}
            onToggleExpand={onToggleExpand}
            onSelectTag={onSelectTag}
          />
        ))}
    </div>
  );
}

export function Sidebar({
  tags,
  activeTagId,
  onImportClick,
  onLogout,
  onSelectTag,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
}: {
  tags: Tag[];
  activeTagId: string | null;
  onImportClick: () => void;
  onLogout: () => void;
  onSelectTag: (id: string | null) => void;
  onCreateTag: (payload: { name: string; parent_id: string | null }) => Promise<void>;
  onUpdateTag: (id: string, payload: { name?: string; parent_id?: string | null }) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
}) {
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const [creatingNew, setCreatingNew] = useState(false);
  const [draftName, setDraftName] = useState("");

  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editParentId, setEditParentId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const [draggedTagId, setDraggedTagId] = useState<string | null>(null);
  const [dragOverTagId, setDragOverTagId] = useState<string | null>(null);
  const [dragOverRoot, setDragOverRoot] = useState(false);

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, Tag[]>();
    for (const tag of tags) {
      const key = tag.parent_id ?? null;
      const list = map.get(key) ?? [];
      list.push(tag);
      map.set(key, list);
    }
    return map;
  }, [tags]);

  const roots = childrenByParent.get(null) ?? [];

  const filterTrimmed = filter.trim().toLowerCase();
  const filteredMatches = filterTrimmed
    ? tags.filter((t) => t.name.toLowerCase().includes(filterTrimmed))
    : null;

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function startEdit(tag: Tag) {
    setEditingTagId(tag.id);
    setEditName(tag.name);
    setEditParentId(tag.parent_id);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingTagId(null);
    setEditError(null);
  }

  async function saveEdit() {
    if (!editingTagId) return;
    try {
      await onUpdateTag(editingTagId, { name: editName.trim(), parent_id: editParentId });
      setEditingTagId(null);
      setEditError(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Impossibile salvare il tag");
    }
  }

  async function handleDeleteTag(id: string) {
    await onDeleteTag(id);
    setEditingTagId(null);
  }

  async function moveTag(id: string, parentId: string | null) {
    try {
      await onUpdateTag(id, { parent_id: parentId });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Impossibile spostare il tag");
    }
  }

  function handleDropOnRow(targetId: string) {
    const draggedId = draggedTagId;
    setDraggedTagId(null);
    setDragOverTagId(null);
    if (!draggedId || draggedId === targetId) return;
    moveTag(draggedId, targetId);
  }

  function handleDropOnRoot() {
    const draggedId = draggedTagId;
    setDraggedTagId(null);
    setDragOverRoot(false);
    if (!draggedId) return;
    moveTag(draggedId, null);
  }

  async function confirmDraft() {
    const name = draftName.trim();
    if (!name) {
      setCreatingNew(false);
      setDraftName("");
      return;
    }
    try {
      await onCreateTag({ name, parent_id: null });
      setCreatingNew(false);
      setDraftName("");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Impossibile creare il tag");
    }
  }

  function cancelDraft() {
    setCreatingNew(false);
    setDraftName("");
  }

  const edit: EditState = { editingTagId, editName, editParentId, editError };
  const actions: EditActions = {
    onStartEdit: startEdit,
    onCancelEdit: cancelEdit,
    onEditNameChange: setEditName,
    onEditParentChange: setEditParentId,
    onSaveEdit: saveEdit,
    onDeleteTag: handleDeleteTag,
  };
  const drag: DragState = { draggedId: draggedTagId, overId: dragOverTagId };
  const dragActions: DragActions = {
    onDragStart: setDraggedTagId,
    onDragEnd: () => {
      setDraggedTagId(null);
      setDragOverTagId(null);
      setDragOverRoot(false);
    },
    onDragEnterRow: setDragOverTagId,
    onDragLeaveRow: (id) => setDragOverTagId((prev) => (prev === id ? null : prev)),
    onDropOnRow: handleDropOnRow,
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-toolbar">
        <button type="button" className="ghost-link" onClick={onImportClick}>
          Importa ENEX
        </button>
        <button type="button" className="ghost-link" onClick={onLogout}>
          Esci
        </button>
      </div>

      <div className="sidebar-section">
        <h3>Tag</h3>
        <ul className="nav-list">
          <li>
            <button
              className={(activeTagId === null ? "active" : "") + (dragOverRoot ? " drag-over" : "")}
              onClick={() => onSelectTag(null)}
              onDragOver={(e) => e.preventDefault()}
              onDragEnter={() => setDragOverRoot(true)}
              onDragLeave={() => setDragOverRoot(false)}
              onDrop={(e) => {
                e.preventDefault();
                handleDropOnRoot();
              }}
              title="Trascina qui un tag per renderlo di primo livello"
            >
              Tutti i documenti
            </button>
          </li>
        </ul>

        <input
          className="tag-filter-input"
          placeholder="Trova tag…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />

        <p className="muted small drag-hint">Trascina un tag su un altro per renderlo figlio.</p>

        <div className="tag-tree">
          {creatingNew && (
            <div className="tag-tree-row">
              <span className="tag-tree-toggle-spacer" />
              <input
                autoFocus
                className="tag-tree-draft-input"
                placeholder="Nome del tag…"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    confirmDraft();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    cancelDraft();
                  }
                }}
                onBlur={() => {
                  if (draftName.trim()) confirmDraft();
                  else cancelDraft();
                }}
              />
            </div>
          )}
          {filteredMatches ? (
            filteredMatches.length === 0 ? (
              <p className="muted small">Nessun tag trovato.</p>
            ) : (
              filteredMatches.map((tag) => (
                <TagRow
                  key={tag.id}
                  tag={tag}
                  depth={0}
                  hasChildren={false}
                  isExpanded={false}
                  onToggleExpand={() => {}}
                  activeTagId={activeTagId}
                  edit={edit}
                  actions={actions}
                  drag={drag}
                  dragActions={dragActions}
                  tags={tags}
                  onSelectTag={onSelectTag}
                />
              ))
            )
          ) : (
            roots.map((tag) => (
              <TagTreeNode
                key={tag.id}
                tag={tag}
                depth={0}
                childrenByParent={childrenByParent}
                expanded={expanded}
                activeTagId={activeTagId}
                edit={edit}
                actions={actions}
                drag={drag}
                dragActions={dragActions}
                tags={tags}
                onToggleExpand={toggleExpand}
                onSelectTag={onSelectTag}
              />
            ))
          )}
          {roots.length === 0 && !filteredMatches && <p className="muted small">Nessun tag ancora.</p>}
        </div>

        {!creatingNew && (
          <button type="button" className="new-tag-button" onClick={() => setCreatingNew(true)}>
            + Nuovo tag
          </button>
        )}
      </div>
    </aside>
  );
}
