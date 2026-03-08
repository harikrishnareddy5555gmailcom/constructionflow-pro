import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/components/AuthProvider";
import { AppLayout } from "@/components/AppLayout";
import { RoleGuard } from "@/components/RoleGuard";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import ExpensesPage from "./pages/ExpensesPage";
import BorrowingsPage from "./pages/BorrowingsPage";
import BillingPage from "./pages/BillingPage";
import PaymentsPage from "./pages/PaymentsPage";
import RetentionPage from "./pages/RetentionPage";
import VendorsPage from "./pages/VendorsPage";
import WorkLogsPage from "./pages/WorkLogsPage";
import ProfitSharingPage from "./pages/ProfitSharingPage";
import ReportsPage from "./pages/ReportsPage";
import UsersPage from "./pages/UsersPage";
import PermissionsPage from "./pages/PermissionsPage";
import ActivityLogPage from "./pages/ActivityLogPage";
import SettingsPage from "./pages/SettingsPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route element={<AppLayout />}>
              {/* All roles */}
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />} />
              <Route path="/work-logs" element={<WorkLogsPage />} />

              {/* Admin + Manager */}
              <Route path="/expenses" element={<RoleGuard allowedRoles={["admin", "manager"]}><ExpensesPage /></RoleGuard>} />
              <Route path="/billing" element={<RoleGuard allowedRoles={["admin", "manager"]}><BillingPage /></RoleGuard>} />
              <Route path="/payments" element={<RoleGuard allowedRoles={["admin", "manager"]}><PaymentsPage /></RoleGuard>} />
              <Route path="/retention" element={<RoleGuard allowedRoles={["admin", "manager"]}><RetentionPage /></RoleGuard>} />
              <Route path="/vendors" element={<RoleGuard allowedRoles={["admin", "manager"]}><VendorsPage /></RoleGuard>} />
              <Route path="/reports" element={<RoleGuard allowedRoles={["admin", "manager"]}><ReportsPage /></RoleGuard>} />
              <Route path="/activity-log" element={<RoleGuard allowedRoles={["admin", "manager"]}><ActivityLogPage /></RoleGuard>} />

              {/* Admin only */}
              <Route path="/borrowings" element={<RoleGuard allowedRoles={["admin"]}><BorrowingsPage /></RoleGuard>} />
              <Route path="/profit-sharing" element={<RoleGuard allowedRoles={["admin"]}><ProfitSharingPage /></RoleGuard>} />
              <Route path="/users" element={<RoleGuard allowedRoles={["admin"]}><UsersPage /></RoleGuard>} />
              <Route path="/permissions" element={<RoleGuard allowedRoles={["admin"]}><PermissionsPage /></RoleGuard>} />
              <Route path="/settings" element={<RoleGuard allowedRoles={["admin"]}><SettingsPage /></RoleGuard>} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
