import {
  Box,
  Button,
  IconButton,
  Typography,
  LinearProgress,
  Paper,
  Stack,
  CircularProgress,
  Avatar,
  Grid,
} from "@mui/material";
import { useEffect, useState, useRef } from "react";
import { PHRASE_SETS } from "../utils/mock/Data";
import {
  ArrowLeft,
  ArrowRight,
  Play,
  Square,
  Volume2,
  Mic,
  LogOut,
  Check,
} from "lucide-react";

const PhraseRecorderApp = () => {
  const [user, setUser] = useState(null);
  const [currentView, setCurrentView] = useState("home"); // login, home, recording
  const [selectedSet, setSelectedSet] = useState(null);
  const [currentPhraseIndex, setCurrentPhraseIndex] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recordedPhrases, setRecordedPhrases] = useState(new Set());
  const [completedSets, setCompletedSets] = useState(new Set());
  const [isLoading, setIsLoading] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioRef = useRef(null);
  const streamRef = useRef(null);

  // Initialize recorded phrases from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("recordedPhrases");
    if (saved) {
      setRecordedPhrases(new Set(JSON.parse(saved)));
    }

    const savedCompleted = localStorage.getItem("completedSets");
    if (savedCompleted) {
      setCompletedSets(new Set(JSON.parse(savedCompleted)));
    }
  }, []);

  // Save progress to localStorage
  useEffect(() => {
    localStorage.setItem(
      "recordedPhrases",
      JSON.stringify([...recordedPhrases])
    );
  }, [recordedPhrases]);

  useEffect(() => {
    localStorage.setItem("completedSets", JSON.stringify([...completedSets]));
  }, [completedSets]);

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    try {
      const userData = await mockGoogleLogin();
      setUser(userData);
      setCurrentView("home");
    } catch (error) {
      console.error("Login failed:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setCurrentView("login");
    setSelectedSet(null);
    setCurrentPhraseIndex(0);
  };

  const getSetProgress = (setId) => {
    const set = PHRASE_SETS.find((s) => s.id === setId);
    if (!set) return 0;

    const recordedCount = set.phrases.filter((_, index) =>
      recordedPhrases.has(`${setId}_${index}`)
    ).length;

    return Math.round((recordedCount / set.phrases.length) * 100);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      const chunks = [];
      mediaRecorder.ondataavailable = (event) => {
        chunks.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/wav" });
        setAudioBlob(blob);
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error("Error starting recording:", error);
      alert("Unable to access microphone. Please check permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    }
  };

  const playRecording = () => {
    if (audioBlob && audioRef.current) {
      const url = URL.createObjectURL(audioBlob);
      audioRef.current.src = url;
      audioRef.current.play();
      setIsPlaying(true);

      audioRef.current.onended = () => {
        setIsPlaying(false);
        URL.revokeObjectURL(url);
      };
    }
  };

  const saveRecording = async () => {
    // if (!audioBlob || !selectedSet || !user) return;
    if (!audioBlob || !selectedSet) return;

    setIsLoading(true);
    try {
      const phraseKey = `${selectedSet.id}_${currentPhraseIndex}`;
      const uuid = crypto.randomUUID();
      const phraseText = selectedSet.phrases[currentPhraseIndex];

      // Mock S3 upload (replace with actual implementation)
      const formData = new FormData();
      formData.append(
        "audio",
        audioBlob,
        `${user.id}_${phraseKey}_${uuid}.wav`
      );
      formData.append("userId", user.id);
      formData.append("phraseKey", phraseKey);
      formData.append("phraseText", phraseText);
      formData.append("uuid", uuid);

      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Mark as recorded
      setRecordedPhrases((prev) => new Set([...prev, phraseKey]));

      // Check if set is complete
      const newRecordedPhrases = new Set([...recordedPhrases, phraseKey]);
      const recordedCount = selectedSet.phrases.filter((_, index) =>
        newRecordedPhrases.has(`${selectedSet.id}_${index}`)
      ).length;

      if (recordedCount === selectedSet.phrases.length) {
        setCompletedSets((prev) => new Set([...prev, selectedSet.id]));
      }

      // Move to next phrase or back to set
      if (currentPhraseIndex < selectedSet.phrases.length - 1) {
        setCurrentPhraseIndex(currentPhraseIndex + 1);
        setAudioBlob(null);
      } else {
        setCurrentView("home");
        setSelectedSet(null);
        setCurrentPhraseIndex(0);
      }
    } catch (error) {
      console.error("Error saving recording:", error);
      alert("Failed to save recording. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const selectSet = (set) => {
    setSelectedSet(set);
    setCurrentView("recording");
    setCurrentPhraseIndex(0);
    setAudioBlob(null);
  };

  const goToNextPhrase = () => {
    if (currentPhraseIndex < selectedSet.phrases.length - 1) {
      setCurrentPhraseIndex(currentPhraseIndex + 1);
      setAudioBlob(null);
    } else {
      setCurrentView("home");
      setSelectedSet(null);
      setCurrentPhraseIndex(0);
      setAudioBlob(null);
    }
  };
  console.log(currentView, "currentView");

  const goToPreviousPhrase = () => {
    if (currentPhraseIndex > 0) {
      setCurrentPhraseIndex(currentPhraseIndex - 1);
      setAudioBlob(null);
    }
  };

  if (currentView === "home") {
    return (
      <Box
        minHeight="100vh"
        width="100%"
        display="flex"
        flexDirection="column"
        bgcolor="#f9fafb"
      >
        <Box>
          {/* Header */}
          <Box
            bgcolor="#fff"
            boxShadow={1}
            px={2}
            py={1.5}
            display="flex"
            alignItems="center"
            justifyContent="space-between"
          >
            <Box display="flex" alignItems="center" gap={1.5}>
              <Mic size={32} color="#3b82f6" />
              <Typography variant="h6" fontWeight={600} color="text.primary">
                Phrase Recorder
              </Typography>
            </Box>

            <Box display="flex" alignItems="center" gap={1.5}>
              {/* <Avatar
              src={user.picture}
              alt={user.name}
              sx={{ width: 32, height: 32 }}
            /> */}
              <IconButton onClick={handleLogout}>
                <LogOut size={20} color="#4b5563" />
              </IconButton>
            </Box>
          </Box>

          {/* Content */}
          <Box p={2}>
            <Box mb={4}>
              <Typography variant="h6" fontWeight={500} gutterBottom>
                {/* Welcome back, {user.name}! */}
              </Typography>
              <Typography color="text.secondary">
                Choose a Phrase set to start recording
              </Typography>
            </Box>

            <Grid container spacing={2}>
              {PHRASE_SETS.map((set) => {
                const progress = getSetProgress(set.id);
                const isCompleted = completedSets.has(set.id);
                const bgColor = isCompleted ? "#ecfdf5" : "#eff6ff";
                const hoverColor = isCompleted ? "#d1fae5" : "#dbeafe";
                const borderColor = isCompleted ? "#6ee7b7" : "#93c5fd";
                const progressColor = isCompleted ? "#10b981" : "#3b82f6";

                return (
                  <Grid item size={{ xs: 12, md: 6 }} key={set.id}>
                    <Paper
                      onClick={() => selectSet(set)}
                      sx={{
                        p: 2,
                        border: `2px solid ${borderColor}`,
                        bgcolor: bgColor,
                        cursor: "pointer",
                        transition: "all 0.2s ease-in-out",
                        "&:hover": {
                          bgcolor: hoverColor,
                        },
                      }}
                    >
                      <Box
                        display="flex"
                        alignItems="center"
                        justifyContent="space-between"
                        // mb={1}
                      >
                        <Typography fontWeight={500} color="text.primary">
                          {set.name}
                        </Typography>
                        {isCompleted && <Check size={20} color="#059669" />}
                      </Box>

                      <Typography variant="body2" color="text.secondary" mb={1}>
                        {set.phrases.length} phrases • {progress}% completed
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
              })}
            </Grid>
          </Box>
        </Box>
      </Box>
    );
  }

  if (currentView === "recording" && selectedSet) {
    const currentPhrase = selectedSet.phrases[currentPhraseIndex];
    const phraseKey = `${selectedSet.id}_${currentPhraseIndex}`;
    const isAlreadyRecorded = recordedPhrases.has(phraseKey);

    return (
      <Box minHeight="100vh" bgcolor="#f9fafb">
        {/* Header */}
        <Box
          bgcolor="#fff"
          boxShadow={1}
          px={2}
          py={1.5}
          display="flex"
          alignItems="center"
          justifyContent="space-between"
        >
          <IconButton
            onClick={() => {
              setCurrentView("home");
              setSelectedSet(null);
              setCurrentPhraseIndex(0);
              setAudioBlob(null);
            }}
          >
            <ArrowLeft />
          </IconButton>
          <Box textAlign="center">
            <Typography variant="h6">{selectedSet.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {currentPhraseIndex + 1} of {selectedSet.phrases.length}
            </Typography>
          </Box>
          <Box width={24} />
        </Box>

        {/* Content */}
        <Box p={2} sx={{ display: "flex", flexDirection: "column" }}>
          {/* Progress */}
          <Box mb={4}>
            <LinearProgress
              variant="determinate"
              value={
                ((currentPhraseIndex + 1) / selectedSet.phrases.length) * 100
              }
              sx={{ height: 8, borderRadius: 4, backgroundColor: "#e5e7eb" }}
            />
          </Box>

          {/* Phrase Display */}

          <Paper elevation={1} sx={{ p: 2, mb: 4 }}>
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              justifyContent="center"
              mb={2}
            >
              <Volume2 size={20} color="#6b7280" />
              <Typography variant="body2" color="text.secondary">
                Read this phrase aloud:
              </Typography>
              {isAlreadyRecorded && (
                <Typography
                  variant="caption"
                  sx={{
                    ml: "auto",
                    bgcolor: "#d1fae5",
                    color: "#065f46",
                    px: 1,
                    py: 0.5,
                    borderRadius: "999px",
                    fontWeight: 500,
                  }}
                >
                  Recorded
                </Typography>
              )}
            </Stack>
            <Typography
              variant="h6"
              color="text.primary"
              sx={{ textAlign: "center" }}
            >
              {currentPhrase}
            </Typography>
          </Paper>

          {/* Recording Controls */}
          <Paper elevation={1} sx={{ p: 2, mb: 4 }}>
            <Box textAlign="center">
              {!isRecording && !audioBlob && (
                <IconButton
                  onClick={startRecording}
                  sx={{
                    backgroundColor: "#ef4444",
                    color: "#fff",
                    width: 64,
                    height: 64,
                    mb: 2,
                    "&:hover": { backgroundColor: "#dc2626" },
                  }}
                >
                  <Mic size={32} />
                </IconButton>
              )}

              {isRecording && (
                <IconButton
                  onClick={stopRecording}
                  sx={{
                    backgroundColor: "#dc2626",
                    color: "#fff",
                    width: 64,
                    height: 64,
                    mb: 2,
                    animation: "pulse 2s infinite",
                  }}
                >
                  <Square size={32} />
                </IconButton>
              )}

              {audioBlob && !isRecording && (
                <Stack spacing={2} alignItems="center">
                  <IconButton
                    onClick={playRecording}
                    disabled={isPlaying}
                    sx={{
                      backgroundColor: "#3b82f6",
                      color: "#fff",
                      width: 48,
                      height: 48,
                      "&:hover": { backgroundColor: "#2563eb" },
                      opacity: isPlaying ? 0.5 : 1,
                    }}
                  >
                    <Play size={24} />
                  </IconButton>
                  <Stack direction="row" spacing={2}>
                    <Button
                      variant="outlined"
                      color="error"
                      onClick={startRecording}
                    >
                      Re-record
                    </Button>
                    <Button
                      variant="contained"
                      color="success"
                      onClick={saveRecording}
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <CircularProgress size={20} />
                      ) : (
                        "Save & Continue"
                      )}
                    </Button>
                  </Stack>
                </Stack>
              )}

              <Typography variant="body2" color="text.secondary" mt={2}>
                {isRecording
                  ? "Recording... Tap stop when finished"
                  : audioBlob
                  ? "Tap play to review your recording"
                  : "Tap the microphone to start recording"}
              </Typography>
            </Box>
          </Paper>

          {/* Navigation */}
          <Box display="flex" justifyContent="space-between">
            <Button
              onClick={goToPreviousPhrase}
              disabled={currentPhraseIndex === 0}
              startIcon={<ArrowLeft size={16} />}
              variant="outlined"
              sx={{
                color: "#4b5563",
                "&:hover": { color: "#111827" },
                opacity: currentPhraseIndex === 0 ? 0.5 : 1,
              }}
            >
              Previous
            </Button>

            <Button
              onClick={goToNextPhrase}
              // disabled={currentPhraseIndex === selectedSet.phrases.length - 1}
              endIcon={<ArrowRight size={16} />}
              variant="outlined"
              sx={{
                color:
                  currentPhraseIndex === selectedSet.phrases.length - 1
                    ? "red"
                    : "#4b5563",
                "&:hover": { color: "#111827" },
                // opacity:
                //   currentPhraseIndex == selectedSet.phrases.length - 1
                //     ? 0.5
                //     : 1,
              }}
            >
              {currentPhraseIndex === selectedSet.phrases.length - 1
                ? "Exit"
                : "Next"}
            </Button>
          </Box>
        </Box>

        <audio ref={audioRef} hidden />
      </Box>
    );
  }

  return null;
};

export default PhraseRecorderApp;
