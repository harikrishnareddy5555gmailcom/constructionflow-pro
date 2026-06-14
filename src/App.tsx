import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/components/AuthProvider";
import { CompanyProvider } from "@/components/CompanyProvider";
import { AppLayout } from "@/components/AppLayout";
import { RoleGuard } from "@/components/RoleGuard";
import LoginPage from "./pages/LoginPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import ExpensesPage from "./pages/ExpensesPage";
import BorrowingsPage from "./pages/BorrowingsPage";
import MoneyTransfersPage from "./pages/MoneyTransfersPage";
import BillingPage from "./pages/BillingPage";
import PaymentsPage from "./pages/PaymentsPage";
import RetentionPage from "./pages/RetentionPage";
import VendorsPage from "./pages/VendorsPage";
import WorkLogsPage from "./pages/WorkLogsPage";
import ProfitSharingPage from "./pages/ProfitSharingPage";
import PartnerCapitalPage from "./pages/PartnerCapitalPage";
import PartnerDetailPage from "./pages/PartnerDetailPage";
import ReportsPage from "./pages/ReportsPage";
import UsersPage from "./pages/UsersPage";
import PermissionsPage from "./pages/PermissionsPage";
import ActivityLogPage from "./pages/ActivityLogPage";
import SettingsPage from "./pages/SettingsPage";
import ContractsPage from "./pages/ContractsPage";
import InstallPage from "./pages/InstallPage";
import AIAssistantPage from "./pages/AIAssistantPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
        <CompanyProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/install" element={<InstallPage />} />
            <Route path="/" element={<Navigate to="/projects" replace />} />
            <Route element={<AppLayout />}>
              {/* All roles: Projects + Work Logs (filtered by access) */}
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />} />
              <Route path="/work-logs" element={<WorkLogsPage />} />

              {/* Admin only */}
              <Route path="/dashboard" element={<RoleGuard allowedRoles={["admin"]}><DashboardPage /></RoleGuard>} />
              <Route path="/expenses" element={<RoleGuard allowedRoles={["admin"]}><ExpensesPage /></RoleGuard>} />
              <Route path="/billing" element={<RoleGuard allowedRoles={["admin"]}><BillingPage /></RoleGuard>} />
              <Route path="/payments" element={<RoleGuard allowedRoles={["admin"]}><PaymentsPage /></RoleGuard>} />
              <Route path="/retention" element={<RoleGuard allowedRoles={["admin"]}><RetentionPage /></RoleGuard>} />
              <Route path="/vendors" element={<RoleGuard allowedRoles={["admin"]}><VendorsPage /></RoleGuard>} />
              <Route path="/contracts" element={<RoleGuard allowedRoles={["admin"]}><ContractsPage /></RoleGuard>} />
              <Route path="/borrowings" element={<RoleGuard allowedRoles={["admin"]}><BorrowingsPage /></RoleGuard>} />
              <Route path="/money-transfers" element={<RoleGuard allowedRoles={["admin"]}><MoneyTransfersPage /></RoleGuard>} />
              <Route path="/partner-capital" element={<RoleGuard allowedRoles={["admin"]}><PartnerCapitalPage /></RoleGuard>} />
              <Route path="/partner-capital/:id" element={<RoleGuard allowedRoles={["admin"]}><PartnerDetailPage /></RoleGuard>} />
              <Route path="/profit-sharing" element={<RoleGuard allowedRoles={["admin"]}><ProfitSharingPage /></RoleGuard>} />
              <Route path="/reports" element={<RoleGuard allowedRoles={["admin"]}><ReportsPage /></RoleGuard>} />
              <Route path="/users" element={<RoleGuard allowedRoles={["admin"]}><UsersPage /></RoleGuard>} />
              <Route path="/permissions" element={<RoleGuard allowedRoles={["admin"]}><PermissionsPage /></RoleGuard>} />
              <Route path="/activity-log" element={<RoleGuard allowedRoles={["admin"]}><ActivityLogPage /></RoleGuard>} />
              <Route path="/ai-assistant" element={<RoleGuard allowedRoles={["admin"]}><AIAssistantPage /></RoleGuard>} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </CompanyProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
