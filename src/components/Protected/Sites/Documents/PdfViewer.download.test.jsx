import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PdfViewer from "./PdfViewer";

test("opens the named PDF preview and uses the named download for the displayed version", async () => {
  const file = {
    name: "Leeds Fire Certificate.pdf",
    fileBlobUrl: "/api/platform/workspace/files/content/old-reference",
    previewFileUrl: "/api/platform/workspace/files/content/named-reference",
    downloadFileUrl: "/api/platform/workspace/files/content/named-reference?download=true",
  };
  const preview = jest.spyOn(window, "open").mockImplementation(() => null);
  const download = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
    expect(this.getAttribute("href")).toBe(file.downloadFileUrl);
    expect(this.download).toBe(file.name);
  });

  try {
    render(<PdfViewer showPdfModal setShowPdfModal={jest.fn()} documentFile={file} />);
    await waitFor(() => expect(preview).toHaveBeenCalledWith(file.previewFileUrl, "_blank", "noopener,noreferrer"));
    fireEvent.click(screen.getByText("Download"));
    expect(download).toHaveBeenCalledTimes(1);
  } finally {
    download.mockRestore();
    preview.mockRestore();
  }
});
