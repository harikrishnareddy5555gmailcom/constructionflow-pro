import { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

export type AppRole = "admin" | "manager" | "supervisor";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  role: AppRole;
  profileName: string;
  signOut: () => Promise<void>;
  /** Can create/edit data (admin + manager) */
  canEdit: boolean;
  /** Can delete data and manage users (admin only) */
  canAdmin: boolean;
  /** Supervisor can add work logs + upload images */
  isSupervisor: boolean;
  /** Project IDs this user has access to (for manager/supervisor) */
  accessibleProjects: string[];
  refreshAccess: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  role: "supervisor",
  profileName: "",
  signOut: async () => {},
  canEdit: false,
  canAdmin: false,
  isSupervisor: false,
  accessibleProjects: [],
  refreshAccess: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<AppRole>("supervisor");
  const [profileName, setProfileName] = useState("");
  const [accessibleProjects, setAccessibleProjects] = useState<string[]>([]);
  const loadSequence = useRef(0);
  const navigate = useNavigate();
  const location = useLocation();

  const fetchRole = async (userId: string) => {
    const { data, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .single();
    if (error) console.error("Unable to load user role", error);
    return (data?.role as AppRole) || "supervisor";
  };

  const fetchProfile = async (userId: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", userId)
      .single();
    return data?.full_name || "";
  };

  const fetchAccess = async (userId: string) => {
    const { data } = await supabase
      .from("project_access")
      .select("project_id")
      .eq("user_id", userId);
    return (data || []).map(d => d.project_id);
  };

  const refreshAccess = async () => {
    if (user) {
      setAccessibleProjects(await fetchAccess(user.id));
    }
  };

  const applySession = async (nextSession: Session | null) => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setSession(nextSession);
    setUser(nextSession?.user ?? null);

    if (!nextSession?.user) {
      setRole("supervisor");
      setAccessibleProjects([]);
      setProfileName("");
      if (sequence === loadSequence.current) setLoading(false);
      return;
    }

    const [nextRole, nextAccess, nextProfileName] = await Promise.all([
      fetchRole(nextSession.user.id),
      fetchAccess(nextSession.user.id),
      fetchProfile(nextSession.user.id),
    ]);

    if (sequence !== loadSequence.current) return;
    setRole(nextRole);
    setAccessibleProjects(nextAccess);
    setProfileName(nextProfileName);
    setLoading(false);
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      void applySession(session);

      if (event === "SIGNED_OUT") {
        navigate("/login");
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => applySession(session));

    return () => subscription.unsubscribe();
  }, [navigate]);


  useEffect(() => {
    if (!loading && !session && location.pathname !== "/login") {
      navigate("/login");
    }
  }, [loading, session, location.pathname, navigate]);

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  const canEdit = role === "admin" || role === "manager";
  const canAdmin = role === "admin";
  const isSupervisor = role === "supervisor";

  return (
    <AuthContext.Provider value={{ user, session, loading, role, profileName, signOut, canEdit, canAdmin, isSupervisor, accessibleProjects, refreshAccess }}>
      {children}
    </AuthContext.Provider>
  );
}
