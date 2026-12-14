import React, { useEffect, useRef, useState, useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import CreateNewFolderIcon from "@mui/icons-material/CreateNewFolder";
import FolderCopyIcon from "@mui/icons-material/FolderCopy";
import NoteAddIcon from "@mui/icons-material/NoteAdd";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';

import moment from "moment";
import ReplyIcon from "@mui/icons-material/Reply";
import DeleteIcon from "@mui/icons-material/Delete";
import HistoryIcon from "@mui/icons-material/History";
import RestorePageIcon from "@mui/icons-material/RestorePage";
import CopyAll from "@mui/icons-material/CopyAll";
import MoveDown from "@mui/icons-material/MoveDown";
import Edit from "@mui/icons-material/Edit";

import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import {
  deleteFile,
} from "../../../../store/thunk/site";
import { toast } from "react-toastify";
import { connect } from "react-redux";
import Header from "../../../common/Header/Header";
import SidebarNew from "../../../common/Sidebar/SidebarNew";
import BreadCrumHeader from "../../../common/BreadCrumHeader/BreadCrumHeader";
import CreateFiles from "./CreateFiles";
import BulkUpload from "./BulkUpload";
import VersionHistory from "./VersionHistory";
import CreateFolder from "./CreateFolder";
import { del, get, put } from "../../../../api";
import Swal from "sweetalert2";
import { Tooltip } from "@mui/material";
import { isAdminLogin, isManagerAdminLogin } from "../../../../utils/isManagerAdminLogin";
import DocumentLinks from "./DocumentLinks";
import DocumentSearch, { sameId, useMatchedRow } from "./DocumentSearch";
import CopyModal from "./CopyModal";
import MoveModal from "./MoveModal";
import EditDocument from "./EditDocument";

const SubFolder = ({
  deleteFile,
  siteSelectedForGlobal,
  loggedInUserData,
}) => {
  const [searchParams] = useSearchParams();

  const folderId = searchParams.get("id");
  const [showModal, setShowModal] = useState(false);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const navigate = useNavigate();
  const [bulkUploadModal, setBulkUploadModal] = useState(false);
  const [versionHistory, setVersionHistory] = useState(false);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [showEditDocumentModal, setEditDocumentModal] = useState(false);
  const [isVersionModeEdit, setIsVersionModeEdit] = useState(false);
  const [folderId2, setFolderId2] = useState();

  const [folderData, setfolder] = useState();
  const [fileId, setFileId] = useState();
  const [previousFolderId, setPreviousFolderId] = useState([]);
  const [selectedFileForCopy, setSelectedFileForCopy] = useState();
  const siteId = siteSelectedForGlobal?.siteId;
  const [subfolderFiles, setSubfolderFiles] = useState(null);
  const [matchedId, setMatchedId] = useState(null);
  const matchedRow = useMatchedRow(matchedId);
  const sequence = useRef({ id: 0 }).current;
  const location = useLocation();

  const showInFolder = (file) => {
    if (!file.folderId || !file.id) throw new Error("Missing document");
    navigate("/subfolder/?id=" + encodeURIComponent(file.folderId), {
      state: { siteId, match: file.id },
    });
  };

  const navigate2 = () => {
    const previos = previousFolderId[previousFolderId?.length - 2];
    if (previos?.isParent === true || !previos) {
      navigate("/documents");
    } else {
      navigateToSubFolder(previos?.id);
    }
  };

  const refreshFolder = useCallback(async (match) => {
    const request = ++sequence.id;
    if (!folderId || !siteId) return;
    const folders = [];
    const seen = new Set();
    let id = folderId;
    try {
      while (id != null) {
        if (seen.has(String(id))) throw new Error("Invalid folder path");
        seen.add(String(id));
        const response = await get(`/api/document/parent/${encodeURIComponent(id)}/folders?siteId=${siteId}`);
        if (request !== sequence.id) return;
        const folder = response?.document;
        if (!sameId(folder?.id, id)) throw new Error("Folder unavailable");
        if (!folders.length) {
          setSubfolderFiles(response);
          const found = folder.files?.find(file => sameId(file.id, match));
          setMatchedId(found?.id);
          if (match && !found) toast.error("Document no longer in this folder. Please search again.");
        }
        folders.push({ id, name: folder.name, isParent: folder.parentFolderId == null,
          sharedFolder: folder.sharedFolder });
        id = folder.parentFolderId;
      }
      setPreviousFolderId(folders.reverse());
    } catch {
      if (request === sequence.id) toast.error("Could not load this folder. Please try again.");
    }
  }, [folderId, siteId, sequence]);

  useEffect(() => {
    refreshFolder(sameId(location.state?.siteId, siteId) ? location.state.match : null);
    return () => { sequence.id++; };
  }, [refreshFolder, siteId, location.state, sequence]);

  const deleteFile2 = async (id) => {
    Swal.fire({
      title: `Do you want to delete file ?`,
      showDenyButton: false,
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#da292e",
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteFile(id);
        refreshFolder();
        toast.success("File deleted succesfully!!");
      } else if (result.isDenied) {
        // Swal.fire("Changes are not saved", "", "info");
      }
    });
  };

  const navigateToSubFolder = (id) => {
    navigate(`/subfolder/?id=${id}`);
  };

  return (
    <>
      <Header />
      <SidebarNew />
      <div className="container-fluid pad-side">
        {versionHistory && (
          <VersionHistory
            versionHistory={versionHistory}
            isVersionModeEdit={isVersionModeEdit}
            setVersionHistory={setVersionHistory}
            //fileId={file?.id}
            fileId={fileId}
            refresh={() => {
              refreshFolder();
            }}
          />
        )}
        {showCopyModal && (
          <CopyModal
            showCopyModal={showCopyModal}
            setShowCopyModal={setShowCopyModal}
            selectedFileForCopy={selectedFileForCopy}
            refresh={() => {
              refreshFolder();
            }}
          />
        )}
        {showMoveModal && (
          <MoveModal
            showMoveModal={showMoveModal}
            setShowMoveModal={setShowMoveModal}
            selectedFileForCopy={selectedFileForCopy}
            refresh={() => {
              refreshFolder();
            }}
          />
        )}
        {showEditDocumentModal && (
          <EditDocument
            showEditDocumentModal={showEditDocumentModal}
            setEditDocumentModal={setEditDocumentModal}
            selectedFile={selectedFileForCopy}
            refresh={() => {
              refreshFolder();
            }}
          />
        )}
        {showFolderModal && (
          <CreateFolder
            showFolderModal={showFolderModal}
            setShowFolderModal={setShowFolderModal}
            //folderId={folder.id}
            folderId={folderId2}
            folder2={subfolderFiles?.document}
            refresh={() => {
              refreshFolder();
            }}
          />
        )}
        {showModal && (
          <CreateFiles
            folderfiles={
              subfolderFiles?.document?.files
                ? subfolderFiles?.document?.files
                : []
            }
            showModal={showModal}
            setShowModal={setShowModal}
            folderData={folderData}
            setFolder={setfolder}
            uploaderUserId={loggedInUserData?.id}
            reviewerUserId={loggedInUserData?.id}
            refresh={() => {
              refreshFolder();
            }}
          />
        )}
        {bulkUploadModal && (
          <BulkUpload
            folderfiles={
              subfolderFiles?.document?.files
                ? subfolderFiles?.document?.files
                : []
            }
            bulkUploadModal={bulkUploadModal}
            folder={folderData}
            setBulkUploadModal={setBulkUploadModal}
            refresh={() => {
              refreshFolder();
            }}
          />
        )}
        <BreadCrumHeader header={"Document Management"} page={"Documents"} />
        <Breadcrumbs
          separator={<NavigateNextIcon fontSize="small" />}
          aria-label="breadcrumb"
        >
          <Link
            underline="hover"
            key="1"
            color="inherit"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate("/documents");
            }}
          >
            <i style={{ color: "#384BD3" }} className="fas fa-folder fa-1x"></i>
            &nbsp; Documents
          </Link>
          {previousFolderId?.map((pr) => {
            return (
              <Link
                underline="hover"
                key="1"
                color="inherit"
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigateToSubFolder(pr.id);
                }}
              >
       
                <i
                  style={{ color: "#384BD3" }}
                  className="fas fa-folder fa-1x"
                ></i>
                &nbsp; {pr.name}

              </Link>
            );
          })}
        </Breadcrumbs>
        <div className="row mt-4 mb-4">
          <div className="col-md-6 col-sm-12">
            <DocumentSearch siteId={siteId} onReset={() => setMatchedId(null)} onLocate={showInFolder} />
          </div>
        </div>
        <div className="table-responsive w-100">
          <table className="table f-11">
            <thead className="table-dark">
              <tr>
                <th scope="col">Document Name</th>
                <th scope="col">Uploader</th>
                <th scope="col">Issue Date</th>
                <th scope="col">Expiry Date</th>
                <th scope="col">Source</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ backgroundColor: "#E3E3E3" }}>
                  <div>
                    <i
                      style={{ color: "#384BD3" }}
                      className="fas fa-folder fa-2x"
                    ></i>


                    <span className="p-3">
                      {subfolderFiles?.document?.name }
                    </span>
                  </div>
                </td>

                <td style={{ backgroundColor: "#E3E3E3" }}>--</td>
                <td style={{ backgroundColor: "#E3E3E3" }}>--</td>
                <td style={{ backgroundColor: "#E3E3E3" }}>--</td>
                <td style={{ backgroundColor: "#E3E3E3" }}>--</td>

                <td style={{ backgroundColor: "#E3E3E3" }}>
                  <Tooltip title={`Go Back`} arrow>
                    <ReplyIcon
                      onClick={() => navigate2()}
                      style={{ color: "384bd3", cursor: "pointer" }}
                    />
                  </Tooltip>
                  {isManagerAdminLogin(loggedInUserData) && (
                    <>
                      <Tooltip title={`Create New Foler`} arrow>
                        <CreateNewFolderIcon
                          onClick={() => {
                            setShowFolderModal(true);
                            setFolderId2(folderId);
                          }}
                          style={{ color: "384bd3", cursor: "pointer" }}
                        />
                      </Tooltip>
                      <Tooltip title={`Select or Upload New File`} arrow>
                        <NoteAddIcon
                          onClick={() => {
                            setShowModal(true);
                            setfolder(subfolderFiles?.document);
                          }}
                          style={{ color: "384bd3", cursor: "pointer" }}
                        />
                      </Tooltip>
                      <Tooltip title={`Bulk Upload`} arrow>
                        <FolderCopyIcon
                          onClick={() => {
                            setBulkUploadModal(true);
                            setfolder(subfolderFiles?.document);
                          }}
                          style={{ color: "384bd3", cursor: "pointer" }}
                        />
                      </Tooltip>
                    </>
                  )}
                </td>
              </tr>

              {subfolderFiles?.document?.childFolders?.map((folder, i) => {
                return (
                  <>
                    <tr style={{ backgroundColor: "red" }}>
                      <td>
                        <div>
                          &nbsp; &nbsp;
                          {!folder?.sharedFolder && <FolderOpenIcon
                            style={{ color: "#384BD3" }}
                            onClick={() => {
                              navigateToSubFolder(folder?.id);
                            }}
                          />}
                          {folder?.sharedFolder && <FolderSharedOutlinedIcon
                          style={{ color: "#384BD3" }}
                          onClick={() => {
                            navigateToSubFolder(folder?.id);
                          }}
                        />}
                          <span
                            className="p-3 cursor"
                            onClick={() => {
                              navigateToSubFolder(folder?.id);
                            }}
                          >
                            {folder?.name} <span style={{color: 'blue'}}>(Files : {folder?.fileCount})</span>
                          </span>
                        </div>
                      </td>
                      <td>--</td>
                      <td>--</td>
                      <td>--</td>
                      <td>--</td>
                      <td>
                        {isManagerAdminLogin(loggedInUserData) && (
                          <>
                            <Tooltip title={`Create New Folder`} arrow>
                              <CreateNewFolderIcon
                                onClick={() => {
                                  setShowFolderModal(true);
                                  setFolderId2(folder?.id);
                                }}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>

                            <Tooltip title={`Select or Upload New File`} arrow>
                              <NoteAddIcon
                                onClick={() => {
                                  setShowModal(true);
                                  setfolder(folder);
                                }}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>

                            <Tooltip title={`Bulk Upload`} arrow>
                              <FolderCopyIcon
                                onClick={() => {
                                  setBulkUploadModal(true);
                                  setfolder(folder);
                                }}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>
                            {isAdminLogin(loggedInUserData) && (
                              <>
                                <Tooltip title={`Delete Folder`} arrow>
                                  <DeleteIcon
                                    onClick={() => {
                                      Swal.fire({
                                        title: `Do you want to delete ${folder?.name}`,
                                        showDenyButton: false,
                                        showCancelButton: true,
                                        confirmButtonText: "Delete",
                                      }).then(async (result) => {
                                        if (result.isConfirmed) {
                                          try {
                                            const url = `/api/document/folder/${folder?.id}/delete`;
                                            const res = await del(url);
                                            if (res?.status === 200) {
                                              refreshFolder();
                                              toast.success(
                                                `${folder?.name} has been deleted successully`
                                              );
                                            } else {
                                              toast.error(
                                                "Something went wrong while deleting document. Please try again!"
                                              );
                                            }
                                          } catch (e) {
                                            toast.error(
                                              "Something went wrong while deleting document. Please try again!"
                                            );
                                          }
                                        } else if (result.isDenied) {
                                          // Swal.fire("Changes are not saved", "", "info");
                                        }
                                      });
                                    }}
                                    style={{ color: "red", cursor: "pointer" }}
                                  />
                                </Tooltip>
                                <Tooltip title={`Edit Folder Name`} arrow>
                                  <Edit
                                    onClick={() => {
                                      Swal.fire({
                                        title: "Update Folder Name",
                                        input: "text",
                                        inputAttributes: {
                                          autocapitalize: "off",
                                        },
                                        inputValue: folder?.name || "",
                                        showCancelButton: true,
                                        confirmButtonText: "Update",
                                        showLoaderOnConfirm: true,
                                        preConfirm: async (data) => {
                                          if (!data) {
                                            Swal.showValidationMessage(
                                              "Folder name is required"
                                            );
                                            return false; // Prevent further processing if input is empty
                                          }
                                          try {
                                            const url = `/api/document/folder/${folder?.id}/manage`;
                                            const response = await put(url, {
                                              folderName: data,
                                            });
                                            if (response?.status === 200) {
                                              toast.success(
                                                `${folder?.name} has been updated successully`
                                              );
                                              refreshFolder();
                                            } else {
                                              toast.error(
                                                "Something went wrong while updating document. Please try again!"
                                              );
                                            }
                                          } catch (error) {
                                            Swal.showValidationMessage(`
                                          Request failed: ${error}
                                        `);
                                          }
                                        },
                                        allowOutsideClick: () =>
                                          !Swal.isLoading(),
                                      });
                                    }}
                                    style={{
                                      color: "384bd3",
                                      cursor: "pointer",
                                    }}
                                  />
                                </Tooltip>
                              </>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  </>
                );
              })}
              {subfolderFiles?.document?.files?.map((file) => {
                return (
                  <React.Fragment key={file.id}>
                    <tr className={sameId(matchedId, file.id) ? "site-doc-match" : ""}
                        ref={sameId(matchedId, file.id) ? matchedRow : null}>
                      <td><DocumentLinks file={file} /></td>
                      <td>{file?.uploaderUserName}</td>
                      <td>
                        {file?.issueDate
                          ? moment(file?.issueDate).format("DD-MM-YYYY")
                          : "--"}
                      </td>
                      <td>
                        {file?.expiryDate
                          ? moment(file?.expiryDate).format("DD-MM-YYYY")
                          : "--"}
                      </td>
                      <td>{file?.source}</td>
                      <td>
                        {isManagerAdminLogin(loggedInUserData) && (
                          <>
                            <Tooltip title={`Replace with new version`} arrow>
                              <RestorePageIcon
                                onClick={() => {
                                  setIsVersionModeEdit(true);
                                  setVersionHistory(true);
                                  setFileId(file?.id);
                                }}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>
                            <Tooltip title={`Version History`} arrow>
                              <HistoryIcon
                                onClick={() => {
                                  setIsVersionModeEdit(false);
                                  setVersionHistory(true);
                                  setFileId(file?.id);
                                }}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>
                            <Tooltip title={`Delete File`} arrow>
                              <DeleteIcon
                                onClick={() => deleteFile2(file?.id)}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>
                            <Tooltip title={`Copy`} arrow>
                              <CopyAll
                                onClick={() => {
                                  setShowCopyModal(true);
                                  setSelectedFileForCopy(file);
                                }}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>
                            <Tooltip title={`Move`} arrow>
                              <MoveDown
                                onClick={() => {
                                  setShowMoveModal(true);
                                  setSelectedFileForCopy(file);
                                }}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>
                            <Tooltip title={`Edit`} arrow>
                              <Edit
                                onClick={() => {
                                  setEditDocumentModal(true);
                                  setSelectedFileForCopy(file);
                                }}
                                style={{ color: "384bd3", cursor: "pointer" }}
                              />
                            </Tooltip>
                          </>
                        )}
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

const mapStateToProps = (state) => ({
  loggedInUserData: state.site.loggedInUserData,
  siteSelectedForGlobal: state.site.siteSelectedForGlobal,
});
function ScopedSubFolder(props) {
  const location = useLocation();
  return <SubFolder key={String(props.siteSelectedForGlobal?.siteId) + ":" + location.key} {...props} />;
}

export default connect(mapStateToProps, {
  deleteFile,
})(ScopedSubFolder);
