import {
  Box,
  Typography,
  Grid,
  Paper,
  LinearProgress,
  Button,
  CircularProgress,
} from "@mui/material";
import { Check, ArrowLeft, Lock, Unlock } from "lucide-react";
import { useState, useEffect } from "react";
import RecordingView from "./RecordingView";
import { useNavigate, useParams } from "react-router-dom";
import Header from "../components/Header";
import useFetch from "../hooks/usefetch";
import homeImg from "../assets/homeImg.png";

const HomeView = ({ onBack, setIdFromUrl, selectedPatient }) => {
  const [selectedSet, setSelectedSet] = useState(null);
  const { id: patientId, setId } = useParams();
  const { fetchData, loading, data: PatientData } = useFetch();
  const { fetchData: send_set_completion_email } = useFetch();
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const navigate = useNavigate();

  // Fetch patient progress
  useEffect(() => {
    if (!selectedPatient?.slp_id || !selectedPatient?.patient_id) return;
    fetchData({
      endpoint: "get_patient_progress",
      method: "POST",
      body: {
        slp_id: selectedPatient?.slp_id,
        patient_id: selectedPatient?.patient_id,
      },
    });
  }, [setId]);

  // const handleSelectSet = (set) => {
  //   const startIndex = set.completed_phrases; // resume point
  //   setSelectedSet(set);

  //   navigate(`/home/${patientId}/${set.set_id}`, {
  //     state: {
  //       selectedSet: set,
  //       startIndex: startIndex,
  //       completedPhraseIds: set.completed_phrase_ids // <-- IMPORTANT
  //     },
  //   });
  // };
  const handleSelectSet = async (set) => {
  let startIndex = set.completed_phrases;
  if (startIndex < 0) startIndex = 0;
  if (startIndex >= set.total_phrases) {
    startIndex = set.total_phrases - 1;
  }

  // 🔥 1. Fetch latest progress before navigating
  const fresh = await fetchData({
    endpoint: "get_patient_progress",
    method: "POST",
    body: {
      slp_id: selectedPatient?.slp_id,
      patient_id: selectedPatient?.patient_id,
    },
  });
  

  // 🔥 2. Find the latest version of this set
  let freshCompleted = [];
  const updatedSet = fresh?.sets_progress?.find(
    (s) => s.set_id === set.set_id
  );

  if (updatedSet?.completed_phrase_ids) {
    freshCompleted = updatedSet.completed_phrase_ids;
  }

  // 🔥 3. Use FRESH progress for navigation
  navigate(`/home/${patientId}/${set.set_id}`, {
    state: {
      selectedSet: set,
      startIndex: startIndex,
      completedPhraseIds: freshCompleted // <-- ALWAYS correct now
    },
  });
};


  useEffect(() => {
    if (setId && selectedSet?.set_id !== setId) {
      setSelectedSet({ ...selectedSet, set_id: setId });
    }
  }, [setId, patientId]);

  if (setId && !selectedSet) {
    return <CircularProgress />;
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

  // 🎯 Submit handler
  const handleSetSubmit = (set_id, set_name) => {
    setLoadingSubmit(true);

    send_set_completion_email({
      endpoint: "send_set_completion_email",
      body: {
        patient_id: selectedPatient.patient_id,
        slp_id: selectedPatient.slp_id,
        set_id: set_id,
      },
    })
      .then((res) => {
        if (res.success) {
          if (res.detail && res.detail.includes("already been sent")) {
            alert(`Submission for ${set_name} has already been recorded.`);
          } else {
            alert(`Completion email for ${set_name} sent successfully!`);
          }
        }

        // Refresh sets
        fetchData({
          endpoint: "get_patient_progress",
          method: "POST",
          body: {
            slp_id: selectedPatient?.slp_id,
            patient_id: selectedPatient?.patient_id,
          },
        });
      })
      .catch((error) => {
        console.error("Error sending email:", error);
        alert("A system error occurred while submitting the set.");
      })
      .finally(() => setLoadingSubmit(false));
  };

  return (
    <>
      <Box
        minHeight="100vh"
        width="100%"
        display="flex"
        flexDirection="column"
        bgcolor="#f9fafb"
        sx={{
          backgroundImage: `url('${homeImg}')`,
        }}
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

                const isSubmitted = set.is_submitted || false;

                // 🔐 Lock logic: unlock only if previous is submitted
                const isLocked =
                  index > 0 &&
                  !PatientData.sets_progress[index - 1].is_submitted;

                const bgColor = isCompleted ? "#ecfdf5" : "#eff6ff";
                const hoverColor = isCompleted ? "#d1fae5" : "#dbeafe";
                const borderColor = isCompleted ? "#6ee7b7" : "#93c5fd";
                const progressColor = isCompleted ? "#10b981" : "#3b82f6";

                return (
                  <Grid item size={{ xs: 12, md: 6 }} key={set.set_id}>
                    <Paper
                      sx={{
                        p: 2,
                        border: `2px solid ${borderColor}`,
                        bgcolor: bgColor,
                        cursor: isLocked ? "not-allowed" : "pointer",
                        opacity: isLocked ? 0.5 : 1,
                        "&:hover": {
                          bgcolor: !isLocked ? hoverColor : bgColor,
                        },
                      }}
                    >
                      {/* Card Top Section */}
                      <Box onClick={() => !isLocked && handleSelectSet(set)}>
                        <Box
                          display="flex"
                          justifyContent="space-between"
                          alignItems="center"
                        >
                          <Typography fontWeight={500}>
                            {set.set_name}
                          </Typography>

                          {/* 🔐 Lock / Unlock icon */}
                          {isLocked ? (
                            <Lock size={20} color="#6b7280" />
                          ) : (
                            <Unlock size={20} color="#059669" />
                          )}
                        </Box>

                        <Typography
                          variant="body2"
                          color="text.secondary"
                          mb={1}
                        >
                          {set.total_phrases} phrases •{" "}
                          {Math.round(progress)}% completed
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
                      </Box>

                      {/* Submit button */}
                      <Box
                        display="flex"
                        justifyContent="flex-end"
                        mt={2}
                      >
                        <Button
                          variant="contained"
                          size="small"
                          disabled={
                            isLocked ||
                            !isCompleted ||
                            isSubmitted ||
                            loadingSubmit
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetSubmit(set.set_id, set.set_name);
                          }}
                        >
                          {isSubmitted ? "Submitted" : "Submit"}
                        </Button>
                      </Box>
                    </Paper>
                  </Grid>
                );
              })
            )}
          </Grid>
        </Box>
      </Box>
    </>
  );
};

export default HomeView;
