import { Navigate } from "react-router-dom";
import authService from "../services/authService";

// Only the all-plants account may open these pages (the server checks this too).
function SystemRoute({ children }) {
  if (!authService.isAuthenticated()) return <Navigate to="/admin/login" replace />;
  if (authService.getRole() !== "SYSTEM") return <Navigate to="/admin/dashboard" replace />;
  return children;
}

export default SystemRoute;
