import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard, FolderKanban, ClipboardList, Receipt,
  Landmark, FileText, CreditCard, ShieldCheck, Users2,
  HardHat, TrendingUp, Settings, Activity, Lock, Menu, X,
  Building2, PieChart, LogOut
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth, type AppRole } from "@/components/AuthProvider";

interface NavItem {
  label: string;
  path: string;
  icon: React.ElementType;
  /** Which roles can see this nav item. Omit = all roles */
  roles?: AppRole[];
}

const navItems: NavItem[] = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { label: "Projects", path: "/projects", icon: FolderKanban },
  { label: "Work Logs", path: "/work-logs", icon: ClipboardList },
  { label: "Expenses", path: "/expenses", icon: Receipt, roles: ["admin", "manager"] },
  { label: "Borrowings", path: "/borrowings", icon: Landmark, roles: ["admin"] },
  { label: "Client Billing", path: "/billing", icon: FileText, roles: ["admin", "manager"] },
  { label: "Payments", path: "/payments", icon: CreditCard, roles: ["admin", "manager"] },
  { label: "Retention", path: "/retention", icon: ShieldCheck, roles: ["admin", "manager"] },
  { label: "Vendors", path: "/vendors", icon: HardHat, roles: ["admin", "manager"] },
  { label: "Profit Sharing", path: "/profit-sharing", icon: TrendingUp, roles: ["admin"] },
  { label: "Reports", path: "/reports", icon: PieChart, roles: ["admin", "manager"] },
  { label: "Users", path: "/users", icon: Users2, roles: ["admin"] },
  { label: "Permissions", path: "/permissions", icon: Lock, roles: ["admin"] },
  { label: "Activity Log", path: "/activity-log", icon: Activity, roles: ["admin", "manager"] },
  { label: "Settings", path: "/settings", icon: Settings, roles: ["admin"] },
];

export function AppSidebar() {
  const location = useLocation();
  const { user, signOut, role } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) => location.pathname === path || location.pathname.startsWith(path + "/");

  const fullName = user?.user_metadata?.full_name || user?.email || "User";
  const initials = fullName
    .split(" ")
    .map((w: string) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const roleLabel = role === "admin" ? "Administrator" : role === "manager" ? "Manager" : "Viewer";

  // Filter nav items by role
  const visibleNavItems = navItems.filter(item => {
    if (!item.roles) return true; // visible to all
    return item.roles.includes(role);
  });

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-sidebar-border">
        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary">
          <Building2 className="w-5 h-5 text-primary-foreground" />
        </div>
        {!collapsed && (
          <div>
            <h1 className="text-sm font-bold text-sidebar-accent-foreground tracking-tight">ContractFlow</h1>
            <p className="text-[10px] text-sidebar-foreground uppercase tracking-widest">ERP System</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto scrollbar-thin py-3 px-3 space-y-0.5">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150",
                active
                  ? "bg-sidebar-accent text-primary"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <Icon className={cn("w-[18px] h-[18px] shrink-0", active && "text-primary")} />
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* User + Logout */}
      {!collapsed && (
        <div className="border-t border-sidebar-border p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-sidebar-accent flex items-center justify-center text-xs font-semibold text-sidebar-accent-foreground shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-sidebar-accent-foreground truncate">{fullName}</p>
                <p className="text-[10px] text-sidebar-foreground">{roleLabel}</p>
              </div>
            </div>
            <button
              onClick={signOut}
              className="p-1.5 rounded-md text-sidebar-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile toggle */}
      <button
        onClick={() => setMobileOpen(true)}
        className="fixed top-4 left-4 z-50 lg:hidden p-2 rounded-lg bg-card border shadow-sm"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMobileOpen(false)}>
          <div className="absolute inset-0 bg-foreground/30 backdrop-blur-sm" />
        </div>
      )}

      {/* Mobile sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-sidebar transform transition-transform duration-200 lg:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <button
          onClick={() => setMobileOpen(false)}
          className="absolute top-4 right-4 text-sidebar-foreground hover:text-sidebar-accent-foreground"
        >
          <X className="w-5 h-5" />
        </button>
        <SidebarContent />
      </aside>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col bg-sidebar border-r border-sidebar-border shrink-0 transition-all duration-200",
          collapsed ? "w-16" : "w-60"
        )}
      >
        <SidebarContent />
      </aside>
    </>
  );
}
