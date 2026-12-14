import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { get } from "../../../../api";
import DocumentLinks, { canPreview } from "./DocumentLinks";
import DocumentSearch, { locateDocument } from "./DocumentSearch";

jest.mock("../../../../api", () => ({ get: jest.fn() }));

const url = "/api/platform/workspace/files/content/file-v2";
const file = {
  id: 12, name: "Test & report.PDF", folderId: 4, folderName: "Root/A/B",
  paths: [3, 2], previewFileUrl: url, downloadFileUrl: url + "?download=true",
};
const root = { id: "root", data: [{ id: 2 }] };
const folders = {
  2: { id: 2, childFolders: [{ id: 3 }] },
  3: { id: 3, childFolders: [{ id: 4 }] },
  4: { id: 4, files: [{ ...file, id: 99 }, file] },
};

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  get.mockReset();
});

test("a preview is a native new-tab link and Download keeps the displayed name", () => {
  render(<DocumentLinks file={file} />);
  const preview = screen.getByRole("link", { name: /open/i });
  expect(preview.getAttribute("href")).toEqual(expect.stringContaining(url));
  expect(preview).toHaveAttribute("target", "_blank");
  expect(preview).toHaveAttribute("rel", "noopener noreferrer");
  expect(preview).not.toHaveAttribute("download");
  const save = screen.getByRole("link", { name: /download/i });
  expect(save.href).toContain("?download=true");
  expect(save.download).toBe(file.name);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test.each(["docx", "zip", "dwg", "svg", "html", "pdf.js"])("%s goes directly to attachment", ext => {
  const name = "report." + ext;
  render(<DocumentLinks file={{ ...file, name }} />);
  const link = screen.getByText(name);
  expect(link.href).toContain("?download=true");
  expect(link.download).toBe(name);
  expect(link).not.toHaveAttribute("target");
});

test("images, text and supported media use preview", () => {
  ["PNG", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "txt"].forEach(ext =>
    expect(canPreview("file." + ext)).toBe(true));
  const media = jest.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("");
  expect(canPreview("file.mp4")).toBe(false);
  media.mockReturnValue("probably");
  expect(canPreview("file.mp4")).toBe(true);
});

test("missing or invalid named links cannot open raw storage", () => {
  render(<DocumentLinks file={{ name: "test.pdf", previewFileUrl: "file:///tmp/old.pdf",
    fileBlobUrl: "https://other.example/live.pdf", downloadFileUrl: "data:text/html,x" }} />);
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByText("File unavailable")).toBeInTheDocument();
});

test("deep path and same-name results use IDs, without changing the API response", async () => {
  const load = jest.fn(async id => folders[id]);
  const match = await locateDocument(file, root, load, () => true);
  expect(match.columns.map(col => col.id)).toEqual(["root", 2, 3, 4]);
  expect(match.target.id).toBe(12);
  expect(file.paths).toEqual([3, 2]);
  expect(root.data).toEqual([{ id: 2 }]);
});

test("cancelling navigation stops the next request, and missing files never select a namesake", async () => {
  const load = jest.fn(async id => folders[id]);
  expect(await locateDocument(file, root, load, () => false)).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
  await expect(locateDocument({ ...file, id: 40 }, root, load, () => true)).rejects.toThrow();
  await expect(locateDocument({ ...file, paths: [3] }, root, load, () => true)).rejects.toThrow();
});

test("search ignores outdated replies, escapes special characters and locates without opening", async () => {
  jest.useFakeTimers();
  let resolve;
  get.mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValueOnce({ files: [file] });
  const onLocate = jest.fn();
  const open = jest.spyOn(window, "open").mockImplementation(() => null);
  render(<DocumentSearch siteId={8} onReset={jest.fn()} onLocate={onLocate} />);
  const input = screen.getByRole("textbox");
  for (const value of ["abc", "a&b+#"]) {
    fireEvent.change(input, { target: { value } });
    await act(async () => { jest.advanceTimersByTime(260); });
  }
  expect(get).toHaveBeenLastCalledWith("/api/document/file/search?q=a%26b%2B%23&siteId=8");
  await act(async () => { resolve({ files: [] }); });
  fireEvent.keyDown(input, { key: "Tab" });
  const row = screen.getByRole("listitem");
  expect(within(row).getByText(file.name)).toHaveAttribute("target", "_blank");
  fireEvent.click(within(row).getByRole("button", { name: "Show in folder" }));
  await act(async () => { await Promise.resolve(); });
  expect(onLocate).toHaveBeenCalledWith(file, expect.any(Function));
  expect(open).not.toHaveBeenCalled();
  expect(screen.queryByRole("listitem")).toBeNull();
});

test("clearing or changing site cannot restore a pending search", async () => {
  jest.useFakeTimers();
  const requests = [];
  get.mockImplementation(() => new Promise(done => requests.push(done)));
  const props = { onReset: jest.fn(), onLocate: jest.fn() };
  const view = render(<DocumentSearch siteId={1} {...props} />);
  const input = screen.getByRole("textbox");
  for (const value of ["first", "second"]) {
    fireEvent.change(input, { target: { value } });
    await act(async () => { jest.advanceTimersByTime(260); });
    if (value === "first") fireEvent.keyDown(input, { key: "Escape" });
  }
  view.rerender(<DocumentSearch siteId={2} {...props} />);
  await act(async () => { requests.forEach(done => done({ files: [file] })); });
  expect(screen.queryByRole("listitem")).toBeNull();
});
