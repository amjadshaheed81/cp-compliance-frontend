import React, { Fragment, useState } from "react";
import { Button, Box } from "@mui/material";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import CircularProgress from "@mui/material/CircularProgress";
import DialogTitle from "@mui/material/DialogTitle";
import { connect } from "react-redux";
import moment from "moment";
import TagSites from "./TagSites";

const ViewUsers = ({ showViewModal, setShowViewModal, selectedUser }) => {
  const handleClose = () => setShowViewModal(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showSiteTagModal, setShowSiteTagModal] = useState(false);

  return (
    <React.Fragment>
      {showSiteTagModal && (
        <TagSites
          taggedSites={selectedUser?.taggedSites}
          showSiteTagModal={showSiteTagModal}
          setShowSiteTagModal={setShowSiteTagModal}
        />
      )}
      <Dialog
        open={showViewModal}
        onClose={handleClose}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            component: "form",
            onSubmit: (event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              const formJson = Object.fromEntries(formData.entries());
            },
          }
        }}
      >
        <DialogTitle>View User Details</DialogTitle>
        <DialogContent dividers>
          {isLoading && (
            <Box sx={{ display: "flex" }}>
              <CircularProgress />
            </Box>
          )}
          {!isLoading && (
            <Fragment>
              <ul className="list-group">
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Full Name
                  <span className="badge bg-primary rounded-pill">
                    {selectedUser?.name || "--"}
                  </span>
                </li>
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Email
                  <span className="badge bg-primary rounded-pill">
                    {selectedUser?.email || "--"}
                  </span>
                </li>
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Site
                  {selectedUser?.taggedSites?.length > 3 && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-light text-primary"
                        onClick={() => {
                          setShowSiteTagModal(true);
                        }}
                      >
                        {selectedUser?.taggedSites?.length} Sites
                      </button>
                    </>
                  )}
                  {selectedUser?.taggedSites?.length < 4 &&
                    selectedUser?.taggedSites?.map((itm) => (
                      <span className="badge bg-primary">{itm?.name}</span>
                    ))}
                </li>
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Role
                  <span className="badge bg-primary rounded-pill">
                    {selectedUser?.role || "--"}
                  </span>
                </li>
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Creation Date
                  <span className="badge bg-primary rounded-pill">
                    {selectedUser?.creationDate
                      ? moment(selectedUser?.creationDate).format("DD-MM-YYYY")
                      : "--"}
                  </span>
                </li>
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Type
                  <span className="badge bg-primary rounded-pill">
                    {selectedUser?.userType || "--"}
                  </span>
                </li>
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Company
                  <span className="badge bg-primary rounded-pill">
                    {selectedUser?.companyName || "--"}
                  </span>
                </li>
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Trade
                  <span className="badge bg-primary rounded-pill">
                    {selectedUser?.trade || "--"}
                  </span>
                </li>
                {selectedUser?.userType === "External" &&
                  selectedUser?.trade === "Gas Engineer" && (
                    <li className="list-group-item d-flex justify-content-between align-items-center">
                      Gas Safety Reg No.
                      <span className="badge bg-primary rounded-pill">
                        {selectedUser?.gasSafetyRegNo || "--"}
                      </span>
                    </li>
                  )}
                <li className="list-group-item d-flex justify-content-between align-items-center">
                  Status
                  <span className="badge bg-primary rounded-pill">
                    {selectedUser?.status || "--"}
                  </span>
                </li>
              </ul>
            </Fragment>
          )}
        </DialogContent>
        {!isLoading && (
          <DialogActions>
            <Button onClick={handleClose}>Close</Button>
          </DialogActions>
        )}
      </Dialog>
    </React.Fragment>
  );
};

const mapStateToProps = () => ({});
export default connect(mapStateToProps, {})(ViewUsers);
