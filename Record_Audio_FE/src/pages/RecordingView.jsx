// components/RecordingView.jsx
import {
  Box,
  Typography,
  IconButton,
  Paper,
  Stack,
  Button,
  CircularProgress,
  LinearProgress,
} from "@mui/material";
import { ArrowLeft, ArrowRight, Mic, Square, Volume2 } from "lucide-react";

import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import Header from "../components/Header";
import useFetch from "../hooks/usefetch";
import RecordingImg from "../assets/Recording.png";

const RecordingView = ({ setSelectedSet, slpId, selectedPatient }) => {
  const location = useLocation();
  const selectedSet = location.state?.selectedSet;
  const completedPhraseIds = location.state?.completedPhraseIds || [];

  const [localCompletedIds, setLocalCompletedIds] = useState(
    new Set(completedPhraseIds)
  );

  const startIndex = location.state?.startIndex ?? 0;
  const [currentIndex, setCurrentIndex] = useState(startIndex);

  const { id: patientId } = useParams();
  const navigate = useNavigate();

  const { fetchData, loading, data } = useFetch();
  const { fetchData: UploadAudio } = useFetch();
  const { fetchData: AudioPlayBack } = useFetch();

  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [audioPlayBackLoading, setAudioPlayBackLoading] = useState(false);

  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);

  const prevSetId = useRef(null);

  // ✅ Cleanup mic on page unload
  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current?.stream) {
        mediaRecorderRef.current.stream
          .getTracks()
          .forEach((track) => track.stop());
      }
    };
  }, []);

  // Fetch phrase list
  useEffect(() => {
    if (!selectedSet?.set_id) return;
    if (prevSetId.current === selectedSet.set_id) return;

    prevSetId.current = selectedSet.set_id;

    fetchData({
      endpoint: "get_phrases",
      body: { set_id: selectedSet.set_id },
    });
  }, [selectedSet]);

  // Fetch reference playback audio
  useEffect(() => {
    const phraseId = data?.phrases?.[currentIndex]?.phrases_id;

    if (!phraseId || !selectedSet?.set_id) {
      setAudioUrl(null);
      return;
    }

    setAudioPlayBackLoading(true);

    AudioPlayBack({
      endpoint: "get_audio_playback_url",
      body: {
        slp_id: slpId,
        patient_id: patientId,
        set_id: selectedSet.set_id,
        phrase_id: phraseId,
      },
    })
      .then((res) => {
        if (res?.url) {
          return fetch(res.url)
            .then((r) => r.blob())
            .then((blob) => setAudioUrl(blob));
        }
        setAudioUrl(null);
      })
      .catch(() => setAudioUrl(null))
      .finally(() => setAudioPlayBackLoading(false));
  }, [currentIndex, selectedSet, data]);

  // Start recording
  const startRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    recordedChunksRef.current = [];
    const mediaRecorder = new MediaRecorder(stream);

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) recordedChunksRef.current.push(event.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: "audio/mp3" });
      setAudioBlob(blob);
    };

    mediaRecorderRef.current = mediaRecorder;
    mediaRecorder.start();
    setIsRecording(true);
  };

  // STOP recording + fully stop microphone
  const stopRecording = () => {
    if (mediaRecorderRef.current?.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }

    setIsRecording(false);

    // 🔥 Fully release microphone hardware
    if (mediaRecorderRef.current?.stream) {
      mediaRecorderRef.current.stream
        .getTracks()
        .forEach((track) => track.stop());
    }
  };

  // Save local recording status
  const saveRecordedPhrase = (slpId, patientId, setId, phraseId) => {
    const key = "recordedPhrases";
    const recorded = JSON.parse(localStorage.getItem(key) || "{}");

    recorded[slpId] = recorded[slpId] || {};
    recorded[slpId][patientId] = recorded[slpId][patientId] || {};
    recorded[slpId][patientId][setId] =
      recorded[slpId][patientId][setId] || [];

    if (!recorded[slpId][patientId][setId].includes(phraseId)) {
      recorded[slpId][patientId][setId].push(String(currentIndex + 1));

      setLocalCompletedIds(
        (prev) => new Set(prev).add(String(currentIndex + 1))
      );
    }

    localStorage.setItem(key, JSON.stringify(recorded));
  };

  // Upload audio to backend
  const AudioUpload = () => {
    const formData = new FormData();
    formData.append("file", audioBlob);
    formData.append("slp_id", slpId);
    formData.append("patient_id", patientId);
    formData.append("set_id", selectedSet?.set_id);
    formData.append("phrase_id", data?.phrases[currentIndex]?.phrases_id);

    UploadAudio({
      endpoint: "audio_upload",
      body: formData,
    }).then((res) => {
      if (res?.success) {
        saveRecordedPhrase(
          slpId,
          patientId,
          selectedSet.set_id,
          data?.phrases[currentIndex]?.phrases_id
        );
        goToNextPhrase();
        setAudioBlob(null);
      }
    });
  };

  const saveRecording = () => {
    if (audioBlob) AudioUpload();
    else goToNextPhrase();
  };

  const goToNextPhrase = () => {
    if (currentIndex >= selectedSet.total_phrases - 1) {
      navigate(`/home/${patientId}`);
      setSelectedSet(null);
    } else {
      setCurrentIndex((prev) => prev + 1);
      setAudioBlob(null);
    }
  };

  const goToPreviousPhrase = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setAudioBlob(null);
    }
  };

  const exitToHome = () => {
    navigate(`/home/${patientId}`);
    setSelectedSet(null);
  };

  // 🔳 SMALLER phrase squares
  const gridStyles = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(18px, 1fr))",
    gap: "4px",
    marginBottom: "20px",
  };

  return (
    <Box
      minHeight="100vh"
      sx={{ backgroundImage: `url('${RecordingImg}')` }}
    >
      <Header data={{ ...selectedSet, ...selectedPatient }} isPatinet={true} />

      {/* TOP BAR */}
      <Box
        px={2}
        py={1.5}
        display="flex"
        alignItems="center"
        justifyContent="space-between"
      >
        <IconButton onClick={exitToHome}>
          <ArrowLeft />
        </IconButton>

        <Box textAlign="center">
          <Typography variant="h6">{data?.name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {currentIndex + 1} of {selectedSet?.total_phrases}
          </Typography>
        </Box>

        <Box width={24} />
      </Box>

      {loading && <CircularProgress />}

      {data && (
        <Box p={2}>
          {/* Progress Bar */}
          <LinearProgress
            variant="determinate"
            value={((currentIndex + 1) / selectedSet.total_phrases) * 100}
            sx={{ height: 8, borderRadius: 4, mb: 2 }}
          />

          {/* Phrase Cubes */}
          <Box sx={gridStyles}>
            {Array.from({ length: selectedSet.total_phrases }).map((_, idx) => {
              const phraseNumber = idx + 1;
              const isCompleted = localCompletedIds.has(String(phraseNumber));

              return (
                <Box
                  key={idx}
                  onClick={() => setCurrentIndex(idx)}
                  sx={{
                    width: "100%",
                    paddingTop: "100%",
                    backgroundColor: isCompleted ? "#10b981" : "#e5e7eb",
                    borderRadius: "3px",
                    border: "1px solid #cbd5e1",
                    cursor: "pointer",
                  }}
                ></Box>
              );
            })}
          </Box>

          {/* Phrase Display */}
          <Paper elevation={1} sx={{ p: 2, mb: 3 }}>
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="center"
              mb={1}
            >
              <Volume2 size={20} color="#6b7280" />
              <Typography variant="body2" ml={1}>
                Read this phrase aloud:
              </Typography>
            </Stack>

            <Typography variant="h6" textAlign="center">
              {data?.phrases[currentIndex]?.phrases_name}
            </Typography>
          </Paper>

          {/* Audio Player */}
          <Paper elevation={1} sx={{ p: 2, mb: 2, textAlign: "center" }}>
            {audioPlayBackLoading && <CircularProgress />}

            {(audioBlob || audioUrl) &&
              !isRecording &&
              !audioPlayBackLoading && (
                <Stack spacing={2} alignItems="center">
                  <audio
                    controls
                    src={URL.createObjectURL(audioBlob || audioUrl)}
                  />

                  <Stack direction="row" spacing={2}>
                    <Button variant="outlined" color="error" onClick={startRecording}>
                      Re-record
                    </Button>
                    <Button
                      variant="contained"
                      color="success"
                      onClick={saveRecording}
                    >
                      Save & Continue
                    </Button>
                  </Stack>
                </Stack>
              )}
          </Paper>

          {/* Navigation */}
          <Box display="flex" justifyContent="space-between">
            <Button
              onClick={goToPreviousPhrase}
              disabled={currentIndex === 0}
              startIcon={<ArrowLeft />}
            >
              Previous
            </Button>

            <Button onClick={saveRecording} endIcon={<ArrowRight />}>
              {currentIndex === selectedSet.total_phrases - 1
                ? "Finish"
                : "Next"}
            </Button>
          </Box>

          {/* 🎤 MIC BUTTON */}
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              mt: 2,
              mb: 4, // mic stays higher (visible even on long scroll)
            }}
          >
            <Box
              onClick={isRecording ? stopRecording : startRecording}
              sx={{
                width: 78,
                height: 78,
                borderRadius: "50%",
                backgroundColor: "#ef4444",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                cursor: "pointer",
                boxShadow: "0px 6px 18px rgba(0,0,0,0.25)",
                transition: "all 0.2s ease",
                outline: "none",
                "&:active": { transform: "scale(0.95)" },
                ...(isRecording && {
                  transform: "scale(1.07)",
                  boxShadow: "0 0 18px rgba(239, 68, 68, 0.7)",
                }),
              }}
            >
              {isRecording ? (
                <Square size={34} color="white" />
              ) : (
                <Mic size={34} color="white" />
              )}
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  );
};

export default RecordingView;
