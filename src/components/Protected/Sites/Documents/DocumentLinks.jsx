import React from "react";
import DownloadIcon from "@mui/icons-material/DownloadOutlined";
import OpenIcon from "@mui/icons-material/OpenInNew";
import "./DocumentLinks.css";

const media = new Map(Object.entries({
  mp3: "audio/mpeg", wav: "audio/wav", oga: "audio/ogg", ogg: "audio/ogg",
  m4a: "audio/mp4", flac: "audio/flac", opus: "audio/ogg; codecs=opus",
  mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogv: "video/ogg",
}));

export function canPreview(name) {
  const extension = /\.([a-z0-9]+)$/i.exec(name?.trim())?.[1]?.toLowerCase();
  if (extension === "pdf") return navigator.pdfViewerEnabled !== false;
  if (media.has(extension)) {
    const type = media.get(extension);
    const support = document.createElement(type.split("/")[0]).canPlayType(type);
    return support === "probably" || support === "maybe";
  }
  return ["jpg", "jpeg", "png", "gif", "webp", "bmp", "ico", "avif", "txt", "log"].includes(extension);
}

// Only use the two server-issued links. A raw storage path may be from a
// different environment or lack the filename and attachment headers.
function documentHref(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.username || url.password) return null;
    if (url.origin === window.location.origin &&
        url.pathname.startsWith("/api/platform/workspace/files/content/")) return url.href;
    if (url.protocol === "https:" && url.origin !== window.location.origin) return url.href;
  } catch {
    return null;
  }
  return null;
}

export default function DocumentLinks({ file, onSelect, showName = true, showActions = true }) {
  const name = file.name || "Document";
  const download = documentHref(file.downloadFileUrl);
  const preview = canPreview(name) && documentHref(file.previewFileUrl);
  const href = preview || download;
  const open = { href, target: "_blank", rel: "noopener noreferrer" };
  const save = { href: download, download: name, rel: "noopener noreferrer" };
  const title = preview ? "Open " + name + " in a new tab" : "Download " + name;
  return (
    <span className="site-doc-links">
      {showName && (href ? (
        <a {...(preview ? open : save)} className="site-doc-name" title={file.note || title}
          aria-label={title} onClick={onSelect}>{name}</a>
      ) : <span>{name}</span>)}
      {showActions && !href && <span className="text-danger">File unavailable</span>}
      {showActions && !showName && preview && (
        <a {...open} title={title} aria-label={title}><OpenIcon fontSize="small" /></a>
      )}
      {showActions && download && (
        <a {...save} title={"Download " + name} aria-label={"Download " + name}>
          <DownloadIcon fontSize="small" />
        </a>
      )}
    </span>
  );
}
