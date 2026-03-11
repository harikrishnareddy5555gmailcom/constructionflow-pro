import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, MapPin, Calendar, IndianRupee } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { Tables } from "@/integrations/supabase/types";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)} L`;
  return "₹" + n.toLocaleString("en-IN");
};

const statuses = ["Not Started", "Active", "On Hold", "Completed", "Cancelled"];

const statusColorMap: Record<string, string> = {
  "Not Started": "bg-muted/60 border-muted",
  "Active": "bg-blue-50 border-blue-200",
  "On Hold": "bg-yellow-50 border-yellow-200",
  "Completed": "bg-green-50 border-green-200",
  "Cancelled": "bg-red-50 border-red-200",
};

export default function ProjectsPage() {
  const { canAdmin, role, accessibleProjects } = useAuth();
  const [projects, setProjects] = useState<Tables<"projects">[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [client, setClient] = useState("");
  const [contractValue, setContractValue] = useState("");
  const [status, setStatus] = useState("Not Started");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from("projects").select("*").order("created_at", { ascending: false });
    let allProjects = data || [];
    if (role !== "admin") {
      allProjects = allProjects.filter(p => accessibleProjects.includes(p.id));
    }
    setProjects(allProjects);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [accessibleProjects, role]);

  const filtered = projects.filter((p) => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) || (p.client || "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleStatusChange = async (projectId: string, newStatus: string) => {
    const { error } = await supabase.from("projects").update({
      status: newStatus,
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);
    if (error) { toast.error("Failed to update status"); return; }
    setProjects(prev => prev.map(p => p.id === projectId ? { ...p, status: newStatus, updated_at: new Date().toISOString() } : p));
    toast.success(`Status updated to "${newStatus}"`);
  };

  const handleAdd = async () => {
    if (!name) { toast.error("Enter project name"); return; }
    const { error } = await supabase.from("projects").insert({
      name,
      client: client || null,
      contract_value: Number(contractValue) || 0,
      status,
      start_date: startDate || null,
      end_date: endDate || null,
      location: location || null,
      notes: notes || null,
    });
    if (error) { toast.error("Failed to add project"); return; }
    toast.success("Project added");
    setAddOpen(false);
    setName(""); setClient(""); setContractValue(""); setLocation(""); setStartDate(""); setEndDate(""); setNotes("");
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Projects" description={role === "admin" ? "Manage all construction projects" : "Your assigned projects"}>
        {canAdmin && (
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 mr-1" /> New Project</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader><DialogTitle>Create New Project</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-1.5">
                  <Label>Project Name <span className="text-destructive">*</span></Label>
                  <Input placeholder="Highway Bridge Section A" value={name} onChange={e => setName(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Client</Label><Input placeholder="NHAI" value={client} onChange={e => setClient(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Contract Value (₹)</Label><Input type="number" placeholder="25000000" value={contractValue} onChange={e => setContractValue(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>Location</Label><Input placeholder="Mumbai" value={location} onChange={e => setLocation(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Start Date</Label>
                    <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1">
                      End Date
                      <span className="text-[10px] text-muted-foreground font-normal">(optional)</span>
                    </Label>
                    <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Notes <span className="text-[10px] text-muted-foreground font-normal">(optional)</span></Label>
                  <Input placeholder="Any remarks..." value={notes} onChange={e => setNotes(e.target.value)} />
                </div>
                <Button className="w-full" onClick={handleAdd}>Create Project</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </PageHeader>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search projects..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Status summary */}
      {projects.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {statuses.map(s => {
            const count = projects.filter(p => p.status === s).length;
            if (count === 0) return null;
            return (
              <button key={s} onClick={() => setStatusFilter(statusFilter === s ? "all" : s)}
                className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-all ${statusColorMap[s] || "bg-muted/60 border-muted"} ${statusFilter === s ? "ring-2 ring-primary ring-offset-1" : ""}`}>
                {s}: {count}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : filtered.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">
          {role === "admin" ? "No projects found. Create your first project above." : "No projects assigned to you yet."}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((project) => (
            <Link key={project.id} to={`/projects/${project.id}`}>
              <Card className={`hover:shadow-md transition-shadow cursor-pointer animate-fade-in h-full border ${statusColorMap[project.status || "Not Started"] || ""}`}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-3 gap-2">
                    <h3 className="font-semibold text-sm leading-tight min-w-0 truncate">{project.name}</h3>
                    <div onClick={(e) => e.preventDefault()} className="flex-shrink-0">
                      <Select value={project.status || "Not Started"} onValueChange={(val) => handleStatusChange(project.id, val)}>
                        <SelectTrigger className="h-6 text-[11px] px-2 gap-1 w-auto min-w-0 border-0 bg-transparent hover:bg-muted/50">
                          <StatusBadge status={project.status || "Not Started"} />
                        </SelectTrigger>
                        <SelectContent>
                          {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mb-4">{project.client || "—"}</p>
                  <div className="space-y-2 text-xs text-muted-foreground">
                    {project.location && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{project.location}</span>
                      </div>
                    )}
                    {canAdmin && (
                      <div className="flex items-center gap-2">
                        <IndianRupee className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="font-medium text-foreground">{fmt(project.contract_value || 0)}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>
                        {project.start_date || "—"}
                        {project.end_date ? ` → ${project.end_date}` : " (ongoing)"}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
