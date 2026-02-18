import {
  Box,
  Avatar,
  Typography,
  LinearProgress,
  Paper,
  Grid,
  Tooltip,
  IconButton,
} from "@mui/material";
import HomeView from "../pages/HomeView";
import { useState } from "react";
import { Edit, Trash ,MailCheck } from "lucide-react";
import maleImg from "../assets/Male.jpg";
import femaleImg from "../assets/female.jpg";
import othersImg from "../assets/others.jpg";
import { Icon } from '@iconify/react';


const PatientCard = ({ patient, onClick, onDelete, onEdit ,handleSubmit}) => {
  const {
    name,
    age,
    gender,
    ailment,
    severity,
    total_progress: progress,
  } = patient;

  const [showEmail, setShowEmail] = useState(false);
  const severityColor =
    {
      Mild: "green",
      Moderate: "orange",
      Severe: "red",
    }[severity] || "gray";

  const handleClick = () => {
    onClick(patient);
  };
  let AvatarSrc = "";

  switch (gender) {
    case "Male":
      AvatarSrc = maleImg;
      break;
    case "Female":
      AvatarSrc = femaleImg;
      break;
    case "Other":
      AvatarSrc = othersImg; // AvatarSrc = name?.charAt(0).toUpperCase() || "";
      break;
    default:
      AvatarSrc = "";
  }


  return (
    <>
      <Paper
        elevation={2}
        sx={{
          p: 2,
          borderRadius: 3,
          mb: 2,
          cursor: "pointer",
        }}
        onClick={handleClick}
      >
        <Grid container>
          <Grid item size={{ xs: 12, md: 12 }}>
            <Box
              display="flex"
              alignItems="center"
              justifyContent="space-between"
            >
              <Box display="flex" alignItems="center">
                <Avatar
                  sx={{
                    width: 50,
                    height: 50,
                    mr: 2,
                    objectFit: "cover",
                    borderRadius: "50%", // make sure it's a circle
                    overflow: "hidden",
                  }}
                  src={
                    gender === "Male" || gender === "Female"
                      ? AvatarSrc
                      : undefined
                  }
                  alt={gender}
                >
                  {gender === "Other" && name?.[0]?.toUpperCase()}
                </Avatar>
                <Box display="flex" alignItems="center" gap={2}>
                  <Typography variant="body2" fontWeight="bold">
                    {name}
                  </Typography>
                  <Typography variant="body2">
                    {age} years, {gender}
                  </Typography>
                </Box>
              </Box>
              <Box display="flex" gap={1}>
                <Tooltip title="Edit">
                <Edit
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(patient);
                  }}
                />
                </Tooltip>
                   <Tooltip title="Delete">
                <Trash
                  color="red"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(patient.patient_id);
                  }}
                />
                </Tooltip>
              {/* <Tooltip title="Send Email">
             <span
    onClick={(e) => {
      e.stopPropagation();
    }}
    style={{margin:0,padding:0}}
  >
    <IconButton
      onClick={(e) => {
        e.stopPropagation();
        handleSubmit(patient);
      }}
      sx={{ p: 0, m: 0,color: "green" }}
      disabled={progress !== 100}
    >
      <Icon icon="ri:mail-check-line" />
    </IconButton>
  </span>
                </Tooltip> */}
              </Box>
            </Box>
          </Grid>
        </Grid>
        <Grid container>
          <Grid item size={{ xs: 4, md: 4 }}>
            <Box display="flex" alignItems="center" pt={1}>
              <Box>
                <Typography variant="body2" fontWeight="bold">
                  Ailment:
                </Typography>
                <Typography variant="body2">Severity:</Typography>
              </Box>
            </Box>
          </Grid>
          <Grid item size={{ xs: 8, md: 8 }} pt={1}>
            <Typography variant="body2" fontWeight="bold" align="right">
              {ailment}
            </Typography>
            <Typography
              variant="body2"
              sx={{ color: severityColor }}
              align="right"
            >
              {severity}
            </Typography>
          </Grid>
        </Grid>
        <Box mt={2}>
          <Typography variant="body2" color="text.secondary" mb={0.5}>
            Progress
          </Typography>
          <LinearProgress variant="determinate" value={progress} />
        </Box>
      </Paper>
    </>
  );
};
export default PatientCard;
