import { BrowserRouter, Routes, Route } from "react-router-dom";

import EmployeeLogin from "./pages/EmployeeLogin";
import EmployeeDashboard from "./pages/EmployeeDashboard";
import EmployeeFeedbackForm from "./pages/EmployeeFeedbackForm";

import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import AdminCreateTraining from "./pages/AdminCreateTraining";
import AdminTrainingDetail from "./pages/AdminTrainingDetail";
import AdminTrainers from "./pages/AdminTrainers";
import ConsoleTrainings from "./pages/ConsoleTrainings";
import ConsoleActivity from "./pages/ConsoleActivity";
import AdminAnalysis from "./pages/AdminAnalysis";
import AdminPasswordReset from "./pages/AdminPasswordReset";

import NotFound from "./pages/NotFound";
import ProtectedRoute from "./components/ProtectedRoute";
import SystemRoute from "./components/SystemRoute";
function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Employee */}
        <Route path="/" element={<EmployeeLogin />} />
        <Route
          path="/employee/dashboard"
          element={
            <ProtectedRoute role="employee">
              <EmployeeDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employee/feedback/:id"
          element={
            <ProtectedRoute role="employee">
              <EmployeeFeedbackForm />
            </ProtectedRoute>
          }
        />

        {/* Admin */}
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/trainings/new"
          element={
            <ProtectedRoute>
              <AdminCreateTraining />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/trainers"
          element={
            <ProtectedRoute>
              <AdminTrainers />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/trainings/:id"
          element={
            <ProtectedRoute>
              <AdminTrainingDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/analysis"
          element={
            <ProtectedRoute>
              <AdminAnalysis />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/password-reset"
          element={
            <ProtectedRoute>
              <AdminPasswordReset />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/console"
          element={
            <SystemRoute>
              <ConsoleTrainings />
            </SystemRoute>
          }
        />
        <Route
          path="/admin/console/activity"
          element={
            <SystemRoute>
              <ConsoleActivity />
            </SystemRoute>
          }
        />
        <Route
          path="/admin/console/analysis"
          element={
            <SystemRoute>
              <AdminAnalysis />
            </SystemRoute>
          }
        />
        <Route
          path="/admin/console/trainers"
          element={
            <SystemRoute>
              <AdminTrainers />
            </SystemRoute>
          }
        />
        <Route
          path="/admin/console/password-reset"
          element={
            <SystemRoute>
              <AdminPasswordReset />
            </SystemRoute>
          }
        />
        <Route
          path="/admin/console/trainings/new"
          element={
            <SystemRoute>
              <AdminCreateTraining />
            </SystemRoute>
          }
        />
        <Route
          path="/admin/console/trainings/:id"
          element={
            <SystemRoute>
              <AdminTrainingDetail />
            </SystemRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
