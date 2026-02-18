// components/AddPatientDialog.jsx
import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  Grid,
} from "@mui/material";

const initialForm = {
  name: "",
  age: "",
  gender: "",
  ailment: "",
  severity: "",
  clinic_name: "",
  phone_number: "",
  email: "",
  state: "",
  city: "",
  preferred_language: "",
};

const AddPatientDialog = ({ open, onClose, onSubmit, patientData }) => {
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (patientData) {
      setForm(patientData);
    } else {
      setForm(initialForm);
    }
    setErrors({});
  }, [open]);

  // Dropdown options
  const ailmentOptions = [
    "Dysarthria",
    "Apraxia",
    "Fluency disorder",
    "Head/Neck Cancer",
    "Craniofacial abnormality",
    "Others",
  ];

  const genderOptions = ["Male", "Female", "Female", "Other"];

  const severityOptions = ["Mild", "Moderate", "Severe", "Profound"];

  const languageOptions = [
    "English",
    "Hindi",
    "Telugu",
    "Tamil",
    "Kannada",
    "Malayalam",
    "Bengali",
    "Marathi",
  ];

  const stateOptions = [
    "Andhra Pradesh",
    "Telangana",
    "Tamil Nadu",
    "Karnataka",
    "Kerala",
    "Maharashtra",
    "Delhi",
    "West Bengal",
    "Other",
  ];

  // Validation rules
  const validationSchema = {
    name: { required: true, message: "Name is required" },
    gender: { required: true, message: "Gender is required" },
    age: {
      required: true,
      validate: (v) => Number(v) > 0,
      message: "Valid age is required",
    },
    phone_number: {
      required: false,
      validate: (v) => !v || /^\d{10}$/.test(v),
      message: "Phone number must be 10 digits",
    },
    email: {
      required: false,
      validate: (v) => !v || /\S+@\S+\.\S+/.test(v),
      message: "Invalid email format",
    },
    clinic_name: { required: true, message: "Clinic name is required" },
    ailment: { required: true, message: "Ailment is required" },
    severity: { required: true, message: "Severity is required" },
    state: { required: true, message: "State is required" },
    city: { required: true, message: "City is required" },
    preferred_language: {
      required: true,
      message: "Preferred language is required",
    },
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({ ...prev, [name]: value }));

    // Clear errors when typing
    if (errors[name]) {
      setErrors((prev) => {
        const { [name]: removed, ...rest } = prev;
        return rest;
      });
    }
  };

  // Submit handler
  const handleSubmit = () => {
    let newErrors = {};

    for (const key in validationSchema) {
      const rule = validationSchema[key];
      const value = form[key];

      if (
        (rule.required && !value) ||
        (rule.validate && !rule.validate(value))
      ) {
        newErrors[key] = rule.message;
      }
    }

    if (Object.keys(newErrors).length) {
      setErrors(newErrors);
      return;
    }

    // Handle ailment custom input
    const updatedForm = {
      ...form,
      ailment:
        form.ailment === "Others" ? form.customAilment || "Others" : form.ailment,
    };

    delete updatedForm.customAilment;

    onSubmit(updatedForm);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{patientData ? "Edit Patient" : "Add Patient"}</DialogTitle>

      <DialogContent>
        <Grid container spacing={2} pt={1}>
          {/* Name + Gender */}
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Name"
              name="name"
              fullWidth
              size="small"
              value={form.name}
              onChange={handleChange}
              error={!!errors.name}
              helperText={errors.name}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              label="Gender"
              name="gender"
              fullWidth
              size="small"
              value={form.gender}
              onChange={handleChange}
              error={!!errors.gender}
              helperText={errors.gender}
            >
              {genderOptions.map((g) => (
                <MenuItem value={g} key={g}>
                  {g}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          {/* Age + Phone */}
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Age"
              name="age"
              type="number"
              fullWidth
              size="small"
              value={form.age}
              onChange={handleChange}
              error={!!errors.age}
              helperText={errors.age}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Phone Number"
              name="phone_number"
              type="tel"
              fullWidth
              size="small"
              value={form.phone_number}
              onChange={handleChange}
              error={!!errors.phone_number}
              helperText={errors.phone_number}
            />
          </Grid>

          {/* Email */}
          <Grid size={{ xs: 12 }}>
            <TextField
              label="Email Address"
              name="email"
              fullWidth
              size="small"
              value={form.email}
              onChange={handleChange}
              error={!!errors.email}
              helperText={errors.email}
            />
          </Grid>

          {/* State + City */}
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              label="State"
              name="state"
              fullWidth
              size="small"
              value={form.state}
              onChange={handleChange}
              error={!!errors.state}
              helperText={errors.state}
            >
              {stateOptions.map((st) => (
                <MenuItem value={st} key={st}>
                  {st}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="City"
              name="city"
              fullWidth
              size="small"
              value={form.city}
              onChange={handleChange}
              error={!!errors.city}
              helperText={errors.city}
            />
          </Grid>

          {/* Language */}
          <Grid size={{ xs: 12 }}>
            <TextField
              select
              label="Preferred Language"
              name="preferred_language"
              fullWidth
              size="small"
              value={form.preferred_language}
              onChange={handleChange}
              error={!!errors.preferred_language}
              helperText={errors.preferred_language}
            >
              {languageOptions.map((lang) => (
                <MenuItem value={lang} key={lang}>
                  {lang}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          {/* Ailment + Severity */}
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              label="Ailment"
              name="ailment"
              fullWidth
              size="small"
              value={form.ailment}
              onChange={handleChange}
              error={!!errors.ailment}
              helperText={errors.ailment}
            >
              {ailmentOptions.map((a) => (
                <MenuItem value={a} key={a}>
                  {a}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              label="Severity"
              name="severity"
              fullWidth
              size="small"
              value={form.severity}
              onChange={handleChange}
              error={!!errors.severity}
              helperText={errors.severity}
            >
              {severityOptions.map((s) => (
                <MenuItem value={s} key={s}>
                  {s}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          {/* Clinic Name */}
          <Grid size={{ xs: 12 }}>
            <TextField
              label="Clinic Name"
              name="clinic_name"
              fullWidth
              size="small"
              value={form.clinic_name}
              onChange={handleChange}
              error={!!errors.clinic_name}
              helperText={errors.clinic_name}
            />
          </Grid>
        </Grid>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={handleSubmit}>
          Submit
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddPatientDialog;
