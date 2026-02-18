import React, { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import CryptoJS from "crypto-js";
import { auth, provider } from "../components/FirebaseConfig";
import { Box, Button, Paper } from "@mui/material";
import { Icon } from "@iconify/react";
import { BASEURL } from "../utils/BaseUrl";
import loginImg from "../assets/loginImg.jpg";

const Login = () => {
  const navigate = useNavigate();
  const secureKey = import.meta.env.VITE_SECURE_KEY;
  const provider = new GoogleAuthProvider();
  const handleGoogleLogin = async () => {
    try {
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(auth, provider);
      const data = result?.user;

      const user = data?.providerData[0];
      console.log(user, "user");

      const response = await loginAPI(user);
      if (response?.success) {
        const encryptedData = CryptoJS.AES.encrypt(
          JSON.stringify(user),
          secureKey
        ).toString();
        localStorage.setItem("user", encryptedData);
        navigate("/home");
      }
    } catch (error) {
      console.error("Error during login:", error);
    }
  };

  const loginAPI = async (payload) => {
    try {
      const response = await fetch(BASEURL + "signup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: payload.email,
          name: payload.displayName,
          slp_id: payload.uid,
        }),
      });
      return await response.json();
    } catch (error) {
      console.error("Error during API call:", error);
      throw error;
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
      }}
    >
      <Paper sx={{ borderRadius: "20" }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: 2,
            minHeight: "5dvh",
          }}
        >
          <h2>Welcome to speechAId</h2>
          <p>Phrase Card Recorder</p>
          <p>Please log in to continue</p>
          <Button
            variant="contained"
            color="secondary"
            sx={{ textTransform: "none" }}
            onClick={handleGoogleLogin}
          >
            <Icon icon="devicon:google" style={{ marginRight: 10 }}></Icon> Log
            In with Google{" "}
          </Button>
        </Box>
      </Paper>
    </Box>
  );
};

export default Login;
