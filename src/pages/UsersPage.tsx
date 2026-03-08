import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Users, Shield, UserPlus, FolderKanban } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type AppRole = "admin" | "manager" | "supervisor";

interface UserWithRole {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: AppRole;
  created_at: string;
}

const roleLabels: Record<AppRole, string> = {
  admin: "Admin",
  manager: "Manager",
  supervisor: "Supervisor",
};

const roleBadgeColors: Record<AppRole, string> = {
  admin: "bg-destructive/10 text-destructive border-destructive/20",
  manager: "bg-primary/10 text-primary border-primary/20",
  supervisor: "bg-accent/50 text-accent-foreground",
};

export default function UsersPage() {
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newRole, setNewRole] = useState<AppRole>("supervisor");

  const [editOpen, setEditOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserWithRole | null>(null);
  const [editRole, setEditRole] = useState<AppRole>("supervisor");

  // Project access management
  const [accessOpen, setAccessOpen] = useState(false);
  const [accessUser, setAccessUser] = useState<UserWithRole | null>(null);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [userProjectAccess, setUserProjectAccess] = useState<string[]>([]);

  const fetchData = async () => {
    setLoading(true);
    
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user?.id || null);
    
    if (user) {
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .single();
      setIsAdmin(roleData?.role === "admin");
    }

    const [{ data: profiles }, { data: roles }, { data: proj }] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at"),
      supabase.from("user_roles").select("*"),
      supabase.from("projects").select("id, name").order("name"),
    ]);

    setProjects(proj || []);

    const roleMap = (roles || []).reduce<Record<string, AppRole>>((acc, r) => {
      acc[r.user_id] = r.role as AppRole;
      return acc;
    }, {});

    const enriched: UserWithRole[] = (profiles || []).map((p) => ({
      id: p.id,
      full_name: p.full_name,
      email: p.email,
      phone: p.phone,
      role: roleMap[p.id] || "supervisor",
      created_at: p.created_at,
    }));

    setUsers(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleCreateUser = async () => {
    if (!newEmail || !newPassword || !newName) {
      toast.error("Fill in all required fields");
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email: newEmail,
      password: newPassword,
      options: {
        data: { full_name: newName },
      },
    });

    if (error) {
      toast.error(error.message);
      return;
    }

    if (data.user) {
      if (newPhone) {
        await supabase.from("profiles").update({ phone: newPhone }).eq("id", data.user.id);
      }
      if (newRole !== "supervisor") {
        await supabase.from("user_roles").update({ role: newRole }).eq("user_id", data.user.id);
      }
    }

    toast.success("User created successfully (confirmation email sent)");
    setAddOpen(false);
    setNewEmail(""); setNewPassword(""); setNewName(""); setNewPhone("");
    setNewRole("supervisor");
    fetchData();
  };

  const handleUpdateRole = async () => {
    if (!editingUser) return;

    const { error } = await supabase
      .from("user_roles")
      .update({ role: editRole })
      .eq("user_id", editingUser.id);

    if (error) {
      toast.error("Failed to update role: " + error.message);
      return;
    }

    toast.success(`Role updated to ${roleLabels[editRole]}`);
    setEditOpen(false);
    setEditingUser(null);
    fetchData();
  };

  const openEditRole = (user: UserWithRole) => {
    setEditingUser(user);
    setEditRole(user.role);
    setEditOpen(true);
  };

  const openAccessDialog = async (user: UserWithRole) => {
    setAccessUser(user);
    // Fetch current access
    const { data } = await supabase
      .from("project_access")
      .select("project_id")
      .eq("user_id", user.id);
    setUserProjectAccess((data || []).map(d => d.project_id));
    setAccessOpen(true);
  };

  const toggleProjectAccess = async (projectId: string) => {
    if (!accessUser) return;
    const hasAccess = userProjectAccess.includes(projectId);
    
    if (hasAccess) {
      await supabase
        .from("project_access")
        .delete()
        .eq("user_id", accessUser.id)
        .eq("project_id", projectId);
      setUserProjectAccess(prev => prev.filter(id => id !== projectId));
      toast.success("Access removed");
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase
        .from("project_access")
        .insert({ user_id: accessUser.id, project_id: projectId, granted_by: user?.id });
      setUserProjectAccess(prev => [...prev, projectId]);
      toast.success("Access granted");
    }
  };

  const userStats = {
    total: users.length,
    admins: users.filter((u) => u.role === "admin").length,
    managers: users.filter((u) => u.role === "manager").length,
    supervisors: users.filter((u) => u.role === "supervisor").length,
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Manage users, roles, and project access">
        {isAdmin && (
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button><UserPlus className="w-4 h-4 mr-1" /> Create User</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create New User</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-1.5">
                  <Label>Full Name *</Label>
                  <Input placeholder="John Doe" value={newName} onChange={(e) => setNewName(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Email *</Label>
                  <Input type="email" placeholder="john@example.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Password *</Label>
                  <Input type="password" placeholder="Min 6 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone</Label>
                  <Input placeholder="+91 98765 43210" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Role</Label>
                  <Select value={newRole} onValueChange={(v) => setNewRole(v as AppRole)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin – Full access to everything</SelectItem>
                      <SelectItem value="manager">Manager – View assigned projects, approve work logs</SelectItem>
                      <SelectItem value="supervisor">Supervisor – Update work progress on site</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button className="w-full" onClick={handleCreateUser}>Create User</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </PageHeader>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <Users className="w-5 h-5 mx-auto text-muted-foreground mb-1" />
            <p className="text-2xl font-bold">{userStats.total}</p>
            <p className="text-xs text-muted-foreground">Total Users</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <Shield className="w-5 h-5 mx-auto text-destructive mb-1" />
            <p className="text-2xl font-bold">{userStats.admins}</p>
            <p className="text-xs text-muted-foreground">Admins</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <Shield className="w-5 h-5 mx-auto text-primary mb-1" />
            <p className="text-2xl font-bold">{userStats.managers}</p>
            <p className="text-xs text-muted-foreground">Managers</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <Users className="w-5 h-5 mx-auto text-muted-foreground mb-1" />
            <p className="text-2xl font-bold">{userStats.supervisors}</p>
            <p className="text-xs text-muted-foreground">Supervisors</p>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : users.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Users className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="font-semibold text-sm mb-2">No Users Yet</h3>
          </CardContent>
        </Card>
      ) : (
        <DataTable
          title="All Users"
          columns={[
            { key: "full_name", label: "Name" },
            { key: "email", label: "Email" },
            { key: "phone", label: "Phone", render: (item: UserWithRole) => item.phone || "—" },
            {
              key: "role",
              label: "Role",
              render: (item: UserWithRole) => (
                <Badge variant="outline" className={`text-[11px] ${roleBadgeColors[item.role]}`}>
                  {roleLabels[item.role]}
                </Badge>
              ),
            },
            {
              key: "actions",
              label: "",
              render: (item: UserWithRole) =>
                isAdmin && item.id !== currentUserId ? (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openEditRole(item)}>
                      Change Role
                    </Button>
                    {(item.role === "manager" || item.role === "supervisor") && (
                      <Button variant="outline" size="sm" onClick={() => openAccessDialog(item)}>
                        <FolderKanban className="w-3 h-3 mr-1" /> Projects
                      </Button>
                    )}
                  </div>
                ) : item.id === currentUserId ? (
                  <span className="text-xs text-muted-foreground">You</span>
                ) : null,
            },
          ]}
          data={users}
        />
      )}

      {/* Edit Role Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Role for {editingUser?.full_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select value={editRole} onValueChange={(v) => setEditRole(v as AppRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin – Full access to everything</SelectItem>
                  <SelectItem value="manager">Manager – View assigned projects, approve work logs</SelectItem>
                  <SelectItem value="supervisor">Supervisor – Update work progress on site</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={handleUpdateRole}>Update Role</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Project Access Dialog */}
      <Dialog open={accessOpen} onOpenChange={setAccessOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Project Access for {accessUser?.full_name}
              <Badge variant="outline" className={`ml-2 text-[11px] ${roleBadgeColors[accessUser?.role || "supervisor"]}`}>
                {roleLabels[accessUser?.role || "supervisor"]}
              </Badge>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-4 max-h-[60vh] overflow-y-auto">
            <p className="text-xs text-muted-foreground mb-3">
              Select which projects this user can access. {accessUser?.role === "manager" ? "Managers can view project details and approve work logs." : "Supervisors can add work logs and upload images."}
            </p>
            {projects.map(project => (
              <div
                key={project.id}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/50 cursor-pointer"
                onClick={() => toggleProjectAccess(project.id)}
              >
                <Checkbox
                  checked={userProjectAccess.includes(project.id)}
                  onCheckedChange={() => toggleProjectAccess(project.id)}
                />
                <span className="text-sm">{project.name}</span>
              </div>
            ))}
            {projects.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">No projects created yet.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
