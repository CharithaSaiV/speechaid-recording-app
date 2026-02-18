import {
  Box,
  Typography,
  Grid,
  Button,
  TextField,
  InputAdornment,
  CircularProgress,
} from "@mui/material";
import PatientCard from "../components/PatientCard";
import { lazy, Suspense } from "react";
import CryptoJS from "crypto-js";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import HomeView from "./HomeView";
import { BASEURL } from "../utils/BaseUrl";
import Header from "../components/Header";
import useFetch from "../hooks/usefetch";
import { ConfirmationDialog } from "../components/ConfirmationDialog";
import { Debounce } from "../components/Debounce";
import { Search } from "lucide-react";

const DashBoard = () => {
  const AddPatientDialog = lazy(() => import("../components/AddPatientDialog"));
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");

  const { id, setId } = useParams();
  const secureKey = import.meta.env.VITE_SECURE_KEY;
  const navigate = useNavigate();
  const [patientData, setPatientData] = useState([]);
  const [userDetails, setUserDetails] = useState(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [deletePatient, setDeletePatient] = useState({
    id: null,
    delete: false,
  });
  const [editPatient, setEditPatient] = useState(null);
  const [openConfirmationDialog, setOpenConfirmationDialog] = useState(false);
  const { fetchData: addPatientApi, data } = useFetch();
  const { fetchData: editPatientApi } = useFetch();
//const { fetchData:send_completion_email } = useFetch();
  const { fetchData: send_set_completion_email } = useFetch();
  const [loading, setLoading] = useState(false);

  const handleAddPatient = (newPatient) => {
    if (editPatient) {
      editPatientApi({
        endpoint: "edit_patient",
        body: { ...newPatient, patient_id: editPatient.patient_id },
      }).then(() => {
        setOpenDialog(false);
        getPatientDetails();
      });
      setEditPatient(null);
      return;
    } else {
      addPatientApi({
        endpoint: "register_patient",
        body: { ...newPatient, slp_id: getUserDetails()?.uid },
      });
    }
  };

  const { fetchData: DeletePatientApi } = useFetch();

  useEffect(() => {
    if (data) {
      setOpenDialog(false);
      getPatientDetails();
    }
  }, [data]);

  const getPatientDetails = async (searchTerm = "") => {
    setLoading(true);
    if (!getUserDetails()) {
      return;
    }
    try {
      const result = await fetch(BASEURL + "get_patients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          slp_id: getUserDetails()?.uid,
          search: searchTerm,
        }),
      });
      const data = await result.json();
      if (data.success) setPatientData(data?.patients);
    } catch (error) {
      console.error("Error fetching patient details:", error);
    } finally {
      setLoading(false);
    }
  };

  const debouncedGetPatients = useMemo(
    () => Debounce((value) => getPatientDetails(value), 500),
    []
  );
  // const handleSubmit = (patient) =>{
  //   console.log(patient, "patient");

  //   send_completion_email({
  //     endpoint: "send_completion_email",
  //     body: { patient_id: patient.patient_id ,slp_id:patient.slp_id },
  //   }).then((res) => {
  //     if(!res.success) {
  //       alert("Error sending email: " + res.message);
  //       return;
  //     }
  //     alert("Email sent successfully!");
  //   }).catch((error) => {
  //     console.error("Error sending email:", error);
  //   })
  // }
  const handleSubmit = (patient, set_id) => {
    console.log(patient, "patient");
    console.log(set_id, "set_id completed"); // Log the new set_id

    send_set_completion_email({
      endpoint: "send_set_completion_email", // <-- UPDATE ENDPOINT NAME
      body: { 
          patient_id: patient.patient_id, 
          slp_id: patient.slp_id,
          set_id: set_id // <-- INCLUDE THE NEW set_id FIELD
      },
    })
      .then((res) => {
        if (!res.success) {
          alert("Error sending set completion email: " + res.detail); // Use 'detail' as per FastAPI response
          return;
        }
        alert(`Completion email for Set ${set_id} sent successfully!`);
      })
      .catch((error) => {
        console.error("Error sending set completion email:", error);
      });
  };
  const handleCardClick = (patientData) => {
    setSelectedPatient(patientData);
    navigate(`/home/${patientData.patient_id}`);
  };

  const handleBack = () => {
    setSelectedPatient(null);
    navigate(`/home`);
  };
  const getUserDetails = () => {
    const userEncrypted = localStorage.getItem("user");

    if (userEncrypted) {
      try {
        const decryptedData = CryptoJS.AES.decrypt(
          userEncrypted,
          secureKey
        ).toString(CryptoJS.enc.Utf8);
        if (!decryptedData) {
          console.error("Decrypted data is empty.");
          return null;
        }
        const userDetails = JSON.parse(decryptedData);
        return userDetails;
      } catch (error) {
        console.error("Error during decryption or parsing:", error);
        return null;
      }
    } else {
      return null; // Return null if no user data exists
    }
  };

  useEffect(() => {
    if (!getUserDetails()) {
      navigate("/login");
    }
    setUserDetails(getUserDetails());
    getPatientDetails();
  }, [id]);

  useEffect(() => {
    if (id) {
      const selected = patientData.find((patient) => patient.patient_id === id);
      console.log(selected, "selected");

      if (selected) {
        setSelectedPatient(selected);
      }
    }
  }, [id, patientData]);

  const EditPatient = (patientData) => {
    setOpenDialog(true);
    setEditPatient(patientData);
  };

  const ConfirmDeletePatient = (id) => {
    setOpenConfirmationDialog(true);
    setDeletePatient({ id: id, delete: false });
  };

  useEffect(() => {
    if (deletePatient.delete) {
      DeletePatient(deletePatient.id);
    }
  }, [deletePatient]);

  const DeletePatient = (id) => {
    DeletePatientApi({
      endpoint: "delete_patient",
      body: { patient_id: id, slp_id: getUserDetails()?.uid },
    }).then(() => {
      setDeletePatient({ id: null, delete: false });
      getPatientDetails();
      setOpenConfirmationDialog(false);
    });
  };

  if (id && !selectedPatient) {
    return <CircularProgress />; // or null
  }

  if (selectedPatient) {
    return (
      <HomeView
        onBack={handleBack} // ⬅️ Add this in HomeView
        setIdFromUrl={setId}
        selectedPatient={selectedPatient}
      />
    );
  }
  console.log(userDetails, "userDetails");

  return (
    <>
      <Header data={userDetails} isPatinet={false} />
      <Box p={2} minHeight={`calc(100vh - 64px)`}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            p: 1,
          }}
        >
          <TextField
            variant="outlined"
            placeholder="Search Patients"
            size="small"
            sx={{ width: `calc(40vw)` }}
            value={searchTerm}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
            }}
            onChange={(e) => {
              const value = e.target.value;
              setSearchTerm(value);
              debouncedGetPatients(value);
            }}
          />

          <Button variant="contained" onClick={() => setOpenDialog(true)}>
            Add Patient
          </Button>
        </Box>
        {loading ? (
          <Box>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <Grid container spacing={2}>
              {patientData.length > 0 ? (
                patientData?.map((patient) => (
                  <Grid key={patient.id} size={{ xs: 12, md: 6 }}>
                    <PatientCard
                      key={patient.id}
                      patient={patient}
                      onClick={handleCardClick}
                      onDelete={ConfirmDeletePatient}
                      onEdit={EditPatient}
                      handleSubmit={handleSubmit}
                    />
                  </Grid>
                ))
              ) : (
                <Grid item size={{ xs: 12 }}>
                  <Typography
                    variant="body2"
                    color="textPrimary"
                    align="center"
                  >
                    No patients found.
                  </Typography>
                </Grid>
              )}
            </Grid>
          </>
        )}
      </Box>
      <Suspense fallback={<CircularProgress />}>
        {openDialog && (
          <AddPatientDialog
            open={openDialog}
            onClose={() => {
              setOpenDialog(false), setEditPatient(null);
            }}
            onSubmit={handleAddPatient}
            patientData={editPatient}
          />
        )}
      </Suspense>
      <ConfirmationDialog
        open={openConfirmationDialog}
        dialogMessage={"Are you sure you want to delete this patient?"}
        dialogTitle={"Delete Patient"}
        confirmButtonText={"Delete"}
        cancelButtonText={"Cancel"}
        handleCancel={() => setOpenConfirmationDialog(false)}
        handleConfirm={() => {
          setOpenConfirmationDialog(false);
          setDeletePatient({ ...deletePatient, delete: true });
        }}
      />
    </>
  );
};
export default DashBoard;
