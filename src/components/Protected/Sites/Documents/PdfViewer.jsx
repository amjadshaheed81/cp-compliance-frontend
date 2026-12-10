import React, { useEffect, useState } from "react";
import {
    Button,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
} from "@mui/material";
import FileViewer from "./FileViewer";

const PdfViewer = ({ showPdfModal, setShowPdfModal, selectedPdf, documentFile }) => {
    const [open, setOpen] = useState(showPdfModal);
    const [extension, setExtension] = useState("");
    const previewUrl = documentFile?.previewFileUrl || documentFile?.fileBlobUrl || selectedPdf;
    const downloadUrl = documentFile?.downloadFileUrl;

    const handleClose = () => setShowPdfModal(false);

    const downloadFile = (event, fileName) => {
        event.preventDefault();
        const link = document.createElement("a");
        link.href = downloadUrl || previewUrl;
        link.download = documentFile?.name || `${fileName}${extension}`;
        link.click();
    };

    useEffect(() => {
        if (previewUrl) {
            try {
                // Try to extract extension safely, ignoring URL params
                const cleanUrl = documentFile?.name || previewUrl.split("?")[0];
                const ext = cleanUrl.split(".").pop().toLowerCase();
                setExtension(`.${ext}`);
            } catch {
                setExtension("");
            }
        }
    }, [previewUrl, documentFile?.name]);

    const renderViewer = () => {
        if ([".pdf", ".jpg", ".jpeg", ".png"].includes(extension)) {
            return <FileViewer fileUrl={previewUrl} extension={documentFile ? extension : undefined} />;
        }

        // if (extension === ".dwg") {
        //     return (
        //         <iframe
        //             src={`https://sharecad.org/cadframe/load?url=${encodeURIComponent(
        //                 selectedPdf
        //             )}`}
        //             width="100%"
        //             height="600px"
        //             title="DWG Viewer"
        //             frameBorder="0"
        //             allowFullScreen
        //             style={{ border: "none" }}
        //         ></iframe>
        //     );
        // }
if (extension === ".dwg") {
    return (
        <div className="text-center p-4">
            <p className="text-muted">
                DWG preview has been disabled for security reasons.
            </p>

            <a
                className="btn btn-primary"
                href={downloadUrl || previewUrl}
                download={documentFile?.name || true}
                target="_blank"
                rel="noopener noreferrer"
            >
                Download DWG File
            </a>
        </div>
    );
}
        return (
            <p className="text-center text-danger">
                Unsupported file type: <b>{extension || "Unknown"}</b>
            </p>
        );
    };

    return (
        <Dialog open={open} maxWidth="lg" fullWidth onClose={handleClose}>
            <DialogTitle>File View</DialogTitle>
            <DialogContent>
                <div className="row">
                    <div className="col-md-12 text-center">{renderViewer()}</div>
                </div>
            </DialogContent>
            <DialogActions>
                <Button onClick={handleClose} className="bg-light text-primary">
                    Close
                </Button>
                <a
                    className="btn btn-primary bg-primary text-light"
                    onClick={(event) => downloadFile(event, "file-viewer")}
                >
                    Download
                </a>
            </DialogActions>
        </Dialog>
    );
};

export default PdfViewer;
