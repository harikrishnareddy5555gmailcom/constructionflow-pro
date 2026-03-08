import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { postLedger, expenseLedger } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const categories = ["Material", "Labour", "Vehicle", "Equipment", "Fuel", "Food", "Office", "Other"];

export default function ExpensesPage() {
  const { canEdit } = useAuth();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [eProjectId, setEProjectId] = useState("");
  const [eCategory, setECategory] = useState("");
  const [eDescription, setEDescription] = useState("");
  const [eAmount, setEAmount] = useState("");
  const [eDate, setEDate] = useState(new Date().toISOString().split("T")[0]);

  const fetchData = async () => {
    setLoading(true);
    const [{ data: exp }, { data: proj }] = await Promise.all([
      supabase.from("expenses").select("*").order("date", { ascending: false }),
      supabase.from("projects").select("id, name"),
    ]);
    setProjects(proj || []);
    setExpenses((exp || []).map(e => ({
      ...e,
      projectName: (proj || []).find(p => p.id === e.project_id)?.name || "—",
      amountDisplay: fmt(e.amount),
    })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const filtered = expenses.filter(
    (e) => (e.description || "").toLowerCase().includes(search.toLowerCase()) || (e.projectName || "").toLowerCase().includes(search.toLowerCase())
  );

  const handleAdd = async () => {
    if (!eAmount || Number(eAmount) <= 0) { toast.error("Enter valid amount"); return; }
    const { data, error } = await supabase.from("expenses").insert({
      project_id: eProjectId || null,
      category: eCategory || null,
      description: eDescription || null,
      amount: Number(eAmount),
      date: eDate,
    }).select().single();
    if (error || !data) { toast.error("Failed to add expense"); return; }

    // Post ledger entry
    await postLedger(expenseLedger(data));

    toast.success("Expense added");
    setAddOpen(false);
    setEDescription(""); setEAmount(""); setEProjectId(""); setECategory("");
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Expenses" description="Track all project expenses">
        {canEdit && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Expense</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add Expense</DialogTitle></DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label>Project</Label>
                <Select value={eProjectId} onValueChange={setEProjectId}>
                  <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                  <SelectContent>
                    {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select value={eCategory} onValueChange={setECategory}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Amount (₹)</Label><Input type="number" value={eAmount} onChange={e => setEAmount(e.target.value)} /></div>
              </div>
              <div className="space-y-1.5"><Label>Description</Label><Input placeholder="Steel TMT Bars 500kg" value={eDescription} onChange={e => setEDescription(e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={eDate} onChange={e => setEDate(e.target.value)} /></div>
              <Button className="w-full" onClick={handleAdd}>Add Expense</Button>
            </div>
          </DialogContent>
        </Dialog>
        )}
      </PageHeader>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Search expenses..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : (
        <DataTable
          columns={[
            { key: "date", label: "Date" },
            { key: "projectName", label: "Project" },
            { key: "category", label: "Category" },
            { key: "description", label: "Description" },
            { key: "amountDisplay", label: "Amount" },
          ]}
          data={filtered}
        />
      )}
    </div>
  );
}
