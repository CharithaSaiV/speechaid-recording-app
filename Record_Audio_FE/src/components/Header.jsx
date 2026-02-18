import { IconButton, Typography, Box, Avatar } from "@mui/material";
import { LogOut, Mic } from "lucide-react";
import { useNavigate } from "react-router-dom";
import logo from "../assets/logo.png";

const Header = ({ data, isPatinet }) => {
  const navigate = useNavigate();
  const Logout = () => {
    localStorage.clear();
    navigate("/login");
  };
  const gotToHome = () => {
    navigate("/home");
  };

  return (
    <Box
      bgcolor="white"
      boxShadow={1}
      px={2}
      py={1.5}
      display="flex"
      alignItems="center"
      justifyContent="space-between"
    >
      <Box display="flex" alignItems="center" gap={1.5}>
        <Avatar
          sx={{ width: 50, height: 50, mr: 2, cursor: "pointer" }}
          src={logo}
          onClick={gotToHome}
          alt="logo"
        />

        <Box>
          <Typography className="text-color" variant="h6" fontWeight={600}>
            {!isPatinet && "Patient Dashboard"}
          </Typography>

          <Typography className="text-color">
            {isPatinet
              ? `${data?.name?.toUpperCase()}, ${data?.age} ${data?.gender}`
              : `Welcome, Dr. ${data?.displayName}`}
            {isPatinet && (
              <span
                style={{
                  fontWeight: "bold",
                  color: "#1976d2",
                  marginLeft: "8px", // just for a little spacing
                }}
              >
                {data?.set_id?.toUpperCase()}
              </span>
            )}
          </Typography>
        </Box>
      </Box>

      <IconButton onClick={Logout}>
        <LogOut size={20} color="red" aria-label="logout" />
      </IconButton>
    </Box>
  );
};
export default Header;
