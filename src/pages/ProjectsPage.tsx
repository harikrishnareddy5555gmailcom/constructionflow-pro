import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, MapPin, Calendar, IndianRupee } from "lucide-react";
import { Link } from "react-router-dom";

interface Project {
  id: string;
  name: string;
  client: string;
  location: string;
  contractValue: number;
  startDate: string;
  expectedEnd: string;
  status: string;
}

const mockProjects: Project[] = [
  { id: "1", name: "Highway Bridge Section A", client: "NHAI", location: "Mumbai-Pune Expressway", contractValue: 25000000, startDate: "2025-01-15", expectedEnd: "2026-06-30", status: "In Progress" },
  { id: "2", name: "Commercial Complex Phase 2", client: "Metro Developers", location: "Bandra, Mumbai", contractValue: 48000000, startDate: "2025-03-01", expectedEnd: "2026-12-31", status: "In Progress" },
  { id: "3", name: "Residential Tower B", client: "Sunrise Builders", location: "Thane", contractValue: 12000000, startDate: "2024-06-01", expectedEnd: "2025-11-30", status: "Completed" },
  { id: "4", name: "Water Treatment Plant", client: "Municipal Corp", location: "Nashik", contractValue: 31000000, startDate: "2025-02-10", expectedEnd: "2026-08-15", status: "On Hold" },
  { id: "5", name: "School Renovation", client: "ABC Trust", location: "Pune", contractValue: 8000000, startDate: "2025-07-01", expectedEnd: "2025-12-31", status: "Not Started" },
  { id: "6", name: "Flyover Construction", client: "State PWD", location: "Nagpur", contractValue: 65000000, startDate: "2024-11-01", expectedEnd: "2026-10-31", status: "In Progress" },
];

function formatCurrency(amount: number) {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
  return `₹${amount.toLocaleString("en-IN")}`;
}

export default function ProjectsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filtered = mockProjects.filter((p) => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) || p.client.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Projects" description="Manage all construction projects">
        <Dialog>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> New Project</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Create New Project</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label>Project Name</Label>
                <Input placeholder="Enter project name" />
              </div>
              <div className="space-y-2">
                <Label>Client Name</Label>
                <Input placeholder="Enter client name" />
              </div>
              <div className="space-y-2">
                <Label>Location</Label>
                <Input placeholder="Enter location" />
              </div>
              <div className="space-y-2">
                <Label>Contract Value (₹)</Label>
                <Input type="number" placeholder="Enter amount" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Start Date</Label>
                  <Input type="date" />
                </div>
                <div className="space-y-2">
                  <Label>Expected Completion</Label>
                  <Input type="date" />
                </div>
              </div>
              <Button className="w-full mt-2">Create Project</Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search projects..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="Not Started">Not Started</SelectItem>
            <SelectItem value="In Progress">In Progress</SelectItem>
            <SelectItem value="Completed">Completed</SelectItem>
            <SelectItem value="On Hold">On Hold</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Project Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((project) => (
          <Link key={project.id} to={`/projects/${project.id}`}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer animate-fade-in">
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <h3 className="font-semibold text-sm leading-tight">{project.name}</h3>
                  <StatusBadge status={project.status} />
                </div>
                <p className="text-xs text-muted-foreground mb-4">{project.client}</p>
                <div className="space-y-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{project.location}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <IndianRupee className="w-3.5 h-3.5" />
                    <span className="font-medium text-foreground">{formatCurrency(project.contractValue)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{project.startDate} → {project.expectedEnd}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
