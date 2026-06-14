import { Outlet } from "react-router-dom";
import { AppSidebar } from "./AppSidebar";
import { useAuth } from "./AuthProvider";
import { NotificationBell } from "./NotificationBell";
import { AIAssistant } from "./AIAssistant";
import { Loader2 } from "lucide-react";

export function AppLayout() {
  const { loading, role } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AppSidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        {role === "admin" && (
          <div className="flex items-center justify-end px-4 py-2 border-b bg-card/50">
            <NotificationBell />
          </div>
        )}
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="lg:hidden h-10" />
          <Outlet />
        </main>
      </div>
      {role === "admin" && <AIAssistant />}
    </div>
  );
}
