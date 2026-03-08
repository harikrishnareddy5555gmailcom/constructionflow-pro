import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search } from "lucide-react";

const mockExpenses = [
  { id: 1, project: "Highway Bridge Section A", category: "Material", description: "Steel TMT Bars 500kg", amount: "₹4,50,000", date: "2025-06-01" },
  { id: 2, project: "Highway Bridge Section A", category: "Labour", description: "Mason wages - Week 22", amount: "₹1,20,000", date: "2025-05-28" },
  { id: 3, project: "Commercial Complex Phase 2", category: "Vehicle", description: "Concrete mixer rental", amount: "₹35,000", date: "2025-05-25" },
  { id: 4, project: "Commercial Complex Phase 2", category: "Equipment", description: "Scaffolding material", amount: "₹78,000", date: "2025-05-20" },
  { id: 5, project: "Flyover Construction", category: "Material", description: "Cement 200 bags", amount: "₹1,40,000", date: "2025-05-18" },
  { id: 6, project: "Water Treatment Plant", category: "Labour", description: "Plumber wages", amount: "₹45,000", date: "2025-05-15" },
];

export default function ExpensesPage() {
  const [search, setSearch] = useState("");

  const filtered = mockExpenses.filter(
    (e) => e.description.toLowerCase().includes(search.toLowerCase()) || e.project.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Expenses" description="Track all project expenses">
        <Dialog>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Expense</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add Expense</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2"><Label>Project</Label>
                <Select><SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                  <SelectContent><SelectItem value="1">Highway Bridge Section A</SelectItem><SelectItem value="2">Commercial Complex Phase 2</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>Category</Label>
                <Select><SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent><SelectItem value="labour">Labour</SelectItem><SelectItem value="material">Material</SelectItem><SelectItem value="vehicle">Vehicle</SelectItem><SelectItem value="equipment">Equipment</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>Amount (₹)</Label><Input type="number" placeholder="Enter amount" /></div>
              <div className="space-y-2"><Label>Date</Label><Input type="date" /></div>
              <div className="space-y-2"><Label>Description</Label><Input placeholder="Describe the expense" /></div>
              <Button className="w-full mt-2">Add Expense</Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Search expenses..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <DataTable
        columns={[
          { key: "date", label: "Date" },
          { key: "project", label: "Project" },
          { key: "category", label: "Category" },
          { key: "description", label: "Description" },
          { key: "amount", label: "Amount" },
        ]}
        data={filtered}
      />
    </div>
  );
}
