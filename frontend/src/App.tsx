import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { RequireAuth, RoleRedirect } from "@/auth/RequireAuth";
import DashboardPage from "@/pages/DashboardPage";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";
import LoginPage from "@/pages/LoginPage";
import ResetPasswordPage from "@/pages/ResetPasswordPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route path="/" element={<RequireAuth><RoleRedirect /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth roles={["admin"]}><DashboardPage title="Admin" /></RequireAuth>} />
        <Route path="/manager" element={<RequireAuth roles={["manager"]}><DashboardPage title="Manager dashboard" /></RequireAuth>} />
        <Route path="/supervisor" element={<RequireAuth roles={["supervisor"]}><DashboardPage title="Review queue" /></RequireAuth>} />
        <Route path="/worker" element={<RequireAuth roles={["worker"]}><DashboardPage title="My tasks" /></RequireAuth>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
