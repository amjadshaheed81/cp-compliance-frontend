import React, { useState } from "react";
import { Button, Modal, Typography, Box, FormControlLabel, Checkbox } from "@mui/material";
import { useForm } from "react-hook-form";
import TextField from '@mui/material/TextField';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import CircularProgress from '@mui/material/CircularProgress';
import DialogTitle from '@mui/material/DialogTitle';
import { toast } from 'react-toastify';
import { post } from '../../../../api'
import {
  createDocumentFolder,
  uploadDocumentFile,
} from "../../../../store/thunk/site";
import { connect } from "react-redux";
import { isAdminLogin } from "../../../../utils/isManagerAdminLogin";

const CreateParentFolder = ({
  showFolderModal,
  setShowFolderModal,
  refresh,
  siteSelectedForGlobal,
  loggedInUserData
}) => {
  const handleOpen = () => setShowFolderModal(true);
  const handleClose = () => setShowFolderModal(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm();

  const submitFolder = async (data) => {
    setIsLoading(true);
    try {
      post("/api/document/admin-folder", {
        ...data,
        sharedFolder: isShared
      }).then((res)=>{
        setIsLoading(false);
        handleClose();
        refresh();
        toast.success("Folder added successfully");
      }
      ).catch(err => {
        console.log(err?.response?.data)
        if(err?.response?.data?.message === "Folder exists") {
          toast.error("Folder with same name already exists");
        } else {
          toast.error("Failed to create folder");
        }
        setIsLoading(false);
        
        //handleClose();
        //refresh();
        //toast.success("Folder added successfully");
      });
     
    } catch (error) {
      setIsLoading(false);
      toast.error("Failed to create folder");
    }
  };

  const style = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: 500,
    bgcolor: 'background.paper',
    boxShadow: 24,
    p: 4,
  };

  return (
    <React.Fragment>
      <Dialog
        open={showFolderModal}
        onClose={handleClose}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            component: 'form',
            onSubmit: handleSubmit((data) => {
              submitFolder(data);
            }),
          }
        }}
      >
        <DialogTitle>Create New Folder</DialogTitle>
        <DialogContent dividers>
          {isLoading && <Box sx={{ display: 'flex' }}>
            <CircularProgress />
          </Box>}
          {!isLoading && (
            <Box component="div" sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                fullWidth
                label="Folder Name"
                variant="outlined"
                {...register("folderName", {
                  required: "Please enter folder name.",
                  minLength: {
                    value: 3,
                    message: "Folder name should be at least 3 characters."
                  }
                })}
                error={!!errors.folderName}
                helperText={errors.folderName ? errors.folderName.message : ''}
              />
              
              <FormControlLabel
                control={
                  <Checkbox 
                    checked={isShared}
                    onChange={(e) => setIsShared(e.target.checked)}
                  />
                }
                label="Default Folder (Files uploaded in this folder will be visible to all sites)" 
              />
            </Box>
          )}
        </DialogContent>
        {!isLoading && (
          <DialogActions>
            <Button onClick={handleClose}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogActions>
        )}
      </Dialog>
    </React.Fragment>
  );
};

const mapStateToProps = (state) => ({
  success: state.site.success,
  error: state.site.error,
  siteSelectedForGlobal: state.site.siteSelectedForGlobal,
  loggedInUserData: state.site.loggedInUserData,
});
export default connect(mapStateToProps, {
  uploadDocumentFile,
})(CreateParentFolder);