import React, { useEffect, useRef, useState } from "react";
import { get } from "../../../../api";
import DocumentLinks from "./DocumentLinks";

export const sameId = (a, b) => a != null && b != null && String(a) === String(b);

export function useMatchedRow(id) {
  const row = useRef(null);
  useEffect(() => {
    if (id != null && row.current) {
      row.current.scrollIntoView?.({ block: "center", inline: "nearest" });
      row.current.querySelector("a")?.focus({ preventScroll: true });
    }
  }, [id]);
  return row;
}

// The API returns nearest parent first, excluding the containing folder.
// Resolve a complete path before replacing the visible columns.
export async function locateDocument(file, root, loadFolder, current) {
  const path = [...(file.paths || [])].reverse().concat(file.folderId);
  const columns = [root];
  const seen = new Set();
  for (const id of path) {
    const parent = columns[columns.length - 1];
    if (seen.has(String(id)) || !parent?.data?.some(child => sameId(child.id, id))) {
      throw new Error("Folder no longer in this path");
    }
    seen.add(String(id));
    const folder = await loadFolder(id);
    if (!current()) return null;
    if (!sameId(folder?.id, id)) throw new Error("Folder unavailable");
    columns.push({ ...folder, data: folder.childFolders || [], files: folder.files || [] });
  }
  const target = columns[columns.length - 1].files.find(item => sameId(item.id, file.id));
  if (!target) throw new Error("Document moved or removed");
  return { columns, target };
}

export default function DocumentSearch({ siteId, onLocate, onReset, disabled }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [message, setMessage] = useState("");
  const sequence = useRef({ id: 0 }).current;
  const input = useRef(null);

  useEffect(() => {
    const text = query.trim();
    const request = ++sequence.id;
    if (!text || !siteId) return;
    const timer = setTimeout(async () => {
      try {
        const response = await get("/api/document/file/search?q=" + encodeURIComponent(text) +
          "&siteId=" + encodeURIComponent(siteId));
        if (request !== sequence.id) return;
        const files = response?.files || [];
        setResults(files);
        setMessage(files.length ? "" : "No documents found.");
      } catch {
        if (request === sequence.id) setMessage("Search failed. Please try again.");
      }
    }, 250);
    return () => { clearTimeout(timer); sequence.id++; };
  }, [query, siteId, sequence]);

  function change(text) {
    sequence.id++;
    setQuery(text);
    setResults([]);
    setMessage("");
    onReset();
  }

  async function locate(file) {
    const request = ++sequence.id;
    const current = () => sequence.id === request;
    setResults([]);
    setMessage("Finding document…");
    try {
      await onLocate(file, current);
      if (current()) {
        setQuery("");
        setMessage("");
      }
    } catch {
      if (current()) setMessage("Could not locate this document. It may have moved. Please search again.");
    }
  }

  return (
    <div className="site-doc-search" onKeyDown={event => {
      if (event.key === "Escape") { change(""); input.current?.focus(); }
    }}>
      <div className="input-group">
        <input ref={input} type="text" className="form-control" autoComplete="off"
          placeholder="Search for Document" aria-label="Search for Document"
          value={query} disabled={disabled || !siteId} onChange={event => change(event.target.value)} />
        {query && <button type="button" className="btn btn-outline-secondary" aria-label="Clear search"
          onClick={() => { change(""); input.current?.focus(); }}>×</button>}
      </div>
      {message && <div role="status">{message}</div>}
      {results.length > 0 && (
        <ul className="site-doc-results" aria-label="Document results">
          {results.map(file => (
            <li key={file.id}>
              <div>
                <span className="site-doc-path">{file.folderName}</span>
                <DocumentLinks file={file} onSelect={() => locate(file)} />
              </div>
              <button type="button" className="btn btn-sm btn-outline-primary"
                onClick={() => locate(file)}>Show in folder</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
