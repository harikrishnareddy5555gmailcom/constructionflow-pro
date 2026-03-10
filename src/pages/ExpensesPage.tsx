import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Search, Pencil, User, Calendar, Tag, FolderOpen, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { postLedger, expenseLedger, deleteLedgerByRef } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const categories = ["Material", "Labour", "Vehicle", "Equipment", "Fuel", "Food", "Office", "Other"];

const categoryColors: Record<string, string> = {
  Material: "bg-blue-100 text-blue-700",
  Labour: "bg-green-100 text-green-700",
  Vehicle: "bg-purple-100 text-purple-700",
  Equipment: "bg-orange-100 text-orange-700",
  Fuel: "bg-yellow-100 text-yellow-700",
  Food: "bg-pink-100 text-pink-700",
  Office: "bg-gray-100 text-gray-700",
  Other: "bg-muted text-muted-foreground",
};

export default function ExpensesPage() {
  const { canEdit, canAdmin, profileName } = useAuth();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterPerson, setFilterPerson] = useState("all");
  const [addOpen, setAddOpen] = useState(false);
  const [editExpense, setEditExpense] = useState<any | null>(null);

  // Add form state
  const [eProjectId, setEProjectId] = useState("");
  const [eCategory, setECategory] = useState("");
  const [eDescription, setEDescription] = useState("");
  const [eAmount, setEAmount] = useState("");
  const [eDate, setEDate] = useState(new Date().toISOString().split("T")[0]);
  const [ePaidByPartnerId, setEPaidByPartnerId] = useState("");

  // Edit form state
  const [editDescription, setEditDescription] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editPaidByPartnerId, setEditPaidByPartnerId] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: exp }, { data: proj }, { data: part }] = await Promise.all([
      supabase.from("expenses").select("*").order("date", { ascending: false }),
      supabase.from("projects").select("id, name"),
      supabase.from("partners").select("id, name").order("name"),
    ]);
    setProjects(proj || []);
    setPartners(part || []);
    const partMap = Object.fromEntries((part || []).map(p => [p.id, p.name]));
    setExpenses((exp || []).map(e => ({
      ...e,
      projectName: (proj || []).find(p => p.id === e.project_id)?.name || "—",
      partnerName: e.paid_by_partner_id ? partMap[e.paid_by_partner_id] : e.added_by,
    })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const personNames = [...new Set(expenses.map(e => e.partnerName || e.added_by).filter(Boolean))];

  const filtered = expenses.filter(
    (e) => {
      const matchesSearch = (e.description || "").toLowerCase().includes(search.toLowerCase()) ||
        (e.projectName || "").toLowerCase().includes(search.toLowerCase()) ||
        (e.category || "").toLowerCase().includes(search.toLowerCase()) ||
        (e.partnerName || e.added_by || "").toLowerCase().includes(search.toLowerCase());
      const matchesPerson = filterPerson === "all" || (e.partnerName || e.added_by) === filterPerson;
      return matchesSearch && matchesPerson;
    }
  );

  const handleAdd = async () => {
    if (!eAmount || Number(eAmount) <= 0) { toast.error("Enter valid amount"); return; }
    if (!ePaidByPartnerId) { toast.error("Select who paid this expense"); return; }
    const partnerName = partners.find(p => p.id === ePaidByPartnerId)?.name || profileName || "Unknown";
    const { data, error } = await supabase.from("expenses").insert({
      project_id: eProjectId || null,
      category: eCategory || null,
      description: eDescription || null,
      amount: Number(eAmount),
      date: eDate,
      added_by: partnerName,
      paid_by_partner_id: ePaidByPartnerId || null,
    } as any).select().single();
    if (error || !data) { toast.error("Failed to add expense"); return; }
    await postLedger(expenseLedger(data));
    toast.success("Expense added");
    setAddOpen(false);
    setEDescription(""); setEAmount(""); setEProjectId(""); setECategory(""); setEPaidByPartnerId("");
    fetchData();
  };

  const openEdit = (exp: any) => {
    setEditExpense(exp);
    setEditDescription(exp.description || "");
    setEditAmount(String(exp.amount));
    setEditDate(exp.date);
    setEditCategory(exp.category || "");
    setEditPaidByPartnerId(exp.paid_by_partner_id || "");
  };

  const handleEdit = async () => {
    if (!editExpense || !editAmount || Number(editAmount) <= 0) { toast.error("Enter valid amount"); return; }
    const partnerName = editPaidByPartnerId ? partners.find(p => p.id === editPaidByPartnerId)?.name : editExpense.added_by;
    const { error } = await supabase.from("expenses").update({
      description: editDescription || null,
      amount: Number(editAmount),
      date: editDate,
      category: editCategory || null,
      edited_by: profileName || "Unknown",
      edited_at: new Date().toISOString(),
      paid_by_partner_id: editPaidByPartnerId || null,
      added_by: partnerName || editExpense.added_by,
    } as any).eq("id", editExpense.id);
    if (error) { toast.error("Failed to update expense"); return; }
    await deleteLedgerByRef("expenses", editExpense.id);
    await postLedger(expenseLedger({ ...editExpense, amount: Number(editAmount), date: editDate }));
    toast.success("Expense updated");
    setEditExpense(null);
    fetchData();
  };

  const totalAmount = filtered.reduce((s, e) => s + (e.amount || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Expenses" description="Track all project expenses — every expense records WHO PAID">
        {canEdit && (
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 mr-1" /> Add Expense</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add Expense</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-1.5">
                  <Label>Paid By Partner *</Label>
                  <Select value={ePaidByPartnerId} onValueChange={setEPaidByPartnerId}>
                    <SelectTrigger><SelectValue placeholder="Who paid this expense?" /></SelectTrigger>
                    <SelectContent>
                      {partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground">The project owes this person the expense amount</p>
                </div>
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
                  <div className="space-y-1.5">
                    <Label>Amount (₹) *</Label>
                    <Input type="number" value={eAmount} onChange={e => setEAmount(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1.5"><Label>Description</Label><Input placeholder="Steel TMT Bars 500kg" value={eDescription} onChange={e => setEDescription(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={eDate} onChange={e => setEDate(e.target.value)} /></div>
                <Button className="w-full" onClick={handleAdd}>Add Expense</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </PageHeader>

      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search expenses, person, category..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {personNames.length > 0 && (
          <Select value={filterPerson} onValueChange={setFilterPerson}>
            <SelectTrigger className="w-[160px]">
              <User className="w-3.5 h-3.5 mr-1.5" />
              <SelectValue placeholder="All People" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All People</SelectItem>
              {personNames.map(name => (
                <SelectItem key={name} value={name}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {filtered.length > 0 && (
          <div className="text-sm text-muted-foreground">
            Total: <span className="font-bold text-foreground">{fmt(totalAmount)}</span> ({filtered.length} records)
          </div>
        )}
      </div>

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : filtered.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No expenses found.</p>
      ) : (
        <div className="space-y-2">
          {filtered.map(e => (
            <Card key={e.id} className="hover:shadow-sm transition-shadow">
              <CardContent className="p-3 sm:p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-medium text-sm">{e.description || "—"}</span>
                      {e.category && (
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${categoryColors[e.category] || categoryColors.Other}`}>
                          {e.category}
                        </span>
                      )}
                      {e.projectName && e.projectName !== "—" && (
                        <Badge variant="secondary" className="text-[10px]">
                          <FolderOpen className="w-2.5 h-2.5 mr-1" />{e.projectName}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />{e.date}
                      </span>
                      {(e.partnerName || e.added_by) && (
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3 text-primary" />
                          <span className="text-primary font-medium">Paid by {e.partnerName || e.added_by}</span>
                        </span>
                      )}
                      {e.edited_by && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-warning" />
                          <span className="text-warning">Edited by {e.edited_by}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-sm text-destructive">{fmt(e.amount)}</span>
                    {canEdit && (
                      <Button size="icon" variant="ghost" className="h-7 w-7"
                        onClick={() => openEdit(e)}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Edit Dialog */}
      <Dialog open={!!editExpense} onOpenChange={(o) => { if (!o) setEditExpense(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Expense</DialogTitle></DialogHeader>
          {editExpense && (
            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label>Paid By Partner</Label>
                <Select value={editPaidByPartnerId} onValueChange={setEditPaidByPartnerId}>
                  <SelectTrigger><SelectValue placeholder="Who paid?" /></SelectTrigger>
                  <SelectContent>
                    {partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select value={editCategory} onValueChange={setEditCategory}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Amount (₹)</Label><Input type="number" value={editAmount} onChange={e => setEditAmount(e.target.value)} /></div>
              </div>
              <div className="space-y-1.5"><Label>Description</Label><Input value={editDescription} onChange={e => setEditDescription(e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={editDate} onChange={e => setEditDate(e.target.value)} /></div>
              <Button className="w-full" onClick={handleEdit}>Save Changes</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
