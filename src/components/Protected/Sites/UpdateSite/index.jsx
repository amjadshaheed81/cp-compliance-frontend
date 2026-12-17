import PostcodeLookup from "../../../common/PostcodeLookup/PostcodeLookup";
import React, { Fragment, useEffect, useState } from "react";
import { connect } from "react-redux";
import { useForm } from "react-hook-form";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import {
  updateSiteDetail,
  updateSiteImage,
  deleteSiteImage,
  getSiteById,
  getSiteDetailsById,
  setLoader,
} from "../../../../store/thunk/site";
import { InputError } from "../../../common/InputError";
import "./../AddSite/AddSite.css";
import { Validation } from "../../../../Constant/Validation";
import userDefault from "../../../../images/user-default.png";
import GoogleMap from "./GoogleMap";
import LocalDetails from "./LocalDetails";
import KeyContacts from "./KeyContacts";
import BusinessIcon from "@mui/icons-material/Business";
import { toast } from "react-toastify";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SiteArea } from "../../../../Constant/SiteArea";
import { isManagerAdminLogin } from "../../../../utils/isManagerAdminLogin";
import { getPlatformWorkspace } from "../../../../utils/platformWorkspace";

const UpdateSite = ({
  getSiteById,
  updateSite,
  updateSiteDetail,
  updateSiteImage,
  updateSiteImageSuccess,
  deleteSiteImage,
  getSiteDetailsById,
  setLoader,
  loggedInUserData,
}) => {
  const navigate = useNavigate();
  const defaultValues = {
    address1: "",
    address2: "",
    area: "",
    city: "",
    country: "",
    mapViewUrl: "",
    postCode: "",
    siteName: "",
    streetViewURL: "",
  };
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    getValues,
    setValue,
    watch,
  } = useForm({
    defaultValues,
  });
  const values = watch();
  const [searchParams] = useSearchParams();
  const paramSiteId = searchParams.get("siteId");
  const paramViewMode = searchParams.get("isViewMode");
  const isViewMode = updateSite?.isViewMode;
  useEffect(() => {
    setLoader(true);
    if (loggedInUserData?.accountScope === "PLATFORM") {
      getSiteDetailsById(paramSiteId || getPlatformWorkspace()?.selectedSite?.siteId, paramViewMode === "view");
      return;
    }
    // The site in the link wins: the stored site is only the last one opened, which may be a
    // different site from the one now selected.
    if (updateSite?.siteId && (!paramSiteId || String(paramSiteId) === String(updateSite.siteId))) {
      getSiteDetailsById(updateSite?.siteId, isViewMode);
    } else {
      getSiteDetailsById(paramSiteId, paramViewMode === "edit" ? true : false);
    }
  }, []);
  useEffect(() => {
    if (updateSite) {
      reset(updateSite);
    }
  }, [updateSite, reset]);
  const submitSite = (data) => {
    setLoader(true);
    updateSiteDetail(data);
    reset(data);
  };
  const handleFileSelect = async (event) => {
    const fileSizeLimit = 10 * 1024 * 1024;
    if (event?.target?.files[0]?.size > fileSizeLimit) {
      toast.error("File size cannot exceed 10MB");
      return;
    } 
    setLoader(true);
    let siteId = updateSite?.siteId;
    const res = await updateSiteImage(event, siteId);
    setValue("siteImage", "");
  };
  const handleDeleteSiteImage = async (event) => {
    setLoader(true);
    let siteId = updateSite?.siteId;
    try {
      const res = await deleteSiteImage(siteId);
      if (res === "Success") {
        toast.success("Site image has been deleted successfully.");
        getSiteById(siteId);
        window.location.reload();
      } else {
        setLoader(false);
        toast.error(
          "Something went wrong while deleting site image. Please try again."
        );
      }
    } catch (e) {
      const res = await deleteSiteImage(siteId);
      if (res === "Success") {
        toast.success("Site image has been deleted successfully.");
        getSiteById(siteId);
      } else {
        setLoader(false);
        toast.error(
          "Something went wrong while deleting site image. Please try again."
        );
      }
    }
  };
  return (
    <Fragment>

      <div className="">
        {/* <Header /> */}
        <div className="container-fluid">
          {/* <BreadCrumHeader header={"Update Site"} page={"Update Site"} /> */}
          {/* row start*/}
          <div className="row p-2" style={{ backgroundColor: "white" }}>
            <div className="col-md-8">
              <div className="row bg-white" style={{ height: "auto" }}>
                <p className="pt-2 pb-2 border-bottom">Property Detail</p>
                <form className="p-2" onSubmit={handleSubmit(submitSite)}>
                  <div className="row">
                    <div className="col-md-12">
                      <div className="input-group mb-3">
                        <span className="input-group-text" id="basic-addon1">
                          <BusinessIcon />
                        </span>
                        <input
                          type="text"
autoComplete="off"
          readOnly
          onFocus={(e) => e.target.removeAttribute("readonly")}
                          name="siteName"
                          className="form-control"
                          id="siteName"
                          disabled={isViewMode}
                          {...register("siteName", {
                            required: {
                              value: true,
                              message: `${Validation.REQUIRED} site name`,
                            },
                          })}
                        />
                        {errors?.siteName && (
                          <InputError
                            message={errors?.siteName?.message}
                            key={errors?.siteName?.message}
                          />
                        )}
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="mb-3">
                        <label htmlFor="address1" className="form-label">
                          Address Line 1
                        </label>
                        <input
                          type="text"
autoComplete="off"
          readOnly
          onFocus={(e) => e.target.removeAttribute("readonly")}
                          name="address1"
                          className="form-control"
                          id="address1"
                          disabled={isViewMode}
                          {...register("address1", {
                            required: {
                              value: true,
                              message: `${Validation.REQUIRED} addess on line 1`,
                            },
                          })}
                        />
                        {errors?.address1 && (
                          <InputError
                            message={errors?.address1?.message}
                            key={errors?.address1?.message}
                          />
                        )}
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="mb-3">
                        <label htmlFor="address2" className="form-label">
                          Address Line 2
                        </label>
                        <input
                          type="text"
autoComplete="off"
          readOnly
          onFocus={(e) => e.target.removeAttribute("readonly")}
                          name="address2"
                          className="form-control"
                          id="address2"
                          disabled={isViewMode}
                          {...register("address2")}
                        />
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="mb-3">
                        <label htmlFor="city" className="form-label">
                          City
                        </label>
                        <input
                          type="text"
autoComplete="off"
          readOnly
          onFocus={(e) => e.target.removeAttribute("readonly")}
                          name="city"
                          className="form-control"
                          id="city"
                          disabled={isViewMode}
                          {...register("city", {
                            required: {
                              value: true,
                              message: `${Validation.REQUIRED} city`,
                            },
                          })}
                        />
                        {errors?.city && (
                          <InputError
                            message={errors?.city?.message}
                            key={errors?.city?.message}
                          />
                        )}
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="mb-3">
                        <label htmlFor="area" className="form-label">
                          Area
                        </label>
                        <select
                          name="area"
                          className="contact-input form-control form-select"
                          id="area"
                          disabled={isViewMode}
                          {...register("area", {
                            required: {
                              value: true,
                              message: `${Validation.REQUIRED} your area`,
                            },
                          })}
                        >
                          <option value="">Select</option>
                          {SiteArea?.map((itm)=> <option value={itm}>{itm}</option>)}
                        </select>
                        {errors?.area && (
                          <InputError
                            message={errors?.area?.message}
                            key={errors?.area?.message}
                          />
                        )}
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="mb-3">
                        <PostcodeLookup register={register} getValues={getValues} setValue={setValue} error={errors?.postCode} disabled={isViewMode} />
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="mb-3">
                        <label htmlFor="country" className="form-label">
                          Country
                        </label>
                        <input
                          type="text"
autoComplete="off"
          readOnly
          onFocus={(e) => e.target.removeAttribute("readonly")}
                          name="country"
                          className="form-control"
                          id="country"
                          disabled={isViewMode}
                          {...register("country", {
                            required: {
                              value: true,
                              message: `${Validation.REQUIRED} country`,
                            },
                          })}
                        />
                        {errors?.country && (
                          <InputError
                            message={errors?.country?.message}
                            key={errors?.country?.message}
                          />
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
autoComplete="off"
          readOnly
          onFocus={(e) => e.target.removeAttribute("readonly")}
                      name="mapViewUrl"
                      className="form-control"
                      id="mapViewUrl"
                      style={{ display: "none" }}
                      {...register("mapViewUrl")}
                    />
                    <input
                      type="text"
autoComplete="off"
          readOnly
          onFocus={(e) => e.target.removeAttribute("readonly")}
                      name="streetViewUrl"
                      className="form-control"
                      id="streetViewUrl"
                      style={{ display: "none" }}
                      {...register("streetViewUrl")}
                    />
                    <div
                      className="col-md-12"
                      style={{
                        display: isViewMode ? "none" : "block",
                      }}
                    >
                      <div className="float-end">
                        <button
                          type="button"
                          className="btn btn-light mb-3 mr-4"
                          onClick={() => {
                            navigate("/sites")
                          }}
                        >
                          Cancel
                        </button>
                        &nbsp; &nbsp;
                        <button
                          disabled={isViewMode || !isManagerAdminLogin(loggedInUserData)}
                          type="submit"
                          className="btn btn-primary mb-3 mr-4"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              </div>
            </div>
            <div className="col-md-4">
              <div className="pic-medium pic-circle text-center">
                <img
                  className="img img-responsive"
                  height="140px"
                  width="220px"
                  src={
                    updateSiteImageSuccess
                      ? updateSiteImageSuccess?.data?.url
                      : updateSite?.siteImageUrl
                      ? updateSite?.siteImageUrl
                      : userDefault
                  }
                  alt="Site Image"
                />
                <div
                  style={{
                    display: updateSiteImageSuccess
                      ? "block"
                      : "block"
                      ? updateSite?.siteImageUrl
                      : "none",
                  }}
                >
                  <button
                    style={{display: isManagerAdminLogin(loggedInUserData) ? "" : "none"}}
                    className="btn btn-sm btn-primary mt-2 mb-2"
                    onClick={handleDeleteSiteImage}
                  >
                    Delete
                  </button>
                </div>
              </div>
              <div
                className="uploading-outer"
                style={{
                  backgroundColor: "#f1f5f9",
                  display: isViewMode ? "none" : "block",
                }}
              >
                <div className="uploadPhotoButton text-center">
                  <FileUploadOutlinedIcon
                    style={{
                      color: "blue",
                      position: "relative",
                      left: "50%",
                      transform: "translate(-25%, 0)",
                    }}
                  />
                  <input
                    {...register("siteImage")}
                    disabled={isViewMode}
                    className="uploadButton-input mt-4"
                    type="file"
                    name="siteImage"
                    accept="image/*, application/pdf"
                    id="siteImage"
                    onChange={handleFileSelect}
                  />
                  <label
                    htmlFor="siteImage"
                    className="text-primary cursor mt-4"
                  >
                    Click to upload your site image
                  </label>
                  &nbsp;
                  <span>or drag and drop</span>
                  <p>
                    {/* SVG, PNG, JPG or GIF */}
                    <br />
                    (max 800 * 800 px) 10mb
                  </p>
                </div>
              </div>
              <div className="map mt-2">
                <GoogleMap
                  lat={values?.latitude}
                  long={values?.longitude}
                  postCode={values?.postCode}
                  streetViewURL={values?.streetViewUrl}
                />
              </div>
            </div>
          </div>
          {/* row end*/}
          <LocalDetails />
          <KeyContacts />
        </div>
      </div>
    </Fragment>
  );
};
const mapStateToProps = (state) => ({
  updateSite: state.site.updateSite,
  updateSiteImageSuccess: state.site.updateSiteImageSuccess,
  siteDetailsById: state.site.siteDetailsById,
  getAddresOnPostCodeSuccess: state.site.getAddresOnPostCodeSuccess,
  loggedInUserData: state.site.loggedInUserData,
});
export default connect(mapStateToProps, {
  updateSiteDetail,
  updateSiteImage,
  deleteSiteImage,
  getSiteById,
  getSiteDetailsById,
  setLoader,
})(UpdateSite);
