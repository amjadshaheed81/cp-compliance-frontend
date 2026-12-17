import { fetchWorkspaceResource } from "../../../../api/workspace";
import React, { useState, useEffect } from "react";
import { connect, useSelector } from "react-redux";
import { toast } from "react-toastify";
import { post, put, get, uploadSiteCheckDoc, getSasToken } from "../../../../api";
import {
    getSiteAssets,
    getSiteById,
    getSiteDetailsById,
    getSites,
    getUsers,
} from "../../../../store/thunk/site";
import { Autocomplete, TextField } from "@mui/material";
import { formatDate } from "../../../../utils/dateFormat";
import InsertPhotoIcon from "@mui/icons-material/InsertPhoto";
import { v4 as uuidv4 } from 'uuid';
import pdfTemplate from './pdf/GasSafety.pdf';
import RiskScoreCard from "./RiskScoreCard";
import moment from "moment";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import SiteCheckEngineerSelector from "./shared/SiteCheckEngineerSelector";
import SiteCheckEngineerSignature from "./shared/SiteCheckEngineerSignature";
import useSiteCheckEngineers from "./shared/useSiteCheckEngineers";
import { getUkLocalDate, isCurrentUkInspectionDate, toJavaLocalDateTime, toJavaLocalDate } from "./shared/siteCheckDateUtils";
import SiteCheckDueSummary from "./shared/SiteCheckDueSummary";
import SiteCheckBackButton from "./shared/SiteCheckBackButton";
import { getSiteCheckErrorMessage } from "./shared/siteCheckErrorMessage";
import { calculateSiteCheckDueDate } from "../../../../utils/siteCheckRecurrence";
import { recordSpecializedInspectionHistory } from "./shared/specializedInspectionHistory";

const getBasePhotoUrl = (url) => {
    if (!url || typeof url !== "string") return "";
    return url.split("?")[0];
};

const getPhotoDisplayUrl = (url, token) => {
    const baseUrl = getBasePhotoUrl(url);
    if (!baseUrl) return "";
    return token ? `${baseUrl}?${token}` : baseUrl;
};

let PDFLib;

if (typeof window !== 'undefined') {
    import('pdf-lib').then((pdfLib) => {
        PDFLib = pdfLib;
    });
}

const fetchPdfTemplate = async () => {
    try {
        const response = await fetchWorkspaceResource(pdfTemplate);
        if (!response.ok) {
            throw new Error('Failed to load PDF template: ' + response.statusText);
        }
        const arrayBuffer = await response.arrayBuffer();
        return arrayBuffer;
    } catch (error) {
        console.error('Error loading PDF template:', error);
        throw new Error('Failed to load PDF template: ' + error.message);
    }
};

