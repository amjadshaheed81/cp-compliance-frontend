import React, { useEffect, useState, useRef, useCallback } from "react";
import {
    CreateNewFolder as CreateNewFolderIcon,
    FolderCopy as FolderCopyIcon,
    NoteAdd as NoteAddIcon,
    Reply as ReplyIcon,
    Delete as DeleteIcon,
    History as HistoryIcon,
    RestorePage as RestorePageIcon,
    CopyAll,
    MoveDown,
    Edit,
    NavigateNext as NavigateNextIcon,
} from "@mui/icons-material";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import { Tooltip } from "@mui/material";
import { toast } from "react-toastify";
import Swal from "sweetalert2";

import BreadCrumHeader from "../../../common/BreadCrumHeader/BreadCrumHeader";
import Header from "../../../common/Header/Header";
import SidebarNew from "../../../common/Sidebar/SidebarNew";
import CreateFiles from "./CreateFiles";
import BulkUpload from "./BulkUpload";
import VersionHistory from "./VersionHistory";
import CreateFolder from "./CreateFolder";
import DocumentLinks from "./DocumentLinks";
import DocumentSearch, { locateDocument, sameId, useMatchedRow } from "./DocumentSearch";
import CopyModal from "./CopyModal";
import MoveModal from "./MoveModal";
import EditDocument from "./EditDocument";
import { connect } from "react-redux";
import {
    deleteFile,
    setLoader,
} from "../../../../store/thunk/site";
import { get, del, put } from "../../../../api";
import {
    isAdminLogin,
    isManagerAdminLogin,
} from "../../../../utils/isManagerAdminLogin";

