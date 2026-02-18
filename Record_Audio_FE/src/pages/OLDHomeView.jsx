// components/HomeView.jsx
import {
  Box,
  Typography,
  IconButton,
  Grid,
  Paper,
  LinearProgress,
  Button,
  CircularProgress,
} from "@mui/material";
import { Mic, LogOut, Check, ArrowLeft } from "lucide-react";
import { PHRASE_SETS } from "../utils/mock/Data";
import { useState, useEffect } from "react";
import RecordingView from "./RecordingView";
import { useNavigate, useParams } from "react-router-dom";
import Header from "../components/Header";
import useFetch from "../hooks/usefetch";
import homeImg from "../assets/homeImg.png";

// import PHRASE_SETS from "../constants/phraseSets"; // Adjust path if needed

const HomeView = ({ onBack, setIdFromUrl, selectedPatient }) => {
  const [selectedSet, setSelectedSet] = useState(null);
  const { id: patientId, setId } = useParams();
  const { fetchData, loading, data: PatientData } = useFetch();
//const { fetchData:send_completion_email } = useFetch();
  const { fetchData:send_set_completion_email } = useFetch();
  const [loadingSubmit , setLoadingSubmit] = useState(false);
  const navigate = useNavigate();

  // --- START NEW CODE BLOCK ---

// State to track which set completion emails have been sent during this session
const [sentEmails, setSentEmails] = useState({});

useEffect(() => {
    if (PatientData?.sets_progress) {
        PatientData.sets_progress.forEach(set => {
            // 1. Check if the set is complete AND the email hasn't been sent in this session yet
            if (set.is_complete && !sentEmails[set.set_id]) {
                // 2. Trigger the new per-set email API call
                send_set_completion_email({
                    endpoint: "send_set_completion_email", // Use the new endpoint
                    body: { 
                        patient_id: selectedPatient.patient_id, 
                        slp_id: selectedPatient.slp_id,
                        set_id: set.set_id // Pass the set_id
                    },
                }).then((res) => {
                    if (res.success) {
                        console.log(`Completion email for Set ${set.set_id} sent successfully.`);
                        // Mark this set as sent in the local state
                        setSentEmails(prev => ({ ...prev, [set.set_id]: true }));
                    } else if (res.detail.includes("already been sent")) {
                        // This handles the case where the API knows the email was sent previously 
                        // and prevents resending (even without the database check in your backend, 
                        // you might want to remove this line depending on your backend logic).
                        setSentEmails(prev => ({ ...prev, [set.set_id]: true }));
                    } else {
                        console.error("Error sending set completion email:", res.detail);
                    }
                }).catch((error) => {
                    console.error("Error during API call:", error);
                });
            }
        });
    }
}, [PatientData?.sets_progress]); // Re-run when progress data updates

// --- END NEW CODE BLOCK ---

  useEffect(() => {
    fetchData({
      endpoint: "get_patient_progress",
      method: "POST",
      body: {
        slp_id: selectedPatient?.slp_id,
        patient_id: selectedPatient?.patient_id,
      },
    });
  }, [setId]);

  const handleSelectSet = (set) => {
    setSelectedSet(set);
    navigate(`/home/${patientId}/${set.set_id}`, {
      state: { selectedSet: set },
    });
  };
  useEffect(() => {
    if (setId && selectedSet?.set_id !== setId) {
      // Only update if setId doesn't match the current one
      setSelectedSet({ ...selectedSet, set_id: setId });
    }
  }, [setId, patientId]);

  if (setId && !selectedSet) {
    return <CircularProgress />; // or null
  }

  if (selectedSet) {
    return (
      <RecordingView
        setSelectedSet={setSelectedSet}
        slpId={selectedPatient?.slp_id}
        selectedPatient={selectedPatient}
      />
    );
  }
  // HomeView.jsx (Add this new function)
const handleSetSubmit = (set_id, set_name) => {
    // Note: The selectedPatient object already contains patient_id and slp_id
    
    setLoadingSubmit(true);
    send_set_completion_email({
        endpoint: "send_set_completion_email",
        body: { 
            patient_id: selectedPatient.patient_id, 
            slp_id: selectedPatient.slp_id,
            set_id: set_id // Crucial: Pass the set ID
        },
    }).then((res) => {
        if (res.success) {
            alert(`Completion email for ${set_name} sent successfully!`);
        } else {
            // Note: If the backend successfully implemented the "already sent" check, 
            // the response should handle that case.
            alert(`Error sending email for ${set_name}: ${res.detail}`);
        }
        
        // After sending the email, refresh the progress data to update the card state
        // (This will also re-trigger the automatic email check, but it should be harmless if backend is idempotent)
        fetchData({
            endpoint: "get_patient_progress",
            method: "POST",
            body: {
                slp_id: selectedPatient?.slp_id,
                patient_id: selectedPatient?.patient_id,
            },
        });
        
    }).catch((error) => {
        console.error("Error sending email:", error);
        alert("A system error occurred while submitting the set.");
    }).finally(() => {
        setLoadingSubmit(false);
    });
};
  // const handleSubmit = () =>{
  //   setLoadingSubmit(true);
  //   send_set_completion_email({
  //     endpoint: "send_set_completion_email",
  //     body: { patient_id: selectedPatient.patient_id ,slp_id:selectedPatient.slp_id },
  //   }).then((res) => {
  //     if(!res.success) {
  //       alert("Error sending email: " + res.detail);
  //       return;
  //     }
  //     alert("Email sent successfully!");
  //   }).catch((error) => {
  //     console.error("Error sending email:", error);
  //   }).finally(()=>{
  //     setLoadingSubmit(false);
  //   })
  // }
  
  console.log(PatientData,"PatientData");
  
  return (
    <>
      <Box
        minHeight="100vh"
        width="100%"
        display="flex"
        flexDirection="column"
        bgcolor="#f9fafb"
        sx={{ backgroundImage: `url('${homeImg}')` }}
      >
        <Header data={selectedPatient} isPatinet={true} />
        {/* Back button */}
        {onBack && (
          <Box p={2}>
            <ArrowLeft onClick={onBack} cursor="pointer" />
          </Box>
        )}

        {/* Content */}
        <Box p={2}>
          <Typography variant="h6" fontWeight={500} mb={1}>
            Choose a Phrase set to start recording
          </Typography>
          <Grid container spacing={2}>
            {loading ? (
              <CircularProgress />
            ) : (
              PatientData?.sets_progress?.map((set, index) => {
                const isCompleted = set.is_complete;
                const progress =
                  (set.completed_phrases / set.total_phrases) * 100;

                const bgColor = isCompleted ? "#ecfdf5" : "#eff6ff";
                const hoverColor = isCompleted ? "#d1fae5" : "#dbeafe";
                const borderColor = isCompleted ? "#6ee7b7" : "#93c5fd";
                const progressColor = isCompleted ? "#10b981" : "#3b82f6";

                return (
                  <Grid item size={{ xs: 12, md: 6 }} key={set.set_id}>
                    <Paper
                      onClick={() => handleSelectSet(set)}
                      sx={{
                        p: 2,
                        border: `2px solid ${borderColor}`,
                        bgcolor: bgColor,
                        cursor: "pointer",
                        "&:hover": {
                          bgcolor: hoverColor,
                        },
                      }}
                    >
                      <Box
                        display="flex"
                        justifyContent="space-between"
                        alignItems="center"
                      >
                        <Typography fontWeight={500}>{set.set_name}</Typography>
                        {isCompleted && <Check size={20} color="#059669" />}
                      </Box>
                      <Typography variant="body2" color="text.secondary" mb={1}>
                        {set.total_phrases} phrases • {Math.round(progress)}%
                        completed
                      </Typography>
                      <LinearProgress
                        variant="determinate"
                        value={progress}
                        sx={{
                          height: 8,
                          borderRadius: 5,
                          backgroundColor: "#e5e7eb",
                          "& .MuiLinearProgress-bar": {
                            backgroundColor: progressColor,
                          },
                        }}
                      />
                    </Paper>
                  </Grid>
                );
              })
            )}
          </Grid>
        </Box>
        {/* <Box sx={{display: "flex", justifyContent: "center",mb:2}}>

        <Button 
        onClick={handleSubmit} 
        variant="contained" 
        disabled={PatientData?.total_progress!==100}
        loading={loadingSubmit}
        >
        
          Submit
        </Button>
        </Box> */}
      </Box>
    </>
  );
};

export default HomeView;
