import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import {
  Plus, Wrench, User, Calendar, IndianRupee, ArrowRight,
  ClipboardList, Trash2, Banknote, TrendingUp
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { postLedger } from "@/lib/ledger";
import type { LedgerEntry } from "@/lib/ledger";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const TODAY = new Date().toISOString().split("T")[0];
const UNIT_TYPES = ["meter", "sqft", "cft", "kg", "ton", "trip", "hour", "day", "piece", "lot"];

interface WorkContract {
  id: string;
  project_id: string | null;
  contract_name: string;
  contractor_name: string;
  work_type: string | null;
  rate_per_unit: number;
  unit_type: string;
  status: string | null;
  notes: string | null;
  projectName?: string;
  entries: WorkEntry[];
  payments: ContractPayment[];
  totalWorkDone: number;
  totalWorkAmount: number;
  totalPaid: number;
  remainingBalance: number;
}

interface WorkEntry {
  id: string;
  contract_id: string;
  date: string;
  quantity: number;
  amount: number;
  notes: string | null;
}

interface ContractPayment {
  id: string;
  contract_id: string;
  amount: number;
  date: string;
  payment_type: string;
  paid_by_partner_id: string | null;
  notes: string | null;
  partnerName?: string;
}

export default function ContractsPage() {
  const { canEdit, canAdmin } = useAuth();
  const [contracts, setContracts] = useState<WorkContract[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedContract, setSelectedContract] = useState<WorkContract | null>(null);

  // Add contract form
  const [addOpen, setAddOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cContractor, setCContractor] = useState("");
  const [cWorkType, setCWorkType] = useState("");
  const [cRate, setCRate] = useState("");
  const [cUnit, setCUnit] = useState("meter");
  const [cProjectId, setCProjectId] = useState("");
  const [cNotes, setCNotes] = useState("");

  // Work entry form
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [weDate, setWeDate] = useState(TODAY);
  const [weQty, setWeQty] = useState("");
  const [weNotes, setWeNotes] = useState("");

  // Payment form
  const [showPayForm, setShowPayForm] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(TODAY);
  const [payType, setPayType] = useState("payment");
  const [payPartnerId, setPayPartnerId] = useState("");
  const [payNotes, setPayNotes] = useState("");

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<{ type: string; id: string; label: string } | null>(null);

  const fetchData = async () => {
    setLoading(true);
    const [{ data: c }, { data: e }, { data: p }, { data: proj }, { data: part }] = await Promise.all([
      supabase.from("work_contracts").select("*").order("created_at", { ascending: false }),
      supabase.from("work_entries").select("*").order("date", { ascending: false }),
      supabase.from("contract_payments").select("*").order("date", { ascending: false }),
      supabase.from("projects").select("id, name").order("name"),
      supabase.from("partners").select("id, name").order("name"),
    ]);
    setProjects(proj || []);
    setPartners(part || []);
    const projMap = Object.fromEntries((proj || []).map(pr => [pr.id, pr.name]));
    const partMap = Object.fromEntries((part || []).map(pa => [pa.id, pa.name]));

    const entriesByContract = (e || []).reduce<Record<string, WorkEntry[]>>((acc, entry) => {
      (acc[entry.contract_id] = acc[entry.contract_id] || []).push(entry);
      return acc;
    }, {});
    const paymentsByContract = (p || []).reduce<Record<string, ContractPayment[]>>((acc, pay) => {
      const cp: ContractPayment = { ...pay, partnerName: pay.paid_by_partner_id ? partMap[pay.paid_by_partner_id] : undefined };
      (acc[pay.contract_id] = acc[pay.contract_id] || []).push(cp);
      return acc;
    }, {});

    const enriched: WorkContract[] = (c || []).map(contract => {
      const entries = entriesByContract[contract.id] || [];
      const payments = paymentsByContract[contract.id] || [];
      const totalWorkDone = entries.reduce((s, en) => s + en.quantity, 0);
      const totalWorkAmount = entries.reduce((s, en) => s + en.amount, 0);
      const totalPaid = payments.reduce((s, pa) => s + pa.amount, 0);
      return {
        ...contract,
        projectName: contract.project_id ? projMap[contract.project_id] : "General",
        entries,
        payments,
        totalWorkDone,
        totalWorkAmount,
        totalPaid,
        remainingBalance: totalWorkAmount - totalPaid,
      };
    });
    setContracts(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    if (selectedContract) {
      const updated = contracts.find(c => c.id === selectedContract.id);
      if (updated) setSelectedContract(updated);
    }
  }, [contracts]);

  const totals = useMemo(() => contracts.reduce(
    (acc, c) => ({
      workValue: acc.workValue + c.totalWorkAmount,
      paid: acc.paid + c.totalPaid,
      remaining: acc.remaining + c.remainingBalance,
    }),
    { workValue: 0, paid: 0, remaining: 0 }
  ), [contracts]);

  const handleAddContract = async () => {
    if (!cName || !cContractor || !cRate) { toast.error("Fill contract name, contractor and rate"); return; }
    const { error } = await supabase.from("work_contracts").insert({
      project_id: cProjectId || null,
      contract_name: cName,
      contractor_name: cContractor,
      work_type: cWorkType || null,
      rate_per_unit: Number(cRate),
      unit_type: cUnit,
      notes: cNotes || null,
    } as any);
    if (error) { toast.error("Failed to add contract"); return; }
    toast.success("Work contract created");
    setAddOpen(false);
    setCName(""); setCContractor(""); setCWorkType(""); setCRate(""); setCNotes(""); setCProjectId("");
    fetchData();
  };

  const handleAddEntry = async () => {
    if (!selectedContract || !weQty || Number(weQty) <= 0) { toast.error("Enter valid quantity"); return; }
    const qty = Number(weQty);
    const amount = Math.round(qty * selectedContract.rate_per_unit);
    const { error } = await supabase.from("work_entries").insert({
      contract_id: selectedContract.id,
      date: weDate,
      quantity: qty,
      amount,
      notes: weNotes || null,
    } as any);
    if (error) { toast.error("Failed to add work entry"); return; }
    toast.success(`Work entry: ${qty} ${selectedContract.unit_type} = ${fmt(amount)}`);
    setWeQty(""); setWeNotes(""); setShowEntryForm(false);
    fetchData();
  };

  const handleAddPayment = async () => {
    if (!selectedContract || !payAmount || Number(payAmount) <= 0) { toast.error("Enter valid amount"); return; }
    const amt = Number(payAmount);
    const { data, error } = await supabase.from("contract_payments").insert({
      contract_id: selectedContract.id,
      amount: amt,
      date: payDate,
      payment_type: payType,
      paid_by_partner_id: payPartnerId || null,
      notes: payNotes || null,
    } as any).select().single();
    if (error || !data) { toast.error("Failed to record payment"); return; }
    // Post ledger entry
    const partnerName = payPartnerId ? partners.find(p => p.id === payPartnerId)?.name : "Unknown";
    await postLedger([{
      date: payDate,
      project_id: selectedContract.project_id,
      transaction_type: "Vendor Payment",
      reference_module: "contract_payments",
      reference_id: (data as any).id,
      debit_account: "Contractor Payable",
      credit_account: "Cash Account",
      amount: amt,
      description: `${payType === "advance" ? "Advance" : "Payment"} to ${selectedContract.contractor_name} by ${partnerName}`,
    }]);
    toast.success(`${payType === "advance" ? "Advance" : "Payment"} of ${fmt(amt)} recorded`);
    setPayAmount(""); setPayNotes(""); setPayPartnerId(""); setShowPayForm(false);
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { type, id } = deleteTarget;
    if (type === "contract") {
      await supabase.from("work_entries").delete().eq("contract_id", id);
      await supabase.from("contract_payments").delete().eq("contract_id", id);
      await supabase.from("work_contracts").delete().eq("id", id);
      setSelectedContract(null);
    } else if (type === "entry") {
      await supabase.from("work_entries").delete().eq("id", id);
    } else if (type === "payment") {
      await supabase.from("ledger_entries").delete().eq("reference_id", id);
      await supabase.from("contract_payments").delete().eq("id", id);
    }
    toast.success("Deleted");
    setDeleteTarget(null);
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Work Contracts" description="Labour & machine contracts — rate per unit, work entries, payments">
        {canEdit && (
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild><Button><Plus className="w-4 h-4 mr-1" /> New Contract</Button></DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader><DialogTitle>Create Work Contract</DialogTitle></DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-1.5"><Label>Contract Name *</Label><Input placeholder="JCB Digging" value={cName} onChange={e => setCName(e.target.value)} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Contractor Name *</Label><Input placeholder="Raju" value={cContractor} onChange={e => setCContractor(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Work Type</Label><Input placeholder="Digging" value={cWorkType} onChange={e => setCWorkType(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5"><Label>Rate (₹) *</Label><Input type="number" placeholder="100" value={cRate} onChange={e => setCRate(e.target.value)} /></div>
                  <div className="space-y-1.5">
                    <Label>Unit Type</Label>
                    <Select value={cUnit} onValueChange={setCUnit}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{UNIT_TYPES.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Project</Label>
                    <Select value={cProjectId} onValueChange={setCProjectId}>
                      <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5"><Label>Notes</Label><Input placeholder="Optional notes" value={cNotes} onChange={e => setCNotes(e.target.value)} /></div>
                <Button className="w-full" onClick={handleAddContract}>Create Contract</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </PageHeader>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="bg-primary/5 border-primary/20"><CardContent className="p-4">
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Total Work Value</p>
          <p className="text-xl font-bold">{fmt(totals.workValue)}</p>
        </CardContent></Card>
        <Card className="bg-success/5 border-success/20"><CardContent className="p-4">
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Total Paid</p>
          <p className="text-xl font-bold text-success">{fmt(totals.paid)}</p>
        </CardContent></Card>
        <Card className="bg-warning/5 border-warning/20"><CardContent className="p-4">
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Remaining</p>
          <p className="text-xl font-bold text-warning">{fmt(totals.remaining)}</p>
        </CardContent></Card>
      </div>

      {/* Contract List */}
      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : contracts.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No contracts yet. Create your first work contract above.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {contracts.map(c => (
            <Card key={c.id} className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => { setSelectedContract(c); setShowEntryForm(false); setShowPayForm(false); }}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="font-semibold text-sm">{c.contract_name}</h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1"><User className="w-3 h-3" />{c.contractor_name}</p>
                  </div>
                  <Badge variant={c.status === "Active" ? "default" : "secondary"} className="text-[10px]">{c.status}</Badge>
                </div>
                {c.projectName && <Badge variant="outline" className="text-[10px] mb-2">{c.projectName}</Badge>}
                <div className="text-xs text-muted-foreground mb-3">
                  Rate: <span className="font-medium text-foreground">₹{c.rate_per_unit}/{c.unit_type}</span>
                  {c.work_type && <> • {c.work_type}</>}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><p className="text-[10px] text-muted-foreground">Work Done</p><p className="text-xs font-bold">{c.totalWorkDone} {c.unit_type}</p></div>
                  <div><p className="text-[10px] text-muted-foreground">Value</p><p className="text-xs font-bold">{fmt(c.totalWorkAmount)}</p></div>
                  <div><p className="text-[10px] text-muted-foreground">Remaining</p><p className="text-xs font-bold text-warning">{fmt(c.remainingBalance)}</p></div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Contract Detail Dialog */}
      <Dialog open={!!selectedContract} onOpenChange={(o) => { if (!o) setSelectedContract(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selectedContract && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Wrench className="w-5 h-5" /> {selectedContract.contract_name}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4">
                {/* Contract Info */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><span className="text-muted-foreground text-xs">Contractor:</span> <span className="font-medium">{selectedContract.contractor_name}</span></div>
                  <div><span className="text-muted-foreground text-xs">Rate:</span> <span className="font-medium">₹{selectedContract.rate_per_unit}/{selectedContract.unit_type}</span></div>
                  <div><span className="text-muted-foreground text-xs">Project:</span> <span className="font-medium">{selectedContract.projectName}</span></div>
                  <div><span className="text-muted-foreground text-xs">Work Type:</span> <span className="font-medium">{selectedContract.work_type || "—"}</span></div>
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-4 gap-2">
                  <div className="p-3 rounded-lg bg-muted/50 text-center">
                    <p className="text-[10px] text-muted-foreground uppercase">Work Done</p>
                    <p className="text-sm font-bold">{selectedContract.totalWorkDone} {selectedContract.unit_type}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-primary/5 text-center">
                    <p className="text-[10px] text-muted-foreground uppercase">Total Value</p>
                    <p className="text-sm font-bold">{fmt(selectedContract.totalWorkAmount)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-success/5 text-center">
                    <p className="text-[10px] text-muted-foreground uppercase">Total Paid</p>
                    <p className="text-sm font-bold text-success">{fmt(selectedContract.totalPaid)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-warning/5 text-center">
                    <p className="text-[10px] text-muted-foreground uppercase">Remaining</p>
                    <p className="text-sm font-bold text-warning">{fmt(selectedContract.remainingBalance)}</p>
                  </div>
                </div>

                <Separator />

                {/* Actions */}
                {canEdit && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => { setShowEntryForm(!showEntryForm); setShowPayForm(false); }}>
                      <ClipboardList className="w-3.5 h-3.5 mr-1" /> Add Work Entry
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => { setShowPayForm(!showPayForm); setShowEntryForm(false); }}>
                      <Banknote className="w-3.5 h-3.5 mr-1" /> Record Payment
                    </Button>
                    {canAdmin && (
                      <Button size="sm" variant="ghost" className="text-destructive ml-auto"
                        onClick={() => setDeleteTarget({ type: "contract", id: selectedContract.id, label: selectedContract.contract_name })}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                )}

                {/* Work Entry Form */}
                {showEntryForm && (
                  <Card className="border-primary/20">
                    <CardContent className="p-4 space-y-3">
                      <p className="text-sm font-medium">Record Work Done</p>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1"><Label>Date</Label><Input type="date" value={weDate} onChange={e => setWeDate(e.target.value)} /></div>
                        <div className="space-y-1"><Label>Quantity ({selectedContract.unit_type})</Label><Input type="number" placeholder="100" value={weQty} onChange={e => setWeQty(e.target.value)} /></div>
                        <div className="space-y-1"><Label>Amount</Label><Input disabled value={weQty ? fmt(Number(weQty) * selectedContract.rate_per_unit) : "—"} /></div>
                      </div>
                      <div className="space-y-1"><Label>Notes</Label><Input placeholder="Optional" value={weNotes} onChange={e => setWeNotes(e.target.value)} /></div>
                      <Button size="sm" onClick={handleAddEntry}>Add Entry</Button>
                    </CardContent>
                  </Card>
                )}

                {/* Payment Form */}
                {showPayForm && (
                  <Card className="border-success/20">
                    <CardContent className="p-4 space-y-3">
                      <p className="text-sm font-medium">Record Payment to Contractor</p>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1"><Label>Amount (₹)</Label><Input type="number" placeholder="5000" value={payAmount} onChange={e => setPayAmount(e.target.value)} /></div>
                        <div className="space-y-1"><Label>Date</Label><Input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} /></div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label>Payment Type</Label>
                          <Select value={payType} onValueChange={setPayType}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="advance">Advance</SelectItem>
                              <SelectItem value="payment">Payment</SelectItem>
                              <SelectItem value="monthly">Monthly Payment</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label>Paid By Partner</Label>
                          <Select value={payPartnerId} onValueChange={setPayPartnerId}>
                            <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                            <SelectContent>{partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="space-y-1"><Label>Notes</Label><Input placeholder="Optional" value={payNotes} onChange={e => setPayNotes(e.target.value)} /></div>
                      <Button size="sm" onClick={handleAddPayment}>Record Payment</Button>
                    </CardContent>
                  </Card>
                )}

                {/* Work Entries List */}
                <div>
                  <p className="text-sm font-semibold mb-2">Work Entries ({selectedContract.entries.length})</p>
                  {selectedContract.entries.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No work entries yet</p>
                  ) : (
                    <div className="space-y-1">
                      {selectedContract.entries.map(e => (
                        <div key={e.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/30 text-sm">
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-muted-foreground">{e.date}</span>
                            <span className="font-medium">{e.quantity} {selectedContract.unit_type}</span>
                            {e.notes && <span className="text-xs text-muted-foreground">• {e.notes}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm">{fmt(e.amount)}</span>
                            {canAdmin && (
                              <Button size="icon" variant="ghost" className="h-6 w-6"
                                onClick={() => setDeleteTarget({ type: "entry", id: e.id, label: `${e.quantity} ${selectedContract.unit_type}` })}>
                                <Trash2 className="w-3 h-3 text-destructive" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Separator />

                {/* Payments List */}
                <div>
                  <p className="text-sm font-semibold mb-2">Payments ({selectedContract.payments.length})</p>
                  {selectedContract.payments.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No payments recorded</p>
                  ) : (
                    <div className="space-y-1">
                      {selectedContract.payments.map(p => (
                        <div key={p.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/30 text-sm">
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-muted-foreground">{p.date}</span>
                            <Badge variant="outline" className="text-[10px]">{p.payment_type}</Badge>
                            {p.partnerName && <span className="text-xs text-primary">Paid by {p.partnerName}</span>}
                            {p.notes && <span className="text-xs text-muted-foreground">• {p.notes}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-success">{fmt(p.amount)}</span>
                            {canAdmin && (
                              <Button size="icon" variant="ghost" className="h-6 w-6"
                                onClick={() => setDeleteTarget({ type: "payment", id: p.id, label: fmt(p.amount) })}>
                                <Trash2 className="w-3 h-3 text-destructive" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.type}?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete "{deleteTarget?.label}". This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
