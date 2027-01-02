import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { RequireAuth, RoleRedirect } from "@/auth/RequireAuth";
import ActivityPage from "@/pages/admin/ActivityPage";
import PeoplePage from "@/pages/admin/PeoplePage";
import TeamsPage from "@/pages/admin/TeamsPage";
import DashboardPage from "@/pages/DashboardPage";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";
import LoginPage from "@/pages/LoginPage";
import ProfilePage from "@/pages/ProfilePage";
import RegisterPage from "@/pages/RegisterPage";
import ResetPasswordPage from "@/pages/ResetPasswordPage";
import NewTaskPage from "@/pages/tasks/NewTaskPage";
import ProofPage from "@/pages/tasks/ProofPage";
import ReviewPage from "@/pages/tasks/ReviewPage";
import ReviewQueuePage from "@/pages/tasks/ReviewQueuePage";
import TaskDetailPage from "@/pages/tasks/TaskDetailPage";
import TasksPage from "@/pages/tasks/TasksPage";
import WorkerTasksPage from "@/pages/tasks/WorkerTasksPage";

// The home page has its own fonts and 3D scene, so people inside the app never download them.
const LandingPage = lazy(() => import("@/pages/LandingPage"));

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Suspense fallback={null}><LandingPage /></Suspense>} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route path="/app" element={<RequireAuth><RoleRedirect /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth roles={["admin"]}><DashboardPage title="Admin" /></RequireAuth>} />
        <Route path="/admin/people" element={<RequireAuth roles={["admin"]}><PeoplePage /></RequireAuth>} />
        <Route path="/admin/teams" element={<RequireAuth roles={["admin"]}><TeamsPage /></RequireAuth>} />
        <Route path="/admin/activity" element={<RequireAuth roles={["admin"]}><ActivityPage /></RequireAuth>} />
        <Route path="/manager" element={<RequireAuth roles={["manager"]}><DashboardPage title="Manager dashboard" /></RequireAuth>} />
        <Route path="/supervisor" element={<RequireAuth roles={["supervisor"]}><ReviewQueuePage /></RequireAuth>} />
        <Route path="/worker" element={<RequireAuth roles={["worker"]}><WorkerTasksPage /></RequireAuth>} />

        <Route path="/tasks" element={<RequireAuth roles={["admin", "manager", "supervisor"]}><TasksPage /></RequireAuth>} />
        <Route path="/tasks/new" element={<RequireAuth roles={["admin", "manager"]}><NewTaskPage /></RequireAuth>} />
        <Route path="/tasks/:id" element={<RequireAuth><TaskDetailPage /></RequireAuth>} />
        <Route path="/tasks/:id/proof" element={<RequireAuth roles={["worker"]}><ProofPage /></RequireAuth>} />
        <Route path="/tasks/:id/review" element={<RequireAuth roles={["admin", "manager", "supervisor"]}><ReviewPage /></RequireAuth>} />

        <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
