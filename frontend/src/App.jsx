import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import AgentPage from "./pages/AgentPage";
import CustomerPage from "./pages/CustomerPage";
import Landing from "./pages/Landing";
import Login from "./pages/Login";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route
        path="/customer"
        element={<ProtectedRoute role="customer"><CustomerPage /></ProtectedRoute>}
      />
      <Route
        path="/agent"
        element={<ProtectedRoute role="agent"><AgentPage /></ProtectedRoute>}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}