const Document = ({
                      deleteFile,
                      siteSelectedForGlobal,
                      loggedInUserData,
                      setLoader,
                  }) => {

    const [isCreateFolderModalOpen, setIsCreateFolderModalOpen] = useState(false);
    const [isCreateFileModalOpen, setIsCreateFileModalOpen] = useState(false);
    const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false);
    const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false);
    const [isVersionModeEdit, setIsVersionModeEdit] = useState(false);
    const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);
    const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
    const [isEditDocumentModalOpen, setIsEditDocumentModalOpen] = useState(false);
    const [columns, setColumns] = useState([]);
    const [selectedFile, setSelectedFile] = useState(null);
    const [fileId, setFileId] = useState(null);
    const [currentFolder, setCurrentFolder] = useState({
        id: null,
        name: "Root",
        childFolders: [],
        files: [],
    });
    const [currentFolderData, setCurrentFolderData] = useState(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const siteId = siteSelectedForGlobal?.siteId;
    const [matchedId, setMatchedId] = useState(null);
    const matchedRow = useMatchedRow(matchedId);
    const [searchKey, setSearchKey] = useState(0);
    const generation = useRef({ id: 0 }).current;

    const resetSearch = () => {
        setMatchedId(null);
        setSearchKey(key => key + 1);
    };

    const showColumns = (next) => {
        const last = next[next.length - 1];
        const folder = { ...last, childFolders: last.data, files: last.files || [] };
        setColumns(next);
        setCurrentFolder(folder);
        setCurrentFolderData(folder);
    };

    // Keep the root local so an old Redux response cannot replace another site's folders.
    const loadRoot = useCallback(async () => {
        if (!siteId) {
            Swal.fire({ icon: "error", title: "Oops...", text: "Please select a site first." });
            return;
        }
        const request = ++generation.id;
        setIsProcessing(true);
        setLoader(true);
        try {
            const response = await get(`/api/document/site/${siteId}/parent/folders`);
            if (request !== generation.id) return;
            showColumns([{ id: "root", name: "Root", isParent: true, data: response?.parentFolders || [] }]);
        } catch {
            if (request === generation.id) toast.error("Failed to load folders. Please try again.");
        } finally {
            if (request === generation.id) {
                setIsProcessing(false);
                setLoader(false);
            }
        }
    }, [siteId, setLoader, generation]);

    useEffect(() => {
        loadRoot();
        return () => { generation.id++; setLoader(false); };
    }, [loadRoot, setLoader, generation]);

    const loadFolder = async (id) => {
        const response = await get(`/api/document/parent/${encodeURIComponent(id)}/folders?siteId=${siteId}`);
        if (!sameId(response?.document?.id, id)) throw new Error("Folder unavailable");
        return response.document;
    };

    const handleFolderClick = async (folder, colIndex, append) => {
        if (isProcessing) return false;
        resetSearch();
        if (folder.id === "root") return loadRoot();
        const request = ++generation.id;
        setIsProcessing(true);
        setLoader(true);
        try {
            const data = await loadFolder(folder.id);
            if (request !== generation.id) return false;
            const next = columns.slice(0, append ? colIndex + 1 : colIndex);
            next.push({ ...data, data: data.childFolders || [], files: data.files || [] });
            showColumns(next);
            return true;
        } catch {
            if (request === generation.id) toast.error("Failed to load folder. Please try again.");
            return false;
        } finally {
            if (request === generation.id) {
                setLoader(false);
                setIsProcessing(false);
            }
        }
    };

    const navigateToColumn = (index) => {
        if (isProcessing) return;
        resetSearch();
        if (index === 0) return loadRoot();
        showColumns(columns.slice(0, index + 1));
    };

    const showInFolder = async (file, current) => {
        const request = generation.id;
        const valid = () => current() && request === generation.id;
        const match = await locateDocument(file, columns[0], loadFolder, valid);
        if (!match || !valid()) return;
        showColumns(match.columns);
        setMatchedId(match.target.id);
    };

    // Enhanced deleteFileHandler with proper sequencing
    const deleteFileHandler = async (fileId) => {
        if (isProcessing) return;

        const result = await Swal.fire({
            title: `Do you want to delete this file?`,
            showDenyButton: false,
            showCancelButton: true,
            confirmButtonText: "Delete",
            confirmButtonColor: "#da292e",
        });

        if (!result.isConfirmed) return;

        setIsProcessing(true);
        setLoader(true);

        try {
            // 1. Wait for backend to process deletion
            await deleteFile(fileId);

            // 2. Refresh current folder data using appropriate endpoint
            const lastColumn = columns[columns.length - 1];
            if (lastColumn) {
                await handleFolderClick(
                    { id: lastColumn.id, name: lastColumn.name },
                    columns.length - 1
                );
            }

            toast.success("File deleted successfully!");
        } catch (error) {
            console.error("Delete file error:", error);
            toast.error("Failed to delete file. Please try again.");
        } finally {
            setIsProcessing(false);
            setLoader(false);
        }
    };

    // Enhanced deleteFolderHandler with proper sequencing
    const deleteFolderHandler = async (folderId, folderName) => {
        if (isProcessing) return;

        const result = await Swal.fire({
            title: `Do you want to delete folder "${folderName}"?`,
            showDenyButton: false,
            showCancelButton: true,
            confirmButtonText: "Delete",
            confirmButtonColor: "#da292e",
        });

        if (!result.isConfirmed) return;

        setIsProcessing(true);
        setLoader(true);

        try {
            const url = `/api/document/folder/${folderId}/delete`;
            const res = await del(url);

            if (res?.status === 200) {
                // Wait for backend to complete processing
                await new Promise((resolve) => setTimeout(resolve, 500));

                // Refresh parent folder using appropriate endpoint
                const parentColumnIndex = columns.length - 1;
                if (parentColumnIndex >= 0) {
                    const parentColumn = columns[parentColumnIndex];
                    await handleFolderClick(
                        { id: parentColumn.id, name: parentColumn.name },
                        parentColumnIndex
                    );
                }

                toast.success(`${folderName} has been deleted successfully`);
            } else {
                throw new Error("Failed to delete folder");
            }
        } catch (e) {
            console.error("Delete folder error:", e);
            toast.error("Failed to delete folder. Please try again!");
        } finally {
            setIsProcessing(false);
            setLoader(false);
        }
    };

    // Enhanced updateFolderName with proper sequencing
    const updateFolderName = async (folderId, currentName) => {
        if (isProcessing) return;

        setIsProcessing(true);

        try {
            const { value: newName } = await Swal.fire({
                title: "Update Folder Name",
                input: "text",
                inputAttributes: {
                    autocapitalize: "off",
                },
                inputValue: currentName || "",
                showCancelButton: true,
                confirmButtonText: "Update",
                showLoaderOnConfirm: true,
                preConfirm: async (newName) => {
                    if (!newName) {
                        Swal.showValidationMessage("Folder name is required");
                        return false;
                    }

                    try {
                        const url = `/api/document/folder/${folderId}/manage`;
                        const response = await put(url, {
                            folderName: newName,
                        });

                        if (response?.status !== 200) {
                            throw new Error("Failed to update folder name");
                        }

                        return newName;
                    } catch (error) {
                        Swal.showValidationMessage(`Request failed: ${error}`);
                        return false;
                    }
                },
                allowOutsideClick: () => !Swal.isLoading(),
            });

            if (newName) {
                setLoader(true);

                // Wait for backend to process the update
                await new Promise((resolve) => setTimeout(resolve, 500));

                // Refresh current folder to show updated name using appropriate endpoint
                const lastColumn = columns[columns.length - 1];
                if (lastColumn) {
                    await handleFolderClick(
                        { id: lastColumn.id, name: newName },
                        columns.length - 1
                    );
                }

                toast.success(`Folder renamed to ${newName}`);
            }
        } catch (error) {
            console.error("Update folder name error:", error);
            toast.error("Failed to update folder name. Please try again!");
        } finally {
            setIsProcessing(false);
            setLoader(false);
        }
    };

    return (
        <>
            <Header />
            <SidebarNew />

            {/* All Modals */}
            {isCreateFolderModalOpen && (
                <CreateFolder
                    showFolderModal={isCreateFolderModalOpen}
                    setShowFolderModal={setIsCreateFolderModalOpen}
                    folderId={columns.length > 0 ? columns[columns.length - 1]?.id : null}
                    folder2={currentFolderData}
                    siteId={siteSelectedForGlobal?.siteId}
                    refresh={async () => {
                        if (columns.length > 0) {
                            const lastColumn = columns[columns.length - 1];
                            if (lastColumn) {
                                await handleFolderClick(
                                    { id: lastColumn.id, name: lastColumn.name },
                                    columns.length - 1
                                );
                            }
                        } else {
                            await loadRoot();
                        }
                    }}
                />
            )}

            {isCreateFileModalOpen && (
                <CreateFiles
                    showModal={isCreateFileModalOpen}
                    setShowModal={setIsCreateFileModalOpen}
                    folderData={currentFolder}
                    uploaderUserId={loggedInUserData?.id}
                    reviewerUserId={loggedInUserData?.id}
                    refresh={async () => {
                        await new Promise((resolve) => setTimeout(resolve, 300));
                        const lastColumn = columns[columns.length - 1];
                        if (lastColumn) {
                            await handleFolderClick(
                                { id: lastColumn.id, name: lastColumn.name },
                                columns.length - 1
                            );
                        }
                    }}
                />
            )}

            {isBulkUploadModalOpen && (
                <BulkUpload
                    bulkUploadModal={isBulkUploadModalOpen}
                    setBulkUploadModal={setIsBulkUploadModalOpen}
                    folder={currentFolder}
                    folderfiles={currentFolder.files || []}
                    refresh={async () => {
                        await new Promise((resolve) => setTimeout(resolve, 500));
                        const lastColumn = columns[columns.length - 1];
                        if (lastColumn) {
                            await handleFolderClick(
                                { id: lastColumn.id, name: lastColumn.name },
                                columns.length - 1
                            );
                        }
                    }}
                />
            )}

            {isVersionHistoryOpen && (
                <VersionHistory
                    versionHistory={isVersionHistoryOpen}
                    setVersionHistory={setIsVersionHistoryOpen}
                    isVersionModeEdit={isVersionModeEdit}
                    fileId={fileId}
                    refresh={async () => {
                        const lastColumn = columns[columns.length - 1];
                        if (lastColumn) {
                            await handleFolderClick(
                                { id: lastColumn.id, name: lastColumn.name },
                                columns.length - 1
                            );
                        }
                    }}
                />
            )}

            {isCopyModalOpen && (
                <CopyModal
                    showCopyModal={isCopyModalOpen}
                    setShowCopyModal={setIsCopyModalOpen}
                    selectedFileForCopy={selectedFile}
                    refresh={async () => {
                        const lastColumn = columns[columns.length - 1];
                        if (lastColumn) {
                            await handleFolderClick(
                                { id: lastColumn.id, name: lastColumn.name },
                                columns.length - 1
                            );
                        }
                    }}
                />
            )}

            {isMoveModalOpen && (
                <MoveModal
                    showMoveModal={isMoveModalOpen}
                    setShowMoveModal={setIsMoveModalOpen}
                    selectedFileForCopy={selectedFile}
                    refresh={async () => {
                        const lastColumn = columns[columns.length - 1];
                        if (lastColumn) {
                            await handleFolderClick(
                                { id: lastColumn.id, name: lastColumn.name },
                                columns.length - 1
                            );
                        }
                    }}
                />
            )}

            {isEditDocumentModalOpen && (
                <EditDocument
                    showEditDocumentModal={isEditDocumentModalOpen}
                    setEditDocumentModal={setIsEditDocumentModalOpen}
                    selectedFile={selectedFile}
                    refresh={async () => {
                        const lastColumn = columns[columns.length - 1];
                        if (lastColumn) {
                            await handleFolderClick(
                                { id: lastColumn.id, name: lastColumn.name },
                                columns.length - 1
                            );
                        }
                    }}
                />
            )}

            <div className="container-fluid pad-side">
                <BreadCrumHeader header={"Document Management"} page={"Documents"} />

                {/* Breadcrumbs */}
                <Breadcrumbs
                    separator={<NavigateNextIcon fontSize="small" />}
                    aria-label="breadcrumb"
                >
                    {columns.map((column, index) => (
                        <Link
                            key={column.id}
                            underline="hover"
                            color={index === columns.length - 1 ? "text.primary" : "inherit"}
                            onClick={() => navigateToColumn(index)}
                            sx={{ cursor: "pointer", display: "flex", alignItems: "center" }}
                        >
                            <i
                                className={column.isParent ? "fas fa-home" : "fas fa-folder"}
                                style={{ color: "#384BD3", marginRight: "5px" }}
                            ></i>
                            {column.name}
                        </Link>
                    ))}
                </Breadcrumbs>

                <div className="row mt-4 mb-4">
                    <div className="col-md-6 col-sm-12 position-relative">
                        <DocumentSearch key={searchKey} siteId={siteId} disabled={isProcessing || !columns.length}
                            onReset={() => setMatchedId(null)} onLocate={showInFolder} />
                    </div>

                    {/* Action Buttons */}
                    {columns.length > 1 && !isManagerAdminLogin(loggedInUserData) && (
                        <div className="col-md-6 col-sm-12 text-end">
                            <Tooltip title="Go Back" arrow>
                                <ReplyIcon
                                    onClick={() => navigateToColumn(columns.length - 2)}
                                    style={{
                                        color: "#384BD3",
                                        cursor: "pointer",
                                        marginRight: "15px",
                                    }}
                                />
                            </Tooltip> </div>
                    )}
                    {columns.length > 1 && isManagerAdminLogin(loggedInUserData) && (
                        <div className="col-md-6 col-sm-12 text-end">
                            <Tooltip title="Go Back" arrow>
                                <ReplyIcon
                                    onClick={() => navigateToColumn(columns.length - 2)}
                                    style={{
                                        color: "#384BD3",
                                        cursor: "pointer",
                                        marginRight: "15px",
                                    }}
                                />
                            </Tooltip>

                            <Tooltip title="Create New Folder" arrow>
                                <CreateNewFolderIcon
                                    onClick={() => {
                                        setIsCreateFolderModalOpen(true);
                                        if (columns.length > 0) {
                                            const lastColumn = columns[columns.length - 1];
                                            setCurrentFolderData({
                                                id: lastColumn.id,
                                                name: lastColumn.name,
                                                ...currentFolderData,
                                            });
                                        }
                                    }}
                                    style={{
                                        color: "#384BD3",
                                        cursor: "pointer",
                                        marginRight: "15px",
                                    }}
                                />
                            </Tooltip>

                            <Tooltip title="Upload New File" arrow>
                                <NoteAddIcon
                                    onClick={() => setIsCreateFileModalOpen(true)}
                                    style={{
                                        color: "#384BD3",
                                        cursor: "pointer",
                                        marginRight: "15px",
                                    }}
                                />
                            </Tooltip>

                            <Tooltip title="Bulk Upload" arrow>
                                <FolderCopyIcon
                                    onClick={() => setIsBulkUploadModalOpen(true)}
                                    style={{ color: "#384BD3", cursor: "pointer" }}
                                />
                            </Tooltip>
                        </div>
                    )}
                </div>

                {/* Finder-Style Column View */}
                <div className="row">
                    <div className="col-md-12">
                        <div
                            className="finder-container"
                            style={{
                                display: "flex",
                                overflowX: "auto",
                                background: "#f8f8f8",
                                border: "1px solid #ddd",
                                borderRadius: "8px",
                                height: "60vh",
                                padding: "10px",
                            }}
                        >
                            {columns.map((column, colIdx) => (
                                <div
                                    key={column.id}
                                    className="finder-column"
                                    style={{
                                        minWidth: "300px",
                                        marginRight: "10px",
                                        background: "#fff",
                                        borderRight: "1px solid #ccc",
                                        padding: "10px",
                                        overflowY: "auto",
                                    }}
                                >
                                    <h6 className="mb-3 d-flex align-items-center">
                                        <i
                                            className={
                                                column.isParent
                                                    ? "fas fa-home me-2"
                                                    : "fas fa-folder-open me-2"
                                            }
                                            style={{ color: "#384BD3" }}
                                        ></i>
                                        {column.name}
                                        {colIdx === columns.length - 1 &&
                                            column.id !== "root" &&
                                            isAdminLogin(loggedInUserData) && (
                                                <Tooltip title="Edit Folder Name" arrow>
                                                    <Edit
                                                        onClick={() =>
                                                            updateFolderName(column.id, column.name)
                                                        }
                                                        style={{
                                                            color: "#384BD3",
                                                            cursor: "pointer",
                                                            marginLeft: "10px",
                                                            fontSize: "18px",
                                                        }}
                                                    />
                                                </Tooltip>
                                            )}
                                    </h6>

                                    {/* Folders List */}
                                    {column.data.length > 0 && (
                                        <div className="mb-3">
                                            <h6 className="text-muted small mb-2">Folders</h6>
                                            {column.data.map((folder) => (
                                                <div
                                                    key={folder.id}
                                                    className={`finder-item d-flex justify-content-between align-items-center ${sameId(columns[colIdx + 1]?.id, folder.id) ? 'bg-warning' : folder.fileCount === 0 ? 'bg-light' : 'bg-white'} ${folder.fileCount === 0 ? 'text-muted' : ''}`}
                                                    role="button"
                                                    onClick={() => {
                                                        handleFolderClick(folder, colIdx, true);
                                                    }}
                                                    style={{
                                                        padding: "8px",
                                                        cursor: "pointer",
                                                        borderRadius: "4px",
                                                        marginBottom: "5px",
                                                        backgroundColor: "#f8f9fa",
                                                    }}
                                                >
                                                    <div className="d-flex align-items-center">
                                                        {/* <i
                              className="fas fa-folder fa-lg"
                              style={{ color: "#384BD3", marginRight: "10px" }}
                            ></i> */}
                                                        <span className="fa-stack fa-1x">
                              <i
                                  className={`fas fa-folder fa-stack-1x`}
                                  style={{ color: "#384BD3" }}
                              ></i>
                                                            {folder?.sharedFolder && (
                                                                <i
                                                                    className="fas fa-users fa-stack-1x"
                                                                    style={{
                                                                        color: "white",
                                                                        fontSize: "0.4em",
                                                                        left: "2px",
                                                                        top: "2px",
                                                                    }}
                                                                ></i>
                                                            )}
                            </span>
                                                        <span>
                              {folder.name}
                                                            {/* <span className="ms-2 badge bg-secondary">
                                {folder.fileCount}
                              </span> */}
                            </span>
                                                    </div>

                                                    {isAdminLogin(loggedInUserData) &&
                                                        column.id !== "root" && folder.siteId > 0 && (
                                                            <Tooltip title="Delete Folder" arrow>
                                                                <DeleteIcon
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        deleteFolderHandler(folder.id, folder.name);
                                                                    }}
                                                                    style={{
                                                                        color: "#da292e",
                                                                        cursor: "pointer",
                                                                        fontSize: "18px",
                                                                    }}
                                                                />
                                                            </Tooltip>
                                                        )}
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Files List (only in the last column) */}
                                    {colIdx === columns.length - 1 &&
                                        column.files?.length > 0 && (
                                            <div className="mt-3">
                                                <h6 className="text-muted small mb-2">Files</h6>
                                                {[...column.files].sort((a, b) => (a.name || "").localeCompare(b.name || "")).map((file) => (
                                                    <div
                                                        key={file.id}
                                                        ref={sameId(matchedId, file.id) ? matchedRow : null}
                                                        className={`finder-item d-flex flex-wrap justify-content-between align-items-center ${sameId(matchedId, file.id) ? "site-doc-match" : "bg-white"}`}
                                                        style={{
                                                            padding: "8px",
                                                            borderRadius: "4px",
                                                            marginBottom: "5px",
                                                            backgroundColor: "#f8f9fa",
                                                        }}
                                                    >
                                                        {/* The name takes at least 10rem; in a narrow column the action icons
                                                            wrap below it instead of squeezing it to one letter per line. */}
                                                        <div className="d-flex align-items-center" style={{ minWidth: 0, marginRight: "8px", flex: "1 1 10rem" }}>
                                                            <i
                                                                className="fas fa-file-alt fa-lg"
                                                                style={{ color: "#666", marginRight: "10px" }}
                                                            ></i>
                                                            <DocumentLinks file={file} />
                                                        </div>

                                                        {isManagerAdminLogin(loggedInUserData) && (
                                                            <div className="d-flex">
                                                                <Tooltip title="Version History" arrow>
                                                                    <HistoryIcon
                                                                        onClick={() => {
                                                                            setIsVersionModeEdit(false);
                                                                            setIsVersionHistoryOpen(true);
                                                                            setFileId(file.id);
                                                                        }}
                                                                        style={{
                                                                            color: "#384BD3",
                                                                            cursor: "pointer",
                                                                            marginRight: "10px",
                                                                            fontSize: "18px",
                                                                        }}
                                                                    />
                                                                </Tooltip>

                                                                <Tooltip title="Replace with new version" arrow>
                                                                    <RestorePageIcon
                                                                        onClick={() => {
                                                                            setIsVersionModeEdit(true);
                                                                            setIsVersionHistoryOpen(true);
                                                                            setFileId(file.id);
                                                                        }}
                                                                        style={{
                                                                            color: "#384BD3",
                                                                            cursor: "pointer",
                                                                            marginRight: "10px",
                                                                            fontSize: "18px",
                                                                        }}
                                                                    />
                                                                </Tooltip>

                                                                <Tooltip title="Copy" arrow>
                                                                    <CopyAll
                                                                        onClick={() => {
                                                                            setSelectedFile(file);
                                                                            setIsCopyModalOpen(true);
                                                                        }}
                                                                        style={{
                                                                            color: "#384BD3",
                                                                            cursor: "pointer",
                                                                            marginRight: "10px",
                                                                            fontSize: "18px",
                                                                        }}
                                                                    />
                                                                </Tooltip>

                                                                <Tooltip title="Move" arrow>
                                                                    <MoveDown
                                                                        onClick={() => {
                                                                            setSelectedFile(file);
                                                                            setIsMoveModalOpen(true);
                                                                        }}
                                                                        style={{
                                                                            color: "#384BD3",
                                                                            cursor: "pointer",
                                                                            marginRight: "10px",
                                                                            fontSize: "18px",
                                                                        }}
                                                                    />
                                                                </Tooltip>

                                                                <Tooltip title="Edit" arrow>
                                                                    <Edit
                                                                        onClick={() => {
                                                                            setSelectedFile(file);
                                                                            setIsEditDocumentModalOpen(true);
                                                                        }}
                                                                        style={{
                                                                            color: "#384BD3",
                                                                            cursor: "pointer",
                                                                            marginRight: "10px",
                                                                            fontSize: "18px",
                                                                        }}
                                                                    />
                                                                </Tooltip>

                                                                <Tooltip title="Delete" arrow>
                                                                    <DeleteIcon
                                                                        onClick={() => deleteFileHandler(file.id)}
                                                                        style={{
                                                                            color: "#da292e",
                                                                            cursor: "pointer",
                                                                            fontSize: "18px",
                                                                        }}
                                                                    />
                                                                </Tooltip>
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    {/* Empty state */}
                                    {column.data.length === 0 && column.files?.length === 0 && (
                                        <p className="text-muted">This folder is empty</p>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};

const mapStateToProps = (state) => ({
    siteSelectedForGlobal: state.site.siteSelectedForGlobal,
    loggedInUserData: state.site.loggedInUserData,
});

export default connect(mapStateToProps, {
    deleteFile,
    setLoader,
})(props => <Document key={props.siteSelectedForGlobal?.siteId} {...props} />);