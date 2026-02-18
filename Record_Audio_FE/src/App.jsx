import "./App.css";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import { CircularProgress } from "@mui/material";

function App() {
  const DashBoard = lazy(() => import("./pages/DashBoard"));
  const Login = lazy(() => import("./pages/Login"));
  return (
    <>
      <Router>
        <Suspense fallback={<CircularProgress />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<DashBoard />} />
            <Route path="/home" element={<DashBoard />} />
            <Route path="/home/:id" element={<DashBoard />} />
            <Route path="/home/:id/:setId" element={<DashBoard />} />
          </Routes>
        </Suspense>
      </Router>
    </>
  );
}

export default App;