const GasSafetyRecord = ({
                             checkId,
                             subType,
                             category,
                             getSiteDetailsById,
                             siteDetailsById,
                             siteAssets,
                             getSiteAssets,
                             users,
                             getUsers,
                             siteSelectedForGlobal,
                             loggedInUserData,
                             siteCheck = {},
                           embedded = false,
                         }) => {
    const license = JSON.parse(localStorage.getItem("license"));
    const [sasToken, setSasToken] = useState('');
    const navigate = useNavigate();
    const adminPostCode = license?.companyAddress?.match(/[A-Z]{1,2}\d{1,2}[A-Z]?\s\d[A-Z]{2}/)?.[0];
    const [inspectionDetails, setInspectionDetails] = useState(null);

    //console.log(license)
    const [formData, setFormData] = useState({
        date: getUkLocalDate(),
        ref: "",
        gasSafeRegNo: loggedInUserData?.gasSafetyRegNo || "",
        serialNo: "",

        // Registered Business Details
        registeredBusinessName: loggedInUserData?.name || "",
        registeredBusinessAddress: loggedInUserData?.companyAddress || "",
        registeredBusinessPostcode: loggedInUserData?.companyPostcode || "",
        registeredBusinessContact: loggedInUserData?.phone || "",

        // Landlord/Homeowner Details
        landlordName: `${license?.adminFirstName} ${license?.adminLastName}` || "",
        landlordAddress: `${license?.companyAddress}` || "",
        landlordPostcode: adminPostCode || "",
        landlordContact: `${license?.adminContact}` || "",

        // Site Details
        siteName: "",
        siteAddress: "",
        sitePostcode: "",
        siteContactNo: "",

        // Appliance Details
        assetId: "",
        selectedAsset: null,
        applianceLocation: "",
        notes: "",
        applianceType: "",
        applianceManufacturer: "",
        applianceModel: "",
        applianceOwnedByLandlord: "Yes",
        applianceInspected: "Yes",
        flueType: "",

        // Inspection Details
        operatingPressure: "",
        safetyDevicesOperating: "Yes",
        ventilationSatisfactory: "Yes",
        flueVisualCondition: "Pass",
        flueOperationChecks: "Pass",
        combustionAnalyserReading: "",
        applianceServiced: "Yes",
        applianceSafeToUse: "Yes",

        // Final Check Results
        gasTightnessTest: "Pass",
        protectiveBonding: "Yes",
        emergencyControlAccessible: "Yes",
        pipeworkVisualInspection: "Yes",
        coAlarmFitted: "Yes",
        fireAlarmFitted: "Yes",

        // Combustion Performance Readings
        combustionLowCO: "",
        combustionLowCO2: "",
        combustionLowRatio: "",
        combustionHighCO: "",
        combustionHighCO2: "",
        combustionHighRatio: "",
        LabelWarningNotice: "",

        // Images
        param2: "", // Image 1
        param3: "", // Image 2
        param4: "", // Image 3
        param5: "", // Image 4

        // Signatures
        engineerName: loggedInUserData?.name || "",
        engineer: loggedInUserData?.id || "",
        user: loggedInUserData || {},
        engineerSignatureDate: getUkLocalDate(),
        receivedByName: "",
        receivedByPosition: "",
        receivedByDate: getUkLocalDate(),

        actionId: null
    });

    const [isSubmitted, setIsSubmitted] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [uploadingPhotos, setUploadingPhotos] = useState(false);
    const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
    const [showPdfButton, setShowPdfButton] = useState(false);
    const [generatedPdfBlob, setGeneratedPdfBlob] = useState(null);
    const [isUploading, setIsUploading] = useState(false);
    const [currentCheckId, setCurrentCheckId] = useState(checkId || null);
    const [isFormEditable, setIsFormEditable] = useState(true);
    const [uploadedPhotos, setUploadedPhotos] = useState([]);
    const [existingAction, setExistingAction] = useState(null);
    const [actionRaised, setActionRaised] = useState(false);
    const [showRiskAssessment, setShowRiskAssessment] = useState(false);
    const [nextInspectionDue, setNextInspectionDue] = useState(null);
    const [pendingHistoryRetry, setPendingHistoryRetry] = useState(null);
    const [isRetryingHistory, setIsRetryingHistory] = useState(false);

    // NEW: Use the Site Check's site/status and the shared engineer selector.
    const authoritativeSiteId = siteCheck?.siteId
        ? Number(siteCheck.siteId)
        : Number(siteSelectedForGlobal?.siteId) || null;
    const checkStatus = siteCheck?.status || inspectionDetails?.status || "Open";
    const [lastEngineerId, setLastEngineerId] = useState(null);

    const {
        engineerOptions,
        selectedEngineer,
        isLoadingEngineers,
        engineerLoadError,
    } = useSiteCheckEngineers({
        users,
        getUsers,
        siteId: authoritativeSiteId,
        loggedInUserData,
        status: checkStatus,
        selectedEngineerId: formData.engineer,
        selectedEngineerUser: formData.user,
        lastEngineerId,
    leadEngineerId: siteCheck?.leadUserID,
    });

    const getPostCodeFromAddress = (address) =>
        address?.match(/[A-Z]{1,2}\d{1,2}[A-Z]?\s\d[A-Z]{2}/)?.[0] || "";

    // NEW: Open = current UK date and logged-in engineer by default.
    useEffect(() => {
        if (checkStatus !== "Open") return;
        setFormData((prev) => ({
            ...prev,
            date: getUkLocalDate(),
            engineerSignatureDate: getUkLocalDate(),
            engineer: prev.engineer || loggedInUserData?.id || "",
            engineerName: prev.user?.name || loggedInUserData?.name || "",
            user: prev.user?.id ? prev.user : (loggedInUserData || {}),
        }));
    }, [checkStatus, loggedInUserData?.id]);


    const [folderIds, setFolderIds] = useState({
        logBooks: null,
        gasSafety: null,
        gasRecords: null
    });

    const isInternalUserTaggedWithSite = loggedInUserData?.taggedSites?.some(
        (site) => Number(site.id) === Number(authoritativeSiteId)
    );
    const formatDateForBackend = (dateString) => {
        if (!dateString) return null;
        const date = new Date(dateString);
        return date.toISOString().replace('T', ' ').split('.')[0];
    };

    const calculateExpiryDate = (visitDate, repeatFrequency) =>
      calculateSiteCheckDueDate(visitDate, repeatFrequency);

    const isSelectedGasEngineer = (user) =>
        user?.userType === "External" && user?.trade === "Gas Engineer";

    useEffect(() => {
        const fetchToken = async () => {
            try {
                const token = await getSasToken();
                setSasToken(token);
                // Update existing photo URLs with new token
                setUploadedPhotos(prev =>
                    prev.map(photo => ({
                        ...photo,
                        url: `${photo.baseUrl || photo.url.split('?')[0]}?${token}`
                    }))
                );
            } catch (error) {
                console.error('Failed to fetch SAS token:', error);
            }
        };

        fetchToken();
    }, []);

    const fetchActionById = async (id) => {
        try {
            if (!id) return null;
            const response = await get(`/api/site/actions/id/${id}`);
            return response;
        } catch (error) {
            console.error("Error fetching action:", error);
            return null;
        }
    };

    // First useEffect for loading basic inspection details
    useEffect(() => {
        const fetchInspectionStatus = async () => {
            try {
                if (!checkId) return;

                if (isInternalUserTaggedWithSite && users.length === 0) {
                    await getUsers();
                }

                // Load site assets if not already loaded
                if (siteAssets.length === 0 && authoritativeSiteId) {
                    await getSiteAssets(authoritativeSiteId);
                }

                const statusResponse = await get(`/api/site-check/check-id/${checkId}`);

                console.log("Status response:", statusResponse);
                const inspectionDetails = {
                    checkId: statusResponse.checkId,
                    siteId: statusResponse.siteId,
                    type: statusResponse.type,
                    subType: statusResponse.subType,
                    category: statusResponse.category,
                    dueDate: statusResponse.dueDate,
                    status: statusResponse.status,
                    repeatFrequency: statusResponse.repeatFrequency,
                };
                setInspectionDetails(inspectionDetails);
                const nextInspection = statusResponse?.dueDate;
                console.log("Next inspection date:", nextInspection);
                const isSubmitted = statusResponse?.status === 'Done';
                setIsSubmitted(isSubmitted);
                setIsFormEditable(!isSubmitted);
                setNextInspectionDue(formatDateForBackend(nextInspection));
            } catch (error) {
                console.error("Error fetching inspection status:", error);
                toast.error("Failed to load inspection status");
            }
        };

        fetchInspectionStatus();
    }, [checkId, users.length, siteAssets.length, authoritativeSiteId]);

    // Second useEffect for loading gas safety specific data
    useEffect(() => {
        const fetchGasSafetyData = async () => {
            try {
                if (!checkId) return;

                // API now returns a single object instead of array
                const gasSafetyData = await get(`/api/site-check/gas-safety-inspection/${checkId}`);

                // The shared get() helper returns [] when the API body is null/empty.
                // This endpoint returns one GasSafetyInspection object when a record exists.
                if (!gasSafetyData || Array.isArray(gasSafetyData) || !gasSafetyData.id) {
                    console.log("No gas safety data found for this check");
                    return;
                }

                console.log("Fetched gas safety data:", gasSafetyData);

                // Find the selected asset
                const selectedAsset = siteAssets.find(
                    asset => String(asset.assetId) === String(gasSafetyData.assetId)
                );

                // Load action if exists
                let existingAction = null;
                if (gasSafetyData.actionId) {
                    existingAction = await fetchActionById(gasSafetyData.actionId);
                    if (existingAction) {
                        setExistingAction(existingAction);
                        setActionRaised(true);
                    }
                }

                // Process photos
                const photosFromApi = [];
                for (let i = 2; i <= 5; i++) {
                    const paramKey = `param${i}`;
                    const photoUrl = gasSafetyData[paramKey];
                    if (photoUrl) {
                        photosFromApi.push({
                            url: `${photoUrl.split('?')[0]}${sasToken ? `?${sasToken}` : ''}`,
                            paramKey,
                            baseUrl: photoUrl.split('?')[0]
                        });
                    }
                }

                setUploadedPhotos(photosFromApi);

                // Set form data with proper fallbacks
                const savedEngineerId = gasSafetyData.engineer || null;
                setLastEngineerId(savedEngineerId);
                const savedEngineerUser = users.find(
                    (user) => String(user.id) === String(savedEngineerId)
                ) || (savedEngineerId ? {
                    id: savedEngineerId,
                    name: gasSafetyData.engineerName || `Engineer ${savedEngineerId}`,
                    gasSafetyRegNo: gasSafetyData.gasSafeRegNo || "",
                    companyName: gasSafetyData.registeredBusinessName || "",
                    companyAddress: gasSafetyData.registeredBusinessAddress || "",
                    phone: gasSafetyData.registeredBusinessContact || "",
                } : null);
                const isCurrentOpenInspection =
                    checkStatus === "Open" && isCurrentUkInspectionDate(gasSafetyData.date);

                setFormData(prev => ({
                    ...prev,
                    // Basic info
                    date: checkStatus === "Open" ? getUkLocalDate() : (gasSafetyData.date || prev.date),
                    ref: gasSafetyData.ref || prev.ref,
                    gasSafeRegNo: checkStatus === "Open"
                        ? (isCurrentOpenInspection ? (savedEngineerUser?.gasSafetyRegNo || loggedInUserData?.gasSafetyRegNo || "") : (loggedInUserData?.gasSafetyRegNo || ""))
                        : (gasSafetyData.gasSafeRegNo || savedEngineerUser?.gasSafetyRegNo || prev.gasSafeRegNo),
                    serialNo: gasSafetyData.serialNo || prev.serialNo,

                    // Registered Business
                    registeredBusinessName: checkStatus === "Open"
                        ? (isCurrentOpenInspection ? (savedEngineerUser?.companyName || loggedInUserData?.companyName || "") : (loggedInUserData?.companyName || ""))
                        : (gasSafetyData.registeredBusinessName || savedEngineerUser?.companyName || prev.registeredBusinessName),
                    registeredBusinessAddress: checkStatus === "Open"
                        ? (isCurrentOpenInspection ? (savedEngineerUser?.companyAddress || loggedInUserData?.companyAddress || "") : (loggedInUserData?.companyAddress || ""))
                        : (gasSafetyData.registeredBusinessAddress || savedEngineerUser?.companyAddress || prev.registeredBusinessAddress),
                    registeredBusinessPostcode: checkStatus === "Open"
                        ? getPostCodeFromAddress(isCurrentOpenInspection ? (savedEngineerUser?.companyAddress || loggedInUserData?.companyAddress) : loggedInUserData?.companyAddress)
                        : (gasSafetyData.registeredBusinessPostcode || getPostCodeFromAddress(savedEngineerUser?.companyAddress) || prev.registeredBusinessPostcode),
                    registeredBusinessContact: checkStatus === "Open"
                        ? (isCurrentOpenInspection ? (savedEngineerUser?.phone || loggedInUserData?.phone || "") : (loggedInUserData?.phone || ""))
                        : (gasSafetyData.registeredBusinessContact || savedEngineerUser?.phone || prev.registeredBusinessContact),

                    // Landlord
                    landlordName: gasSafetyData.landlordName || `${license?.adminFirstName} ${license?.adminLastName}` || prev.landlordName,
                    landlordAddress: gasSafetyData.landlordAddress || license?.companyAddress || prev.landlordAddress,
                    landlordPostcode: gasSafetyData.landlordPostcode || adminPostCode || prev.landlordPostcode,
                    landlordContact: gasSafetyData.landlordContact || license?.adminContact || prev.landlordContact,

                    // Site
                    siteName: gasSafetyData.siteName || siteSelectedForGlobal?.siteName || prev.siteName,
                    siteAddress: gasSafetyData.siteAddress || [
                        siteSelectedForGlobal?.address1,
                        siteSelectedForGlobal?.address2,
                        siteSelectedForGlobal?.city,
                        siteSelectedForGlobal?.area
                    ].filter(Boolean).join(", ") || prev.siteAddress,
                    sitePostcode: gasSafetyData.sitePostcode || siteSelectedForGlobal?.postCode || prev.sitePostcode,

                    // Appliance
                    assetId: gasSafetyData.assetId || prev.assetId,
                    selectedAsset: selectedAsset || prev.selectedAsset,
                    applianceLocation: selectedAsset
                        ? [selectedAsset?.position, selectedAsset?.floor, selectedAsset?.room]
                            .map((value) => String(value ?? '').trim())
                            .filter(Boolean)
                            .join(' - ')
                        : (gasSafetyData.applianceLocation || prev.applianceLocation),
                    notes: gasSafetyData.notes || prev.notes,
                    applianceType: selectedAsset?.subCategory || gasSafetyData.applianceType || prev.applianceType,
                    applianceManufacturer: selectedAsset?.manufacturer || gasSafetyData.applianceManufacturer || prev.applianceManufacturer,
                    applianceModel: selectedAsset?.model || gasSafetyData.applianceModel || prev.applianceModel,
                    applianceOwnedByLandlord: gasSafetyData.applianceOwnedByLandlord || "Yes",
                    applianceInspected: gasSafetyData.applianceInspected || "Yes",
                    flueType: gasSafetyData.flueType || prev.flueType,

                    // Inspection
                    operatingPressure: gasSafetyData.operatingPressure || prev.operatingPressure,
                    safetyDevicesOperating: gasSafetyData.safetyDevicesOperating || "Yes",
                    ventilationSatisfactory: gasSafetyData.ventilationSatisfactory || "Yes",
                    flueVisualCondition: gasSafetyData.flueVisualCondition || "Pass",
                    flueOperationChecks: gasSafetyData.flueOperationChecks || "Pass",
                    combustionAnalyserReading: gasSafetyData.combustionAnalyserReading || prev.combustionAnalyserReading,
                    applianceServiced: gasSafetyData.applianceServiced || "Yes",
                    applianceSafeToUse: gasSafetyData.applianceSafeToUse || "Yes",

                    // Final Checks
                    gasTightnessTest: gasSafetyData.gasTightnessTest || "Pass",
                    protectiveBonding: gasSafetyData.protectiveBonding || "Yes",
                    emergencyControlAccessible: gasSafetyData.emergencyControlAccessible || "Yes",
                    pipeworkVisualInspection: gasSafetyData.pipeworkVisualInspection || "Yes",
                    coAlarmFitted: gasSafetyData.coAlarmFitted || "Yes",
                    fireAlarmFitted: gasSafetyData.fireAlarmFitted || "Yes",

                    // Combustion
                    combustionLowCO: gasSafetyData.combustionLowCO || prev.combustionLowCO,
                    combustionLowCO2: gasSafetyData.combustionLowCO2 || prev.combustionLowCO2,
                    combustionLowRatio: gasSafetyData.combustionLowRatio || prev.combustionLowRatio,
                    combustionHighCO: gasSafetyData.combustionHighCO || prev.combustionHighCO,
                    combustionHighCO2: gasSafetyData.combustionHighCO2 || prev.combustionHighCO2,
                    combustionHighRatio: gasSafetyData.combustionHighRatio || prev.combustionHighRatio,
                    LabelWarningNotice: gasSafetyData.labelWarningNotice ?? gasSafetyData.LabelWarningNotice ?? prev.LabelWarningNotice,

                    // Images
                    param2: gasSafetyData.param2 || prev.param2,
                    param3: gasSafetyData.param3 || prev.param3,
                    param4: gasSafetyData.param4 || prev.param4,
                    param5: gasSafetyData.param5 || prev.param5,

                    // Signatures
                    // OLD: engineer always fell back to loggedInUserData.
                    // NEW: Open defaults to current user; Done restores the saved engineer.
                    engineerName: checkStatus === "Open"
                        ? (isCurrentOpenInspection ? (savedEngineerUser?.name || loggedInUserData?.name || "") : (loggedInUserData?.name || ""))
                        : (gasSafetyData.engineerName || savedEngineerUser?.name || prev.engineerName),
                    engineer: checkStatus === "Open"
                        ? (isCurrentOpenInspection ? (savedEngineerId || loggedInUserData?.id || "") : (loggedInUserData?.id || ""))
                        : (savedEngineerId || prev.engineer || ""),
                    user: checkStatus === "Open"
                        ? (isCurrentOpenInspection ? (savedEngineerUser || loggedInUserData || {}) : (loggedInUserData || {}))
                        : (savedEngineerUser || prev.user || {}),
                    engineerSignatureDate: checkStatus === "Open"
                        ? getUkLocalDate()
                        : (gasSafetyData.engineerSignatureDate || prev.engineerSignatureDate),
                    receivedByName: gasSafetyData.receivedByName || prev.receivedByName,
                    receivedByPosition: gasSafetyData.receivedByPosition || prev.receivedByPosition,
                    receivedByDate: gasSafetyData.receivedByDate || prev.receivedByDate,

                    actionId: gasSafetyData.actionId || prev.actionId
                }));

            } catch (error) {
                console.error("Error loading gas safety data:", error);
                toast.error("Failed to load inspection details");
            }
        };
        fetchGasSafetyData();
    }, [checkId, siteAssets, sasToken, siteSelectedForGlobal, loggedInUserData]);

    const formatDateToReadable = (dateString) => {
        if (!dateString) return 'Not set';

        const date = new Date(dateString);
        return date.toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    };
    console.log('next inspection due date', formatDateToReadable(nextInspectionDue));

    useEffect(() => {
        const hasFailures = [
            formData.flueVisualCondition,
            formData.flueOperationChecks,
            formData.gasTightnessTest,
            formData.applianceSafeToUse,
            formData.protectiveBonding,
            formData.emergencyControlAccessible,
            formData.pipeworkVisualInspection,
            formData.coAlarmFitted,
            formData.fireAlarmFitted,
            formData.safetyDevicesOperating,
            formData.ventilationSatisfactory,
            formData.applianceServiced,
        ].some(val => val === "Fail" || val === "No");

        setShowRiskAssessment(hasFailures);

        // Update actionRaised state based on existing action
        const isActionValid = existingAction && existingAction.checkId === currentCheckId;
        setActionRaised(isActionValid);


    }, [
        formData.flueVisualCondition,
        formData.flueOperationChecks,
        formData.gasTightnessTest,
        formData.applianceSafeToUse,
        currentCheckId,
        existingAction,
        formData.protectiveBonding,
        formData.emergencyControlAccessible,
        formData.pipeworkVisualInspection,
        formData.coAlarmFitted,
        formData.fireAlarmFitted,
        formData.safetyDevicesOperating,
        formData.ventilationSatisfactory,
        formData.applianceServiced
    ]);

    useEffect(() => {
        const fetchData = async () => {
            if (!siteSelectedForGlobal?.siteId) {
                return;
            }

            try {
                const fullSiteData = await get(`/api/site/site/${siteSelectedForGlobal.siteId}`);

                //console.log('Full site data:', fullSiteData);
                // Set site details in form
                setFormData(prev => ({
                    ...prev,
                    siteName: fullSiteData.siteName || "",
                    siteAddress: [
                        fullSiteData.address1,
                        fullSiteData.address2,
                        fullSiteData.city,
                        fullSiteData.area
                    ].filter(part => part && part.trim() !== '').join(", "),
                    sitePostcode: fullSiteData.postCode || "",
                }));

                // Set engineer details from logged in user
                if (loggedInUserData && checkStatus === "Open") {
                    setFormData(prev => ({
                        ...prev,
                        registeredBusinessName: loggedInUserData.companyName || "",
                        registeredBusinessAddress: loggedInUserData.companyAddress || "",
                        registeredBusinessPostcode: loggedInUserData.companyPostcode || "",
                        registeredBusinessContact: loggedInUserData.phone || "",
                        gasSafeRegNo: loggedInUserData.gasSafeRegNo || "",
                    }));
                }

                await fetchFolderStructure(siteSelectedForGlobal.siteId);

                if (formData.actionId) {
                    const action = await fetchActionById(formData.actionId);
                    if (action) {
                        setExistingAction(action);
                        setActionRaised(true);
                    } else {
                        await fetchExistingActions();
                    }
                } else {
                    await fetchExistingActions();
                }
            } catch (error) {
                console.error('Error fetching site details:', error);
                toast.error('Failed to load site details');
            }
        };

        fetchData();
    }, [siteSelectedForGlobal?.siteId, loggedInUserData]);

    const handleRiskAssessmentComplete = async (actionResponse) => {
        try {
            if (!actionResponse?.actionId) {
                throw new Error("Invalid action response received");
            }

            const verifiedAction = await fetchActionById(actionResponse.actionId);
            if (!verifiedAction || verifiedAction.checkId !== currentCheckId) {
                throw new Error("Action was not properly linked to this inspection");
            }

            setExistingAction(verifiedAction);
            setActionRaised(true);

            setFormData(prev => ({
                ...prev,
                actionId: verifiedAction.actionId
            }));

            if (currentCheckId) {
                const inspectionPayload = {
                    ...formData,
                    actionId: verifiedAction.actionId,
                    checkId: currentCheckId,
                    siteId: authoritativeSiteId,
                    engineer: formData.engineer,
                    engineerName: formData.user?.name || formData.engineerName,
                    gasSafeRegNo: formData.user?.gasSafetyRegNo || formData.gasSafeRegNo,
                    date: toJavaLocalDate(formData.date),
                    engineerSignatureDate: toJavaLocalDate(formData.engineerSignatureDate),
                };

                // POST is intentionally used for both create and update.
                // saveGasSafetyInspection() already upserts by checkId on the backend.
                await post(`/api/site-check/gas-safety-inspection`, inspectionPayload);

                toast.success(`Action #${verifiedAction.actionId} successfully linked to inspection`);
            }
        } catch (error) {
            console.error("Error handling risk assessment completion:", error);
            toast.error(getSiteCheckErrorMessage(error, "Failed to process action completion"));
            setActionRaised(false);
            setExistingAction(null);
            setFormData(prev => ({ ...prev, actionId: null }));
        }
    };


    const fetchExistingActions = async () => {
        try {
            if (formData.actionId) {
                const action = await fetchActionById(formData.actionId);
                if (action && action.checkId === currentCheckId) {
                    setExistingAction(action);
                    setActionRaised(true);
                    return;
                }
                setFormData(prev => ({ ...prev, actionId: null }));
            }

            if (!authoritativeSiteId || !currentCheckId) return;

            const response = await get(`/api/site/actions/${siteSelectedForGlobal.siteId}`);
            if (response && response.length > 0) {
                const relevantActions = response.filter(action =>
                    action.checkId === currentCheckId
                );

                if (relevantActions.length > 0) {
                    const mostRecentAction = relevantActions.sort((a, b) =>
                        new Date(b.createdAt) - new Date(a.createdAt)
                    )[0];

                    setExistingAction(mostRecentAction);
                    setActionRaised(true);
                    setFormData(prev => ({
                        ...prev,
                        actionId: mostRecentAction.actionId
                    }));
                }
            }
        } catch (error) {
            console.error("Error fetching existing actions:", error);
        }
    };

    const fetchFolderStructure = async (siteId) => {
        try {
            const parentFoldersResponse = await get(`/api/document/site/${siteId}/parent/folders`);
            if (!parentFoldersResponse?.parentFolders) {
                throw new Error('No parent folders found');
            }

            const logBooksFolder = parentFoldersResponse.parentFolders.find(
                f => f.name.trim() === '6 - Log Books'
            );
            if (!logBooksFolder) throw new Error('Log Books folder not found');

            const logBooksChildren = await get(`/api/document/parent/${logBooksFolder.id}/folders?siteId=${siteId}`);
            const gasSafetyFolder = logBooksChildren?.document?.childFolders?.find(
                f => f.name.trim() === 'Plant and Equipment'
            );
            if (!gasSafetyFolder) throw new Error('Gas Safety folder not found');

            const gasSafetyChildren = await get(`/api/document/parent/${gasSafetyFolder.id}/folders?siteId=${siteId}`);
            const gasRecordsFolder = gasSafetyChildren?.document?.childFolders?.find(
                f => f.name.trim() === 'Gas Safety Certificate'
            );

            const newFolderIds = {
                logBooks: logBooksFolder.id,
                gasSafety: gasSafetyFolder.id,
                gasRecords: gasRecordsFolder?.id || null
            };

            setFolderIds(newFolderIds);
            return newFolderIds.gasRecords;

        } catch (error) {
            console.error('Folder structure error:', error);
            return null;
        }
    };

    const savePdfToLocal = async (pdfBlob, fileName) => {
        try {
            const url = URL.createObjectURL(pdfBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }, 100);
            return true;
        } catch (error) {
            console.error('Error saving PDF locally:', error);
            return false;
        }
    };

    const checkFileExists = async (folderId, fileName) => {
        try {
            const siteId = authoritativeSiteId;
            if (!siteId || !folderId) return { exists: false, file: null };

            const response = await get(`/api/document/parent/${folderId}/folders?siteId=${siteId}`);
            const files = response?.document?.files || [];
            const baseName = fileName.split('.')[0];
            const existingFile = files.find(file =>
                file.name && file.name.startsWith(baseName)
            );

            return {
                exists: !!existingFile,
                file: existingFile || null
            };
        } catch (error) {
            console.error('Error checking file existence:', error);
            return { exists: false, file: null };
        }
    };

    const getHighestFileVersion = async (folderId, fileName) => {
        try {
            const siteId = authoritativeSiteId;
            if (!siteId || !folderId) return 1;

            const response = await get(`/api/document/parent/${folderId}/folders?siteId=${siteId}`);
            const files = response?.document?.files || [];
            const baseName = fileName.split('.')[0];
            const matchingFiles = files.filter(file =>
                file.name && file.name.startsWith(baseName)
            );

            if (matchingFiles.length > 0) {
                const versions = matchingFiles.map(f => f.fileVersion || 1);
                return Math.max(...versions) + 1;
            }
            return 1;
        } catch (error) {
            console.error('Error checking file versions:', error);
            return 1;
        }
    };

    const uploadPdfToServer = async (pdfBlob, fileName, inspectionDateOverride = null, resolvedCheckId = null) => {
        let sourceReference = null;
        try {
            setIsUploading(true);
            const parsedCheckId = Number(resolvedCheckId || currentCheckId);
            if (!Number.isInteger(parsedCheckId) || parsedCheckId <= 0) {
                throw new Error("Gas Safety PDF cannot be stored without a valid Site Check ID.");
            }
            sourceReference = `GSA-${parsedCheckId}-${Date.now()}`;
            await savePdfToLocal(pdfBlob, fileName);

            const targetFolderId = folderIds.gasRecords || (await fetchFolderStructure(authoritativeSiteId));
            if (!targetFolderId) {
                throw new Error('Could not determine target folder for PDF upload');
            }

            const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });
            const uploadFormData = new FormData();

            const { exists, file: existingFile } = await checkFileExists(targetFolderId, fileName);

            if (exists && existingFile) {
                uploadFormData.append('file', pdfFile);
                const documentRequest = {
                    folderId: targetFolderId,
                    files: [{
                        id: existingFile.id,
                        name: fileName,
                        originalFileName: fileName,
                        fileVersion: existingFile.fileVersion + 1,
                        siteId: authoritativeSiteId,
                        issueDate: toJavaLocalDateTime(inspectionDateOverride || formData.date),
                        expiryDate: toJavaLocalDateTime(calculateExpiryDate(inspectionDateOverride || formData.date, inspectionDetails?.repeatFrequency)),
                        uploaderUserId: loggedInUserData?.id,
                        reviewerUserId: loggedInUserData?.id,
                        referenceNumber: sourceReference
                    }]
                };

                uploadFormData.append('documentRequestString', JSON.stringify(documentRequest));
                const response = await axios.put(
                    '/api/document/file/newVersion/upload',
                    uploadFormData,
                    {
                        headers: {
                            'Content-Type': 'multipart/form-data',
                            'Authorization': `Bearer ${localStorage.getItem('token')}`
                        }
                    }
                );

                if ([200, 201, 204].includes(response?.status)) {
                    toast.success(`PDF updated successfully as version ${documentRequest.files[0].fileVersion}`);
                    return { stored: true, sourceReference };
                }
            } else {
                uploadFormData.append('files', pdfFile);
                const fileVersion = await getHighestFileVersion(targetFolderId, fileName);

                const documentRequest = {
                    folderId: targetFolderId,
                    files: [{
                        name: fileName.split('.')[0],
                        originalFileName: fileName,
                        fileVersion: fileVersion,
                        siteId: authoritativeSiteId,
                        issueDate: toJavaLocalDateTime(inspectionDateOverride || formData.date),
                        expiryDate: toJavaLocalDateTime(calculateExpiryDate(inspectionDateOverride || formData.date, inspectionDetails?.repeatFrequency)),
                        uploaderUserId: loggedInUserData?.id,
                        reviewerUserId: loggedInUserData?.id,
                        referenceNumber: sourceReference
                    }]
                };

                uploadFormData.append('documentRequestString', JSON.stringify(documentRequest));
                const response = await axios.post(
                    '/api/document/files/upload',
                    uploadFormData,
                    {
                        headers: {
                            'Content-Type': 'multipart/form-data',
                            'Authorization': `Bearer ${localStorage.getItem('token')}`
                        }
                    }
                );

                if ([200, 201, 204].includes(response?.status)) {
                    toast.success(`PDF uploaded successfully as version ${fileVersion}`);
                    return { stored: true, sourceReference };
                }
            }
            throw new Error('Upload failed: document API did not confirm storage');
        } catch (error) {
            console.error('Error uploading PDF:', error);
            return { stored: false, sourceReference: null };
        } finally {
            setIsUploading(false);
        }
    };

    const handlePhotoUpload = async (e) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;

        setUploadingPhotos(true);

        try {
            // Determine available parameters
            const availableParams = [];
            for (let i = 2; i <= 5; i++) {
                const paramKey = `param${i}`;
                if (!formData[paramKey]) {
                    availableParams.push(paramKey);
                }
            }

            const filesToUpload = files.slice(0, availableParams.length);
            const token = sasToken || (await getSasToken());

            const uploadResults = await Promise.all(
                filesToUpload.map(async (file, index) => {
                    const uploadedUrl = await uploadSiteCheckDoc({
                        siteId: authoritativeSiteId || 0,
                        file: file
                    });

                    if (typeof uploadedUrl !== "string" || !uploadedUrl.trim()) {
                        throw new Error(`Photo upload did not return a valid URL for ${file.name}`);
                    }

                    const baseUrl = getBasePhotoUrl(uploadedUrl.trim());

                    return {
                        url: getPhotoDisplayUrl(baseUrl, token),
                        baseUrl,
                        paramKey: availableParams[index],
                        fileName: file.name,
                        documentId: uuidv4()
                    };
                })
            );

            const formUpdates = uploadResults.reduce((acc, photo) => {
                acc[photo.paramKey] = photo.baseUrl;
                return acc;
            }, {});

            setFormData(prev => ({
                ...prev,
                ...formUpdates
            }));

            setUploadedPhotos(prev => [
                ...prev,
                ...uploadResults.map(photo => ({
                    ...photo,
                    url: getPhotoDisplayUrl(photo.baseUrl, token)
                }))
            ].slice(0, 4));

            // Persist each photo through the dedicated photo-only endpoint so a photo save
            // never replaces the rest of the Gas Safety inspection.
            if (currentCheckId) {
                for (const photo of uploadResults) {
                    await put(`/api/site-check/gas-safety-inspection/${currentCheckId}/photo`, {
                        paramKey: photo.paramKey,
                        photoUrl: photo.baseUrl
                    });
                }
            }

            toast.success("Photos uploaded successfully!");
        } catch (error) {
            console.error("Photo upload error:", error);
            toast.error(getSiteCheckErrorMessage(error, "Upload failed"));
        } finally {
            setUploadingPhotos(false);
        }
    };

    const handleRemovePhoto = (index) => {
        const photoToRemove = uploadedPhotos[index];

        setUploadedPhotos(prev => prev.filter((_, i) => i !== index));

        if (photoToRemove.paramKey) {
            setFormData(prev => ({
                ...prev,
                [photoToRemove.paramKey]: ""
            }));
        }

        if (currentCheckId && photoToRemove.paramKey) {
            put(`/api/site-check/gas-safety-inspection/${currentCheckId}/photo`, {
                paramKey: photoToRemove.paramKey,
                photoUrl: ""
            })
                .catch(error => {
                    console.error("Error removing photo from API:", error);
                    toast.error("Failed to update photo in database");
                });
        }
    };

    // Keep the selected appliance as the main source. Fall back to the current
    // Site Check asset list when loading an existing inspection.
    const selectedAsset = formData.selectedAsset || siteAssets.find(
        (asset) => String(asset.assetId) === String(formData.assetId)
    ) || null;

    const selectedAssetLocation = [
        selectedAsset?.position,
        selectedAsset?.floor,
        selectedAsset?.room,
    ]
        .map((value) => String(value ?? '').trim())
        .filter(Boolean)
        .join(' - ');





    const handleAssetSelect = (event, newValue) => {
        if (newValue) {
            setFormData(prev => ({
                ...prev,
                assetId: newValue.assetId,
                selectedAsset: newValue,
                applianceLocation: [newValue.position, newValue.floor, newValue.room]
                    .map((value) => String(value ?? '').trim())
                    .filter(Boolean)
                    .join(' - '),
                applianceType: newValue.subCategory,
                applianceManufacturer: newValue.manufacturer,
                applianceModel: newValue.model
            }));
        } else {
            setFormData(prev => ({
                ...prev,
                assetId: "",
                selectedAsset: null,
                applianceLocation: "",
                applianceType: "",
                applianceManufacturer: "",
                applianceModel: ""
            }));
        }
    };

    const generatePDF = async (uploadToServer = true, inspectionDateOverride = null, resolvedCheckId = null) => {
        try {
            setIsGeneratingPDF(true);
            if (!PDFLib) {
                PDFLib = await import('pdf-lib');
            }

            const pdfBytes = await fetchPdfTemplate();
            const pdfDoc = await PDFLib.PDFDocument.load(pdfBytes);
            const form = pdfDoc.getForm();

            const embedUniversalImage = async (imageBytes) => {
                try {
                    return await pdfDoc.embedPng(imageBytes);
                } catch (pngError) {
                    console.log('Not a PNG, trying JPEG...');
                    try {
                        return await pdfDoc.embedJpg(imageBytes);
                    } catch (jpgError) {
                        console.log('Not a JPEG, trying fallback methods...');
                        try {
                            const imageBlob = new Blob([imageBytes]);
                            const img = await createImageBitmap(imageBlob);
                            const canvas = document.createElement('canvas');
                            canvas.width = img.width;
                            canvas.height = img.height;
                            const ctx = canvas.getContext('2d');
                            ctx.drawImage(img, 0, 0);
                            const pngDataUrl = canvas.toDataURL('image/png');
                            const pngResponse = await fetchWorkspaceResource(pngDataUrl);
                            const pngBytes = await pngResponse.arrayBuffer();
                            return await pdfDoc.embedPng(pngBytes);
                        } catch (finalError) {
                            console.error('All image embedding attempts failed:', finalError);
                            throw new Error('Could not embed image in any supported format');
                        }
                    }
                }
            };

            const setTextField = (fieldName, value, fontSize = 8) => {
                try {
                    const field = form.getTextField(fieldName);
                    if (field) {
                        field.setText(value || '');
                        if (field.setFontSize) {
                            field.setFontSize(fontSize);
                        }
                    }
                } catch (error) {
                    console.warn(`Error setting field ${fieldName}:`, error.message);
                }
            };

            const setCheckbox = (fieldName, isChecked) => {
                try {
                    const field = form.getCheckBox(fieldName);
                    if (field) {
                        isChecked ? field.check() : field.uncheck();
                    }
                } catch (error) {
                    console.warn(`Error setting checkbox ${fieldName}:`, error);
                }
            };

            // NEW: Use the exact submission date and selected/saved engineer.
            const effectiveInspectionDate = inspectionDateOverride || formData.date;
            const effectiveEngineer = selectedEngineer || (formData.user?.id ? formData.user : null) || loggedInUserData || {};

            // Set form data in PDF
            setTextField('Date', formatDate(effectiveInspectionDate));
            //setTextField('Ref', formData.ref || '');
            setTextField('GasSafeRegNo', effectiveEngineer?.gasSafetyRegNo || formData.gasSafeRegNo || '');
            //setTextField('Serial no', formData.serialNo || '');

            // Registered Business Details
            setTextField('Name', formData.registeredBusinessName || '');
            const businessAddressLines = (formData.registeredBusinessAddress || '').split(',');
            setTextField('Address', businessAddressLines[0] || '');
            setTextField('Address_2', businessAddressLines[1] || '');
            setTextField('Address_3', businessAddressLines[2] || '');
            setTextField('Address_4', businessAddressLines[3] || '');
            setTextField('Postcode', formData.registeredBusinessPostcode || '');
            setTextField('Contact Number', formData.registeredBusinessContact || '');

            // Landlord/Homeowner Details
            setTextField('Name_2', formData.landlordName || '');
            const landlordAddressLines = (formData.landlordAddress || '').split(',');
            setTextField('Address_1_1', landlordAddressLines[0] || '');
            setTextField('Address_1_2', landlordAddressLines[1] || '');
            setTextField('Address_1_3', landlordAddressLines[2] || '');
            setTextField('Address_1_4', landlordAddressLines[3] || '');
            setTextField('Postcode_2', formData.landlordPostcode || '');
            setTextField('Contact Number_2', formData.landlordContact || '');

            // Site Details
            setTextField('Name_3', formData.siteName || '');
            const siteAddressLines = (formData.siteAddress || '').split(',');
            setTextField('Address_2_1', siteAddressLines[0] || '');
            setTextField('Address_2_2', siteAddressLines[1] || '');
            setTextField('Address_2_3', siteAddressLines[2] || '');
            setTextField('Address_2_4', siteAddressLines[3] || '');
            setTextField('Postcode_3', formData.sitePostcode || '');
            setTextField('Contact Number_3', formData.siteContactNo || '');

            // Appliance Details
            setTextField('Location1', selectedAssetLocation || formData.applianceLocation || '');
            setTextField('Type', selectedAsset?.subCategory || '');
            setTextField('Manufacturer', selectedAsset?.manufacturer || '');
            setTextField('Model', selectedAsset?.model || '');
            setTextField('Owned by Landlord', formData.applianceOwnedByLandlord || '');
            setTextField('Appliance Inspected', formData.applianceInspected || '');
            setTextField('Flue Type', formData.flueType || '');

            // Inspection Details
            setTextField('Operating Pressure', formData.operatingPressure || '');
            setTextField('Yes_3', formData.safetyDevicesOperating || '');
            setTextField('Yes_4', formData.ventilationSatisfactory || '');
            setTextField('Visual condition of flue & termination', formData.flueVisualCondition || '');
            setTextField('Flue operation checks', formData.flueOperationChecks || '');
            setTextField('Combustion analyser reading', formData.combustionAnalyserReading || '');
            setTextField('Yes_5', formData.applianceServiced || "");
            setTextField('Yes_6', formData.applianceSafeToUse || "");

            // Final Check Results
            setTextField('Outcome of gas tightness test', formData.gasTightnessTest || '');
            setTextField('Yes_7', formData.protectiveBonding || '');
            setTextField('Yes_8', formData.emergencyControlAccessible || '');
            setTextField('Yes_9', formData.pipeworkVisualInspection || '');
            setTextField('Yes_10', formData.coAlarmFitted || '');
            setTextField('Yes_11', formData.fireAlarmFitted || '');
            setTextField('NotesRow', formData.notes || '', 7);
            // Combustion Performance Readings
            setTextField('CO', formData.combustionLowCO || '');
            setTextField('CO1', formData.combustionHighCO || '');
            setTextField('CO2', formData.combustionLowCO2 || '');
            setTextField('CO2_1', formData.combustionHighCO2 || '');
            setTextField('Ratio', formData.combustionLowRatio || '');
            setTextField('Ratio1', formData.combustionHighRatio || '');
            setTextField('Label  Warning Notice', formData.LabelWarningNotice || '')

            // Next Inspection - calculate from this submitted inspection date, not the previous live due date.
            const pdfNextInspectionDue = calculateExpiryDate(effectiveInspectionDate, inspectionDetails?.repeatFrequency);
            setTextField('DueDate', formatDateToReadable(pdfNextInspectionDue));

            // Signatures
            setTextField('Gas Engineer Name', effectiveEngineer?.name || formData.engineerName || '');
            setTextField('Date_2', formatDate(inspectionDateOverride || formData.engineerSignatureDate));
            // setTextField('Name_4', formData.receivedByName || '');
            setTextField('Gas Safe Licence', formData.gasSafeRegNo || '');

            if (effectiveEngineer?.signature) {
                try {
                    const signatureUrl = `${effectiveEngineer.signature}?${sasToken}`;
                    const signatureResponse = await fetchWorkspaceResource(signatureUrl);
                    const signatureImageBytes = await signatureResponse.arrayBuffer();

                    let signatureImage;
                    try {
                        signatureImage = await pdfDoc.embedPng(signatureImageBytes);
                    } catch (pngError) {
                        try {
                            signatureImage = await pdfDoc.embedJpg(signatureImageBytes);
                        } catch (jpgError) {
                            console.warn('Signature image is neither PNG nor JPG:', jpgError);
                            return;
                        }
                    }

                    const signatureField = form.getButton('signature_af_image');
                    if (signatureField) {
                        signatureField.setImage(signatureImage);
                    }
                } catch (error) {
                    console.warn('Error setting signature image:', error);
                }
            }

            // Handle uploaded inspection photos on the second page.
            // Direct Azure blob fetches can be blocked by browser CORS/service-worker state,
            // so fall back to the authenticated backend image proxy. If a saved photo cannot
            // be embedded, fail the PDF instead of silently producing an incomplete report.
            const loadImageBytesForPdf = async (imageUrl, formField) => {
                const cleanUrl = getBasePhotoUrl(imageUrl);
                if (!cleanUrl) {
                    throw new Error(`No valid image URL found for ${formField}`);
                }

                let token = sasToken;
                if (!token) {
                    try {
                        token = await getSasToken();
                        if (token) {
                            setSasToken(token);
                        }
                    } catch (tokenError) {
                        console.warn(`Could not refresh SAS token for ${formField}; trying image proxy`, tokenError);
                    }
                }

                if (token) {
                    const controller = new AbortController();
                    const timeout = setTimeout(() => controller.abort(), 10000);
                    try {
                        const imageResponse = await fetchWorkspaceResource(`${cleanUrl}?${token}`, {
                            signal: controller.signal,
                            mode: 'cors',
                            credentials: 'omit',
                            cache: 'no-store'
                        });

                        if (imageResponse.ok) {
                            const imageBytes = await imageResponse.arrayBuffer();
                            if (imageBytes.byteLength >= 100) {
                                return imageBytes;
                            }
                        } else {
                            console.warn(`Direct image fetch failed for ${formField}: HTTP ${imageResponse.status}`);
                        }
                    } catch (directError) {
                        console.warn(`Direct image fetch failed for ${formField}; trying image proxy`, directError);
                    } finally {
                        clearTimeout(timeout);
                    }
                }

                const dataUrl = await get(
                    `/api/site-check/file/image-proxy?url=${encodeURIComponent(cleanUrl)}`
                );

                if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:') || !dataUrl.includes(',')) {
                    throw new Error(`Image proxy did not return valid image data for ${formField}`);
                }

                const base64 = dataUrl.substring(dataUrl.indexOf(',') + 1);
                const binary = window.atob(base64);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i++) {
                    bytes[i] = binary.charCodeAt(i);
                }

                if (bytes.byteLength < 100) {
                    throw new Error(`Image data is empty or invalid for ${formField}`);
                }

                return bytes.buffer;
            };

            const imageFields = [
                { pdfField: 'param2_af_image', formField: 'param2' },
                { pdfField: 'param3_af_image', formField: 'param3' },
                { pdfField: 'param4_af_image', formField: 'param4' },
                { pdfField: 'param5_af_image', formField: 'param5' }
            ];

            for (const { pdfField, formField } of imageFields) {
                const imageUrl = formData[formField];
                if (!imageUrl) {
                    continue;
                }

                try {
                    const imageBytes = await loadImageBytesForPdf(imageUrl, formField);
                    const image = await embedUniversalImage(imageBytes);
                    const imageField = form.getButton(pdfField);

                    if (!imageField) {
                        throw new Error(`PDF image field ${pdfField} was not found`);
                    }

                    imageField.setImage(image);
                } catch (error) {
                    console.error(`Error embedding ${formField} in Gas Safety PDF:`, error);
                    throw new Error(`Gas Safety photo could not be added to the PDF (${formField})`);
                }
            }

            form.flatten();

            const pdfBytesModified = await pdfDoc.save();
            const blob = new Blob([pdfBytesModified], { type: 'application/pdf' });
            const fileName = `GasSafetyRecord_${selectedAsset?.assetName || 'report'}.pdf`;

            setGeneratedPdfBlob(blob);
            setShowPdfButton(true);

            let uploadResult = { stored: false, sourceReference: null };
            if (uploadToServer) {
                uploadResult = await uploadPdfToServer(blob, fileName, effectiveInspectionDate, resolvedCheckId);
                if (!uploadResult?.stored) {
                    throw new Error("The Gas Safety PDF was generated but could not be stored in Site Documents.");
                }
            }

            return { success: true, fileName, uploadResult };
        } catch (error) {
            console.error('Error generating PDF:', error);
            return { success: false, error: error.message };
        } finally {
            setIsGeneratingPDF(false);
        }
    };

    const formatDateFor = (dateString) => {
        if (!dateString) return null;
        const date = new Date(dateString);
        // For LocalDate fields, just return the date part in YYYY-MM-DD format
        return date.toISOString().split('T')[0];
    };

    const handleInputChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === "checkbox" ? checked : value,
            ...(name === "date" ? { engineerSignatureDate: value } : {}),
        }));
    };

    // NEW: Shared Gas Engineer selection. Gas Safe/business/signature details
    // follow the selected engineer.
    const handleEngineerSelect = (event, newValue) => {
        setFormData((prev) => ({
            ...prev,
            engineer: newValue?.id || "",
            engineerName: newValue?.name || "",
            user: newValue || {},
            gasSafeRegNo: newValue?.gasSafetyRegNo || "",
            registeredBusinessName: newValue?.companyName || "",
            registeredBusinessAddress: newValue?.companyAddress || "",
            registeredBusinessPostcode: getPostCodeFromAddress(newValue?.companyAddress),
            registeredBusinessContact: newValue?.phone || "",
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isLoading || !isFormEditable) return;

        // NEW: The same engineer validation used by the Air Conditioning flow.
        if (!formData.engineer || !selectedEngineer) {
            toast.error("Please select an active engineer for this Site Check.");
            return;
        }
        if (!isSelectedGasEngineer(selectedEngineer)) {
            toast.error("Please select an active External user with the Gas Engineer trade before submitting.");
            return;
        }
        if (!formData.assetId || !selectedAsset) {
            toast.error("Please select a Central Heating appliance before submitting.");
            return;
        }

        const hasFailures = [
            formData.flueVisualCondition,
            formData.flueOperationChecks,
            formData.gasTightnessTest,
            formData.applianceSafeToUse,
            formData.protectiveBonding,
            formData.emergencyControlAccessible,
            formData.pipeworkVisualInspection,
            formData.coAlarmFitted,
            formData.fireAlarmFitted,
            formData.safetyDevicesOperating,
            formData.ventilationSatisfactory,
            formData.applianceServiced,
        ].some(val => val === "Fail" || val === "No");


        if (hasFailures && !actionRaised) {
            toast.error("Please complete the risk assessment before submitting");
            return;
        }

        setIsLoading(true);

        try {
            // NEW: Open checks submit with today's UK date.
            const submissionInspectionDate = formData.date;
            const submissionEngineerSignatureDate = formData.engineerSignatureDate;
            const submissionReceivedByDate = formData.receivedByDate;
            const submissionNextDueDate = calculateExpiryDate(
                submissionInspectionDate,
                inspectionDetails?.repeatFrequency
            );

            // No pre-save existence check is required. The backend POST service
            // already creates a missing Gas Safety row or updates the existing row by checkId.

            const statusPayload = {
                siteId: authoritativeSiteId,
                type: siteCheck?.type || 'Inspection',
                // OLD: subType/category were internal Gas Safety values.
                // NEW: preserve the UI route.
                subType: siteCheck?.subType || 'Gas',
                category: siteCheck?.category || 'Gas Safety Annual Inspection',
                status: 'Done',
                startDate: toJavaLocalDateTime(submissionInspectionDate),
                dueDate: toJavaLocalDateTime(submissionNextDueDate),
                leadUserID: loggedInUserData?.id,
                assistantUserID: loggedInUserData?.id
            };

            let checkIdToUse = currentCheckId;
            const statusResponse = checkIdToUse
                ? await put(`/api/site-check/${checkIdToUse}/completion`, statusPayload)
                : await post('/api/site-check', statusPayload);

            if (!checkIdToUse && (statusResponse?.data?.checkId || statusResponse?.checkId)) {
                checkIdToUse = statusResponse?.data?.checkId || statusResponse?.checkId;
                setCurrentCheckId(checkIdToUse);
            }
            const resolvedCheckId = Number(checkIdToUse);
            if (!Number.isInteger(resolvedCheckId) || resolvedCheckId <= 0) {
                throw new Error("The completed Gas Safety Site Check did not return a valid Check ID.");
            }

            const inspectionPayload = {
                ...formData,
                siteId: authoritativeSiteId,
                date: toJavaLocalDate(submissionInspectionDate),
                engineer: formData.engineer,
                engineerName: selectedEngineer?.name || formData.engineerName,
                gasSafeRegNo: selectedEngineer?.gasSafetyRegNo || formData.gasSafeRegNo,
                registeredBusinessName: selectedEngineer?.companyName || formData.registeredBusinessName,
                registeredBusinessAddress: selectedEngineer?.companyAddress || formData.registeredBusinessAddress,
                registeredBusinessPostcode: getPostCodeFromAddress(selectedEngineer?.companyAddress) || formData.registeredBusinessPostcode,
                registeredBusinessContact: selectedEngineer?.phone || formData.registeredBusinessContact,
                nextInspectionDue: formatDateForBackend(submissionNextDueDate),
                actionId: formData.actionId,
                operatingPressure: formData.operatingPressure ? parseFloat(formData.operatingPressure) : null,
                combustionAnalyserReading: formData.combustionAnalyserReading ? parseFloat(formData.combustionAnalyserReading) : null,
                labelWarningNotice: formData.LabelWarningNotice || '',
                engineerSignatureDate: toJavaLocalDate(submissionEngineerSignatureDate),
                checkId: checkIdToUse
            };

            // Use the backend upsert endpoint for both first-time and repeat saves.
            // This avoids treating the shared get() helper's empty [] fallback as an existing row.
            const saveResponse = await post(
                `/api/site-check/gas-safety-inspection`,
                inspectionPayload
            );

            if (![200, 201, 204].includes(saveResponse?.status)) {
                throw new Error('Failed to save inspection data');
            }
            const inspectionRecordId = Number(saveResponse?.data?.id);
            if (!Number.isInteger(inspectionRecordId) || inspectionRecordId <= 0) {
                throw new Error('The saved Gas Safety inspection did not return a valid inspection record ID.');
            }

            const pdfResult = await generatePDF(true, submissionInspectionDate, resolvedCheckId);
            if (!pdfResult.success || !pdfResult?.uploadResult?.stored || !pdfResult?.uploadResult?.sourceReference) {
                throw new Error(pdfResult.error || "Failed to generate or store PDF");
            }

            const historyPayload = {
                checkId: resolvedCheckId,
                inspectionRecordId,
                sourceReference: pdfResult.uploadResult.sourceReference,
            };
            try {
                await recordSpecializedInspectionHistory(historyPayload);
                setPendingHistoryRetry(null);
            } catch (historyError) {
                const historyMessage = getSiteCheckErrorMessage(historyError, "History record could not be created.");
                console.error("Record Gas Safety history:", { ...historyPayload, status: historyError?.response?.status, message: historyMessage, error: historyError });
                setPendingHistoryRetry(historyPayload);
                setIsSubmitted(true);
                setIsFormEditable(false);
                toast.error(`Inspection and PDF were saved, but History was not recorded: ${historyMessage}`);
                return;
            }

            toast.success("Gas Safety Record submitted and History recorded successfully");
            setIsSubmitted(true);
            setIsFormEditable(false);

        } catch (error) {
            console.error("Submission error:", error);
            toast.error(getSiteCheckErrorMessage(error, "Failed to submit Gas Safety Record"));
        } finally {
            setIsLoading(false);
        }
    };


    const retryPendingHistory = async () => {
        if (!pendingHistoryRetry || isRetryingHistory) return;
        setIsRetryingHistory(true);
        try {
            const history = await recordSpecializedInspectionHistory(pendingHistoryRetry);
            setPendingHistoryRetry(null);
            toast.success(`History recorded successfully (History #${history.historyId}).`);
        } catch (error) {
            const message = getSiteCheckErrorMessage(error, "History record could not be created.");
            console.error("Retry Gas Safety history:", { ...pendingHistoryRetry, status: error?.response?.status, message, error });
            toast.error(`History retry failed: ${message}`);
        } finally {
            setIsRetryingHistory(false);
        }
    };

    const filteredAssets =
        siteAssets?.filter(
            (asset) =>
                asset.category === "Mechanical" &&
                asset.subCategory === "Central Heating"
        ) || [];

    const getAllImages = () => {
        return [
            formData.param2 ? {
                url: `${formData.param2.split('?')[0]}${sasToken ? `?${sasToken}` : ''}`,
                paramKey: 'param2',
                baseUrl: formData.param2.split('?')[0]
            } : null,
            formData.param3 ? {
                url: `${formData.param3.split('?')[0]}${sasToken ? `?${sasToken}` : ''}`,
                paramKey: 'param3',
                baseUrl: formData.param3.split('?')[0]
            } : null,
            formData.param4 ? {
                url: `${formData.param4.split('?')[0]}${sasToken ? `?${sasToken}` : ''}`,
                paramKey: 'param4',
                baseUrl: formData.param4.split('?')[0]
            } : null,
            formData.param5 ? {
                url: `${formData.param5.split('?')[0]}${sasToken ? `?${sasToken}` : ''}`,
                paramKey: 'param5',
                baseUrl: formData.param5.split('?')[0]
            } : null,
        ].filter(Boolean);
    };

    console.log('getAllImages:', getAllImages());


    return (
        <div className="container mt-4 mb-5">
            <div className="header text-center bg-light p-4 mb-4 rounded d-flex justify-content-between align-items-center">
                <h4 className="mb-0">Gas Safety Record</h4>
            </div>

            {!isFormEditable && (
                <div className="alert alert-warning" role="alert">
                    <i className="bi bi-exclamation-triangle-fill me-2"></i>
                    This form is read-only because the check has been marked as completed.
                </div>
            )}

            <form onSubmit={handleSubmit}>
                {/* Header Section */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Record Details</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            <div className="col-md-3">
                                <div className="mb-3">
                                    <label className="form-label">Inspection Date</label>
                                    <input
                                        type="date"
                                        className="form-control"
                                        name="date"
                                        value={formData.date}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    />
                                </div>
                            </div>
                            {/* <div className="col-md-3">
                <div className="mb-3">
                  <label className="form-label">Ref</label>
                  <input
                    type="text"
                    className="form-control"
                    name="ref"
                    value={formData.ref}
                    onChange={handleInputChange}
                    disabled={isSubmitted}
                  />
                </div>
              </div> */}
                            <div className="col-md-3">
                                <div className="mb-3">
                                    <label className="form-label">Gas Safe Reg No</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="gasSafeRegNo"
                                        value={selectedEngineer?.gasSafetyRegNo || formData.gasSafeRegNo}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                            </div>
                            {/* <div className="col-md-3">
                <div className="mb-3">
                  <label className="form-label">Serial No</label>
                  <input
                    type="text"
                    className="form-control"
                    name="serialNo"
                    value={formData.serialNo}
                    onChange={handleInputChange}
                    disabled={isSubmitted}
                  />
                </div>
              </div> */}
                        </div>
                    </div>
                </div>

                {/* Registered Business Details */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Registered Business Details</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Name</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="registeredBusinessName"
                                        value={formData.registeredBusinessName}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Address</label>
                                    <textarea
                                        className="form-control"
                                        rows={3}
                                        name="registeredBusinessAddress"
                                        value={formData.registeredBusinessAddress}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                            </div>
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Postcode</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="registeredBusinessPostcode"
                                        value={formData.registeredBusinessPostcode}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Contact Number</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="registeredBusinessContact"
                                        value={formData.registeredBusinessContact}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Landlord/Homeowner Details */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Landlord/Homeowner Details</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Name</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="landlordName"
                                        value={formData.landlordName}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Address</label>
                                    <textarea
                                        className="form-control"
                                        rows={3}
                                        name="landlordAddress"
                                        value={formData.landlordAddress}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                            </div>
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Postcode</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="landlordPostcode"
                                        value={formData.landlordPostcode}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Contact Number</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="landlordContact"
                                        value={formData.landlordContact}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Site Details */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Site Details</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Name</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="siteName"
                                        value={formData.siteName}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Address</label>
                                    <textarea
                                        className="form-control"
                                        rows={3}
                                        name="siteAddress"
                                        value={formData.siteAddress}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                            </div>
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Postcode</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="sitePostcode"
                                        value={formData.sitePostcode}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Contact Number</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="siteContactNo"
                                        value={formData.siteContactNo}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Appliance Details</h5>
                    </div>
                    <div className="card-body">
                        <div className="row mb-4">
                            <div className="col-md-12">
                                <Autocomplete
                                    disabled={isSubmitted}
                                    options={filteredAssets}
                                    getOptionLabel={(option) =>
                                        `${option.assetId} - ${option.assetName} (${option.position || "NA"
                                        } > ${option.floor || "NA"} > ${option.room || "NA"})`
                                    }
                                    value={selectedAsset}
                                    onChange={handleAssetSelect}
                                    renderInput={(params) => (
                                        <TextField
                                            {...params}
                                            label="Selected Appliance"
                                            variant="outlined"
                                            placeholder="Search devices..."
                                        />
                                    )}
                                    sx={{ width: "100%" }}
                                />
                            </div>
                        </div>

                        {formData.selectedAsset && (
                            <div className="row">
                                <div className="col-md-12">
                                    <div className="mb-3">
                                        <label className="form-label">Location</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={selectedAssetLocation || formData.applianceLocation || ''}
                                            disabled
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {formData.selectedAsset && (
                            <div className="row">
                                <div className="col-md-4">
                                    <div className="mb-3">
                                        <label className="form-label">Type</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            name="type"
                                            value={selectedAsset?.subCategory}
                                            disabled
                                        />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="mb-3">
                                        <label className="form-label">Manufacturer</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            name="manufacturer"
                                            value={selectedAsset?.manufacturer}
                                            disabled
                                        />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="mb-3">
                                        <label className="form-label">Model Number</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            name="modelNumber"
                                            value={selectedAsset?.model}
                                            disabled
                                        />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="mb-3">
                                        <label className="form-label">Owned by Landlord</label>
                                        <select
                                            className="form-control"
                                            name="applianceOwnedByLandlord"
                                            value={formData.applianceOwnedByLandlord}
                                            onChange={handleInputChange}
                                            disabled={!isFormEditable || isSubmitted}
                                        >
                                            <option value="Yes">Yes</option>
                                            <option value="No">No</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="mb-3">
                                        <label className="form-label">Appliance Inspected</label>
                                        <select
                                            className="form-control"
                                            name="applianceInspected"
                                            value={formData.applianceInspected}
                                            onChange={handleInputChange}
                                            disabled={!isFormEditable || isSubmitted}
                                        >
                                            <option value="Yes">Yes</option>
                                            <option value="No">No</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="col-md-12">
                                    <div className="mb-3">
                                        <label className="form-label">Flue Type</label>
                                        <textarea
                                            className="form-control"
                                            name="flueType"
                                            rows={4}
                                            value={formData.flueType}
                                            onChange={handleInputChange}
                                            disabled={!isFormEditable || isSubmitted}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}


                    </div>
                </div>


                {/* Inspection Details */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Inspection Details</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            <div className="col-md-4">
                                <div className="mb-3">
                                    <label className="form-label">Operating Pressure (mbars) or heat input (kW/h)</label>
                                    <input
                                        type="number"
                                        step="0.0001"
                                        className="form-control"
                                        name="operatingPressure"
                                        value={formData.operatingPressure}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                        onBlur={(e) => {
                                            // This ensures the value is rounded to 4 decimal places when focus leaves the field
                                            if (e.target.value) {
                                                const roundedValue = parseFloat(e.target.value).toFixed(4);
                                                handleInputChange({
                                                    target: {
                                                        name: e.target.name,
                                                        value: roundedValue
                                                    }
                                                });
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                            <div className="col-md-4">
                                <div className="mb-3">
                                    <label className="form-label">Safety devices operating correctly?</label>
                                    <select
                                        className="form-control"
                                        name="safetyDevicesOperating"
                                        value={formData.safetyDevicesOperating}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                            </div>
                            <div className="col-md-4">
                                <div className="mb-3">
                                    <label className="form-label">Satisfactory Ventilation?</label>
                                    <select
                                        className="form-control"
                                        name="ventilationSatisfactory"
                                        value={formData.ventilationSatisfactory}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                        <div className="row">
                            <div className="col-md-4">
                                <div className="mb-3">
                                    <label className="form-label">Visual condition of flue & termination</label>
                                    <select
                                        className="form-control"
                                        name="flueVisualCondition"
                                        value={formData.flueVisualCondition}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Pass">Pass</option>
                                        <option value="Fail">Fail</option>
                                    </select>
                                </div>
                            </div>
                            <div className="col-md-4">
                                <div className="mb-3">
                                    <label className="form-label">Flue operation checks</label>
                                    <select
                                        className="form-control"
                                        name="flueOperationChecks"
                                        value={formData.flueOperationChecks}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Pass">Pass</option>
                                        <option value="Fail">Fail</option>
                                    </select>
                                </div>
                            </div>
                            <div className="col-md-4">
                                <div className="mb-3">
                                    <label className="form-label">Combustion analyser reading</label>
                                    <input
                                        type="number"
                                        step="0.0001"
                                        className="form-control"
                                        name="combustionAnalyserReading"
                                        value={formData.combustionAnalyserReading}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                        onBlur={(e) => {
                                            // This ensures the value is rounded to 4 decimal places when focus leaves the field
                                            if (e.target.value) {
                                                const roundedValue = parseFloat(e.target.value).toFixed(4);
                                                handleInputChange({
                                                    target: {
                                                        name: e.target.name,
                                                        value: roundedValue
                                                    }
                                                });
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="row">
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Was appliance serviced?</label>
                                    <select
                                        className="form-control"
                                        name="applianceServiced"
                                        value={formData.applianceServiced}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                            </div>
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Is appliance safe to use?</label>
                                    <select
                                        className="form-control"
                                        name="applianceSafeToUse"
                                        value={formData.applianceSafeToUse}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Final Check Results */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Final Check Results</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Outcome of gas tightness test</label>
                                    <select
                                        className="form-control"
                                        name="gasTightnessTest"
                                        value={formData.gasTightnessTest}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Pass">Pass</option>
                                        <option value="Fail">Fail</option>
                                    </select>
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Is the main protective equipotential bonding satisfactory?</label>
                                    <select
                                        className="form-control"
                                        name="protectiveBonding"
                                        value={formData.protectiveBonding}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Is the emergency control accessible?</label>
                                    <select
                                        className="form-control"
                                        name="emergencyControlAccessible"
                                        value={formData.emergencyControlAccessible}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                            </div>
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Satisfactory visual inspection of gas installation pipework?</label>
                                    <select
                                        className="form-control"
                                        name="pipeworkVisualInspection"
                                        value={formData.pipeworkVisualInspection}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">CO alarm fitted and working?</label>
                                    <select
                                        className="form-control"
                                        name="coAlarmFitted"
                                        value={formData.coAlarmFitted}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                                <div className="mb-3">
                                    <label className="form-label">Smoke/fire alarm fitted and working?</label>
                                    <select
                                        className="form-control"
                                        name="fireAlarmFitted"
                                        value={formData.fireAlarmFitted}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                    >
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                            </div>
                            <div className="mb-3">
                                <label className="form-label">Notes</label>
                                <textarea
                                    className="form-control"
                                    rows={4}
                                    name="notes"
                                    value={formData.notes}
                                    onChange={handleInputChange}
                                    disabled={isSubmitted}
                                />
                            </div>
                        </div>
                    </div>
                </div>


                {/**Risk Score Card */}

                {
                    showRiskAssessment && (
                        <div className="card mb-4">
                            <div className="card-header">
                                <h5 className="mb-0">Risk Assessment</h5>
                                {existingAction?.checkId === currentCheckId && (
                                    <span className="badge bg-success ms-2">
                    Action #{existingAction.actionId} - {existingAction.status}
                  </span>
                                )}
                            </div>
                            <div className="card-body">
                                {existingAction?.checkId === currentCheckId ? (
                                    <div className="existing-action">
                                        <div className="row">
                                            <div className="col-md-6">
                                                <p><strong>Observation:</strong> {existingAction.observation}</p>
                                                <p><strong>Required Action:</strong> {existingAction.requiredAction}</p>
                                                <p><strong>Risk Score:</strong> {existingAction.riskScore}</p>
                                            </div>
                                            <div className="col-md-6">
                                                <p><strong>Description: </strong> {existingAction.desc}</p>
                                                <p><strong>Due Date:</strong> {formatDate(existingAction.dueDate)}</p>
                                                <p><strong>Status:</strong> {existingAction.status}</p>
                                            </div>
                                        </div>
                                        {existingAction.comments && (
                                            <div className="mt-3">
                                                <h6>Comments:</h6>
                                                <p>{existingAction.comments}</p>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <RiskScoreCard
                                        desc={`Inspection - Gas Safety - Gas Safety Annual Inspection`}
                                        siteId={siteSelectedForGlobal?.siteId}
                                        checkId={currentCheckId}
                                        createdBy={loggedInUserData?.id}
                                        taggedAsset={formData.assetId}
                                        onRiskAssessmentComplete={handleRiskAssessmentComplete}
                                        actionRaised={actionRaised}
                                        disabled={!isFormEditable || isSubmitted}
                                        images={getAllImages()}
                                    />
                                )}
                            </div>
                        </div>
                    )
                }

                {/* Combustion Performance Readings */}
                {/* Combustion Performance Readings */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Combustion Performance Readings</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            {/* Low Readings Column */}
                            <div className="col-md-6">
                                <div className="card">
                                    <div className="card-header bg-light">
                                        <h6 className="mb-0">Low Rate Readings</h6>
                                    </div>
                                    <div className="card-body">
                                        <div className="row">
                                            <div className="col-md-12">
                                                <div className="mb-3">
                                                    <label className="form-label">CO (ppm)</label>
                                                    <input
                                                        type="text"
                                                        className="form-control"
                                                        name="combustionLowCO"
                                                        value={formData.combustionLowCO}
                                                        onChange={handleInputChange}
                                                        disabled={isSubmitted}
                                                        placeholder="Enter CO reading"
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-12">
                                                <div className="mb-3">
                                                    <label className="form-label">CO₂ (%)</label>
                                                    <input
                                                        type="text"
                                                        className="form-control"
                                                        name="combustionLowCO2"
                                                        value={formData.combustionLowCO2}
                                                        onChange={handleInputChange}
                                                        disabled={isSubmitted}
                                                        placeholder="Enter CO₂ reading"
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-12">
                                                <div className="mb-3">
                                                    <label className="form-label">Ratio</label>
                                                    <input
                                                        type="text"
                                                        className="form-control"
                                                        name="combustionLowRatio"
                                                        value={formData.combustionLowRatio}
                                                        onChange={handleInputChange}
                                                        disabled={isSubmitted}
                                                        placeholder="Enter ratio"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* High Readings Column */}
                            <div className="col-md-6">
                                <div className="card">
                                    <div className="card-header bg-light">
                                        <h6 className="mb-0">High Rate Readings</h6>
                                    </div>
                                    <div className="card-body">
                                        <div className="row">
                                            <div className="col-md-12">
                                                <div className="mb-3">
                                                    <label className="form-label">CO (ppm)</label>
                                                    <input
                                                        type="text"
                                                        className="form-control"
                                                        name="combustionHighCO"
                                                        value={formData.combustionHighCO}
                                                        onChange={handleInputChange}
                                                        disabled={isSubmitted}
                                                        placeholder="Enter CO reading"
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-12">
                                                <div className="mb-3">
                                                    <label className="form-label">CO₂ (%)</label>
                                                    <input
                                                        type="text"
                                                        className="form-control"
                                                        name="combustionHighCO2"
                                                        value={formData.combustionHighCO2}
                                                        onChange={handleInputChange}
                                                        disabled={isSubmitted}
                                                        placeholder="Enter CO₂ reading"
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-12">
                                                <div className="mb-3">
                                                    <label className="form-label">Ratio</label>
                                                    <input
                                                        type="text"
                                                        className="form-control"
                                                        name="combustionHighRatio"
                                                        value={formData.combustionHighRatio}
                                                        onChange={handleInputChange}
                                                        disabled={isSubmitted}
                                                        placeholder="Enter ratio"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Label & Warning Notice (full width below the columns) */}
                            <div className="col-md-12 mt-3">
                                <div className="mb-3">
                                    <label className="form-label">Label & Warning Notice</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="LabelWarningNotice"
                                        value={formData.LabelWarningNotice}
                                        onChange={handleInputChange}
                                        disabled={isSubmitted}
                                        placeholder="Enter label/warning notice details"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Next Inspection */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Next Inspection</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            <div className="col-md-6">
                                <div className="mb-3">
                                    <label className="form-label">Next Inspection Is Due Before</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        name="nextInspectionDue"
                                        value={formatDateToReadable(nextInspectionDue)}
                                        onChange={handleInputChange}
                                        disabled
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Photo Upload Section */}
                <div className="card mb-4">
                    <div className="card-header d-flex justify-content-between align-items-center">
                        <h5 className="mb-0">Accompanying Images</h5>
                        <div>
                            <input
                                type="file"
                                id="photo-upload"
                                multiple
                                accept="image/*"
                                onChange={handlePhotoUpload}
                                style={{ display: "none" }}
                                disabled={isSubmitted || uploadingPhotos || uploadedPhotos.length >= 4 || !isFormEditable}
                            />
                            <label
                                htmlFor="photo-upload"
                                className={`btn btn-sm btn-primary ${(isSubmitted || !isFormEditable || uploadedPhotos.length >= 4) ? 'disabled' : ''}`}
                                style={{
                                    cursor: (isSubmitted || !isFormEditable || uploadedPhotos.length >= 4) ? 'not-allowed' : 'pointer',
                                    opacity: (isSubmitted || !isFormEditable || uploadedPhotos.length >= 4) ? 0.6 : 1
                                }}
                            >
                                {uploadingPhotos ? (
                                    <span>Uploading...</span>
                                ) : (
                                    <>
                                        <InsertPhotoIcon fontSize="small" />
                                        Add Photos ({uploadedPhotos.length}/4)
                                    </>
                                )}
                            </label>
                            {uploadedPhotos.length >= 4 && (
                                <span className="ms-2 text-danger">Maximum photos reached</span>
                            )}
                        </div>
                    </div>
                    <div className="card-body">
                        <div className="d-flex flex-wrap">
                            {getAllImages().map((photo, index) => {
                                console.log(`Rendering image ${index}:`, photo.url);
                                return (
                                    <div
                                        key={index}
                                        className="position-relative me-3 mb-3"
                                        style={{
                                            width: "150px",
                                            height: "150px",
                                        }}
                                    >
                                        <img
                                            src={photo.url}
                                            alt={`Preview ${index}`}
                                            className="img-thumbnail"
                                            style={{
                                                width: "100%",
                                                height: "100%",
                                                objectFit: "cover",
                                            }}
                                            onError={(e) => {
                                                console.error('Error loading image:', photo.url, e);
                                                e.target.onerror = null;
                                                e.target.src = '/placeholder-image.png';
                                            }}
                                            loading="lazy"
                                        />
                                        {isFormEditable && !isSubmitted && (
                                            <button
                                                type="button"
                                                className="position-absolute top-0 end-0 btn btn-sm btn-danger"
                                                onClick={() => handleRemovePhoto(index)}
                                                style={{
                                                    padding: '0.15rem 0.3rem',
                                                    fontSize: '0.7rem',
                                                    borderRadius: '50%',
                                                    width: '20px',
                                                    height: '20px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    transform: 'translate(50%, -50%)'
                                                }}
                                                aria-label={`Remove photo ${index + 1}`}
                                            >
                                                ×
                                            </button>
                                        )}
                                        <div
                                            className="position-absolute bottom-0 start-0 w-100 text-truncate px-1 bg-dark text-white"
                                            style={{
                                                fontSize: '10px',
                                                opacity: '0.8',
                                                textOverflow: 'ellipsis',
                                                overflow: 'hidden'
                                            }}
                                            title={photo.baseUrl.split('/').pop() || `Image ${index + 1}`}
                                        >
                                            {photo.baseUrl.split('/').pop() || `Image ${index + 1}`}
                                        </div>
                                    </div>
                                );
                            })}

                            {getAllImages().length === 0 && (
                                <div className="text-center w-100 py-4 text-muted">
                                    <InsertPhotoIcon fontSize="large" />
                                    <p>No photos uploaded yet</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Signatures */}
                <div className="card mb-4">
                    <div className="card-header">
                        <h5 className="mb-0">Signatures</h5>
                    </div>
                    <div className="card-body">
                        <div className="row">
                            <div className="col-md-6">
                                {/* =========================================================
                                    OLD GAS ENGINEER FIELD - COMMENTED FOR REVIEW

                                <div className="mb-3">
                                    <label className="form-label">Gas Engineer</label>
                                    <input type="text" className="form-control" name="engineerName" value={formData.engineerName} disabled />
                                </div>

                                ========================================================= */}

                                {/* NEW SHARED ENGINEER CONTROL - MATCHES AIR CONDITIONING */}
                                <SiteCheckEngineerSelector
                                    options={engineerOptions}
                                    value={selectedEngineer}
                                    onChange={handleEngineerSelect}
                                    isOpen={checkStatus === "Open"}
                                    disabled={isSubmitted || !isFormEditable}
                                    loading={isLoadingEngineers}
                                    error={engineerLoadError}
                                    label="Gas Engineer"
                                />
                                <div className="mb-3">
                                    <label className="form-label">Signed Date</label>
                                    <input
                                        type="date"
                                        className="form-control"
                                        name="engineerSignatureDate"
                                        value={formData.date || formData.engineerSignatureDate}
                                        readOnly
                                        style={{ backgroundColor: "#f8f9fa" }}
                                    />
                                </div>
                                <SiteCheckEngineerSignature
                                    engineer={selectedEngineer}
                                    engineerId={formData.engineer || formData.user?.id}
                                    fallbackSignature={formData.user?.signature || ""}
                                    sasToken={sasToken}
                                />
                            </div>
                            {/* <div className="col-md-6">
                <div className="mb-3">
                  <label className="form-label">Received By (Name)</label>
                  <input
                    type="text"
                    className="form-control"
                    name="receivedByName"
                    value={formData.receivedByName}
                    onChange={handleInputChange}
                    disabled={isSubmitted}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label">Position</label>
                  <input
                    type="text"
                    className="form-control"
                    name="receivedByPosition"
                    value={formData.receivedByPosition}
                    onChange={handleInputChange}
                    disabled={isSubmitted}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label">Date</label>
                  <input
                    type="date"
                    className="form-control"
                    name="receivedByDate"
                    value={formData.receivedByDate}
                    onChange={handleInputChange}
                    disabled={isSubmitted}
                  />
                </div>
              </div> */}
                        </div>
                    </div>
                </div>

                {/* SiteCheckPersistentSubmittedBack: keep navigation available after submission. */}
          {isSubmitted && (
            <div className="mt-3 print-hide">
              <SiteCheckBackButton />
            </div>
          )}

          {!isSubmitted ? (
                    <div className="d-flex justify-content-between mt-3 print-hide">
                        <SiteCheckBackButton />
                        <div>
                            {isFormEditable && (
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={
                                        isLoading ||
                                        isGeneratingPDF
                                    }
                                >
                                    {isLoading ? 'Submitting...' : 'Submit Record'}
                                </button>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="text-center print-hide">
                        <div className="alert alert-success mb-4">
                            Gas Safety Record submitted successfully on {formatDate(formData.date)}
                        </div>
                        {!embedded && showPdfButton && generatedPdfBlob && (
                            <button
                                className="btn btn-success"
                                onClick={() => savePdfToLocal(generatedPdfBlob, `GasSafetyRecord_${siteSelectedForGlobal?.siteId}_${getUkLocalDate()}.pdf`)}
                            >
                                Download PDF
                            </button>
                        )}
                    </div>
                )}
            {pendingHistoryRetry && (
                <div className="alert alert-warning d-flex justify-content-between align-items-center mt-3 print-hide">
                    <span>Inspection and PDF are saved, but History still needs to be recorded. Do not submit the inspection again.</span>
                    <button type="button" className="btn btn-warning btn-sm ms-3" onClick={retryPendingHistory} disabled={isRetryingHistory}>
                        {isRetryingHistory ? "Retrying History..." : "Retry History"}
                    </button>
                </div>
            )}
            {!isSubmitted && (
              <div className="d-flex justify-content-end print-hide">
                <SiteCheckDueSummary
                  inspectionDate={formData.date}
                  repeatFrequency={siteCheck?.repeatFrequency || inspectionDetails?.repeatFrequency}
                />
              </div>
            )}
            </form>

            <style>{`
        .is-invalid {
          border-color: #dc3545 !important;
        }
        .invalid-feedback {
          display: block;
          width: 100%;
          margin-top: .25rem;
          font-size: .875em;
          color: #dc3545;
        }
        @media print {
          .print-hide {
            display: none !important;
          }
          body {
            padding: 0;
            margin: 0;
          }
          .container {
            max-width: 100%;
            padding: 0;
          }
        }
      `}</style>
        </div>
    );
};

const mapStateToProps = (state) => ({
    sites: state.site.sites,
    users: state.site.users,
    siteAssets: state.site.siteAssets,
    siteDetailsById: state.site.siteDetailsById,
    siteSelectedForGlobal: state.site.siteSelectedForGlobal,
    loggedInUserData: state.site.loggedInUserData,
});

export default connect(mapStateToProps, {
    getSiteDetailsById,
    getSiteById,
    getSiteAssets,
    getSites,
    getUsers,
})(GasSafetyRecord);