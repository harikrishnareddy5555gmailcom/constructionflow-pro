import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Plus, Landmark, TrendingDown, CreditCard as CreditCardIcon,
  HandCoins, Wallet, IndianRupee, ArrowDownRight, ArrowUpRight,
  Calculator, Banknote, AlertTriangle, Receipt, FolderKanban, Send
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { postLedger, borrowingLedger, repaymentLedger, fundAllocationLedger, interestLedger } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

type BorrowingRow = Tables<"borrowings">;
type RepaymentRow = Tables<"repayments">;

interface FundAllocation {
  id: string;
  borrowing_id: string;
  project_id: string;
  amount: number;
  date: string;
  note: string | null;
  projectName?: string;
}

interface InterestEntry {
  id: string;
  borrowing_id: string;
  project_id: string | null;
  amount: number;
  period_start: string;
  period_end: string;
  rate_used: number;
  principal_used: number;
  note: string | null;
}

interface BorrowingWithDetails extends BorrowingRow {
  repayments: RepaymentRow[];
  allocations: FundAllocation[];
  interestEntries: InterestEntry[];
  totalCharges: number;
  netReceived: number;
  totalRepaid: number;
  totalAllocated: number;
  totalInterestRecorded: number;
  interestAccrued: number;
  outstandingBalance: number;
  projectName?: string;
  unallocated: number;
}

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const daysBetween = (from: string, to: string) => {
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
};

const calcInterest = (principal: number, monthlyRate: number, days: number) =>
  Math.round((principal * monthlyRate) / 100 / 30 * days);

const TODAY = new Date().toISOString().split("T")[0];

const enrichBorrowing = (
  b: BorrowingRow,
  repayments: RepaymentRow[],
  allocations: FundAllocation[],
  interestEntries: InterestEntry[],
  projectName?: string
): BorrowingWithDetails => {
  const totalCharges = (b.processing_fee || 0) + (b.bank_charges || 0) + (b.penalty_charges || 0);
  const netReceived = b.borrowed_amount - totalCharges;
  const totalRepaid = repayments.reduce((s, r) => s + r.amount, 0);
  const totalAllocated = allocations.reduce((s, a) => s + a.amount, 0);
  const totalInterestRecorded = interestEntries.reduce((s, i) => s + i.amount, 0);
  const days = daysBetween(b.borrow_date, TODAY);
  const interestAccrued = calcInterest(b.borrowed_amount - totalRepaid, b.monthly_rate || 0, days);
  const outstandingBalance = b.borrowed_amount + interestAccrued - totalRepaid;
  const unallocated = netReceived - totalAllocated;
  return {
    ...b, repayments, allocations, interestEntries,
    totalCharges, netReceived, totalRepaid, totalAllocated,
    totalInterestRecorded, interestAccrued, outstandingBalance, projectName, unallocated
  };
};

export default function BorrowingsPage() {
  const { canAdmin } = useAuth();
  const [borrowings, setBorrowings] = useState<BorrowingWithDetails[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBorrowing, setSelectedBorrowing] = useState<BorrowingWithDetails | null>(null);
  const [repayAmount, setRepayAmount] = useState("");
  const [repayDate, setRepayDate] = useState(TODAY);
  const [repayNote, setRepayNote] = useState("");
  const [showRepayForm, setShowRepayForm] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  // Allocation form
  const [showAllocForm, setShowAllocForm] = useState(false);
  const [allocProjectId, setAllocProjectId] = useState("");
  const [allocAmount, setAllocAmount] = useState("");
  const [allocNote, setAllocNote] = useState("");

  // Interest form
  const [showInterestForm, setShowInterestForm] = useState(false);
  const [intProjectId, setIntProjectId] = useState("");
  const [intAmount, setIntAmount] = useState("");
  const [intPeriodStart, setIntPeriodStart] = useState("");
  const [intPeriodEnd, setIntPeriodEnd] = useState(TODAY);

  // Add form state
  const [newType, setNewType] = useState<"loan" | "credit-card">("loan");
  const [newLender, setNewLender] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newRate, setNewRate] = useState("");
  const [newProcessing, setNewProcessing] = useState("");
  const [newBankCharges, setNewBankCharges] = useState("");
  const [newPenalty, setNewPenalty] = useState("");
  const [newDate, setNewDate] = useState(TODAY);
  const [newNotes, setNewNotes] = useState("");
  const [newProjectId, setNewProjectId] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: bRows }, { data: rRows }, { data: aRows }, { data: iRows }, { data: proj }] = await Promise.all([
      supabase.from("borrowings").select("*").order("borrow_date", { ascending: false }),
      supabase.from("repayments").select("*").order("date", { ascending: true }),
      supabase.from("fund_allocations").select("*").order("date"),
      supabase.from("interest_entries").select("*").order("period_end"),
      supabase.from("projects").select("id, name").order("name"),
    ]);
    setProjects(proj || []);
    const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));

    const repByB = (rRows || []).reduce<Record<string, RepaymentRow[]>>((acc, r) => {
      (acc[r.borrowing_id] = acc[r.borrowing_id] || []).push(r); return acc;
    }, {});
    const allocByB = (aRows || []).reduce<Record<string, FundAllocation[]>>((acc, a) => {
      const fa: FundAllocation = { ...a, projectName: projMap[a.project_id] || "—" };
      (acc[a.borrowing_id] = acc[a.borrowing_id] || []).push(fa); return acc;
    }, {});
    const intByB = (iRows || []).reduce<Record<string, InterestEntry[]>>((acc, i) => {
      (acc[i.borrowing_id] = acc[i.borrowing_id] || []).push(i); return acc;
    }, {});

    const enriched = (bRows || []).map(b => enrichBorrowing(
      b, repByB[b.id] || [], allocByB[b.id] || [], intByB[b.id] || [],
      b.project_id ? projMap[b.project_id] : undefined
    ));
    setBorrowings(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const totals = useMemo(() => borrowings.reduce(
    (acc, b) => ({
      borrowed: acc.borrowed + b.borrowed_amount,
      charges: acc.charges + b.totalCharges,
      netReceived: acc.netReceived + b.netReceived,
      interest: acc.interest + b.interestAccrued,
      interestRecorded: acc.interestRecorded + b.totalInterestRecorded,
      repaid: acc.repaid + b.totalRepaid,
      outstanding: acc.outstanding + b.outstandingBalance,
      allocated: acc.allocated + b.totalAllocated,
      unallocated: acc.unallocated + b.unallocated,
    }),
    { borrowed: 0, charges: 0, netReceived: 0, interest: 0, interestRecorded: 0, repaid: 0, outstanding: 0, allocated: 0, unallocated: 0 }
  ), [borrowings]);

  const handleAddBorrowing = async () => {
    if (!newLender || !newAmount || Number(newAmount) <= 0) {
      toast.error("Enter lender name and amount"); return;
    }
    const { data, error } = await supabase.from("borrowings").insert({
      type: newType, lender: newLender, borrowed_amount: Number(newAmount),
      processing_fee: Number(newProcessing) || 0, bank_charges: Number(newBankCharges) || 0,
      penalty_charges: Number(newPenalty) || 0, monthly_rate: Number(newRate) || 0,
      borrow_date: newDate, notes: newNotes || null,
      project_id: newProjectId || null,
    }).select().single();
    if (error || !data) { toast.error("Failed to add borrowing"); return; }
    await postLedger(borrowingLedger(data));
    toast.success("Borrowing added");
    setAddOpen(false);
    setNewLender(""); setNewAmount(""); setNewRate(""); setNewProcessing("");
    setNewBankCharges(""); setNewPenalty(""); setNewNotes(""); setNewProjectId("");
    fetchData();
  };

  const handleAddRepayment = async () => {
    if (!selectedBorrowing || !repayAmount || Number(repayAmount) <= 0) {
      toast.error("Enter a valid repayment amount"); return;
    }
    const { data, error } = await supabase.from("repayments").insert({
      borrowing_id: selectedBorrowing.id, amount: Number(repayAmount),
      date: repayDate, note: repayNote || "Repayment",
    }).select().single();
    if (error || !data) { toast.error("Failed to record repayment"); return; }
    await postLedger(repaymentLedger(data, selectedBorrowing.type));
    toast.success(`Repayment of ${fmt(Number(repayAmount))} recorded`);
    setRepayAmount(""); setRepayNote(""); setShowRepayForm(false);
    await fetchData();
  };

  const handleAddAllocation = async () => {
    if (!selectedBorrowing || !allocProjectId || !allocAmount || Number(allocAmount) <= 0) {
      toast.error("Select project and enter amount"); return;
    }
    if (Number(allocAmount) > selectedBorrowing.unallocated) {
      toast.error(`Only ${fmt(selectedBorrowing.unallocated)} available to allocate`); return;
    }
    const allocAmt = Number(allocAmount);
    // Calculate proportional share of charges
    const proportion = selectedBorrowing.borrowed_amount > 0 ? allocAmt / selectedBorrowing.borrowed_amount : 0;
    const proportionalCharges = {
      processingFee: Math.round((selectedBorrowing.processing_fee || 0) * proportion),
      bankCharges: Math.round((selectedBorrowing.bank_charges || 0) * proportion),
      penalty: Math.round((selectedBorrowing.penalty_charges || 0) * proportion),
    };
    const totalPropCharges = proportionalCharges.processingFee + proportionalCharges.bankCharges + proportionalCharges.penalty;

    const { data, error } = await supabase.from("fund_allocations").insert({
      borrowing_id: selectedBorrowing.id, project_id: allocProjectId,
      amount: allocAmt, date: TODAY, note: allocNote || null,
    }).select().single();
    if (error || !data) { toast.error("Failed to allocate funds"); return; }
    const projName = projects.find(p => p.id === allocProjectId)?.name || "";
    await postLedger(fundAllocationLedger({ ...data, lender: selectedBorrowing.lender, proportionalCharges }));
    toast.success(`${fmt(allocAmt)} allocated to ${projName}${totalPropCharges > 0 ? ` (+ ${fmt(totalPropCharges)} charges)` : ""}`);
    setAllocAmount(""); setAllocNote(""); setAllocProjectId(""); setShowAllocForm(false);
    await fetchData();
  };

  const handleRecordInterest = async () => {
    if (!selectedBorrowing || !intAmount || Number(intAmount) <= 0 || !intPeriodStart || !intPeriodEnd) {
      toast.error("Fill all interest fields"); return;
    }
    const { data, error } = await supabase.from("interest_entries").insert({
      borrowing_id: selectedBorrowing.id,
      project_id: intProjectId || null,
      amount: Number(intAmount),
      period_start: intPeriodStart,
      period_end: intPeriodEnd,
      rate_used: selectedBorrowing.monthly_rate || 0,
      principal_used: selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid,
    }).select().single();
    if (error || !data) { toast.error("Failed to record interest"); return; }
    await postLedger(interestLedger({ ...data, lender: selectedBorrowing.lender }));
    toast.success(`Interest of ${fmt(Number(intAmount))} recorded`);
    setIntAmount(""); setIntPeriodStart(""); setIntProjectId(""); setShowInterestForm(false);
    await fetchData();
  };

  useEffect(() => {
    if (selectedBorrowing) {
      const updated = borrowings.find(b => b.id === selectedBorrowing.id);
      if (updated) setSelectedBorrowing(updated);
    }
  }, [borrowings]);

  return (
    <div className="space-y-6">
      <PageHeader title="Borrowings" description="Track money source, where invested, interest & repayments">
        {canAdmin && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Borrowing</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Add Borrowing</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <Tabs value={newType} onValueChange={(v) => setNewType(v as "loan" | "credit-card")}>
                <TabsList className="w-full">
                  <TabsTrigger value="loan" className="flex-1">Bank / Personal Loan</TabsTrigger>
                  <TabsTrigger value="credit-card" className="flex-1">Credit Card</TabsTrigger>
                </TabsList>
              </Tabs>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>{newType === "credit-card" ? "Credit Card Name" : "Lender Name"}</Label>
                  <Input placeholder={newType === "credit-card" ? "e.g. HDFC Regalia" : "e.g. SBI Bank"} value={newLender} onChange={e => setNewLender(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Primary Project (optional)</Label>
                  <Select value={newProjectId} onValueChange={setNewProjectId}>
                    <SelectTrigger><SelectValue placeholder="General / No project" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">General (no project)</SelectItem>
                      {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Amount (₹)</Label><Input type="number" placeholder="10,00,000" value={newAmount} onChange={e => setNewAmount(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Monthly Interest (%)</Label><Input type="number" step="0.1" placeholder="1.5" value={newRate} onChange={e => setNewRate(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5"><Label>Processing Fee</Label><Input type="number" placeholder="0" value={newProcessing} onChange={e => setNewProcessing(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Bank Charges</Label><Input type="number" placeholder="0" value={newBankCharges} onChange={e => setNewBankCharges(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Penalty</Label><Input type="number" placeholder="0" value={newPenalty} onChange={e => setNewPenalty(e.target.value)} /></div>
                </div>
                <div className="space-y-1.5"><Label>Borrow Date</Label><Input type="date" value={newDate} onChange={e => setNewDate(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Notes</Label><Input placeholder="Optional notes" value={newNotes} onChange={e => setNewNotes(e.target.value)} /></div>
              </div>
              <Button className="w-full mt-2" onClick={handleAddBorrowing}>Add Borrowing</Button>
            </div>
          </DialogContent>
        </Dialog>
        )}
      </PageHeader>

      {/* Cash-in-Hand Hero */}
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-primary/10">
                <Wallet className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">Cash In Hand (from Borrowings)</p>
                <p className="text-2xl sm:text-3xl font-bold">{fmt(totals.unallocated)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Net received {fmt(totals.netReceived)} − Allocated {fmt(totals.allocated)}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs py-1 px-3">
                <Send className="w-3 h-3 mr-1" />
                Allocated: {fmt(totals.allocated)}
              </Badge>
              <Badge variant="outline" className="bg-warning/10 text-warning border-warning/20 text-xs py-1 px-3">
                <AlertTriangle className="w-3 h-3 mr-1" />
                Outstanding: {fmt(totals.outstanding)}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <StatCard title="Total Borrowed" value={fmt(totals.borrowed)} icon={Landmark} variant="accent" />
        <StatCard title="Charges" value={fmt(totals.charges)} icon={Calculator} variant="warning" />
        <StatCard title="Net Received" value={fmt(totals.netReceived)} icon={ArrowDownRight} variant="primary" />
        <StatCard title="Allocated" value={fmt(totals.allocated)} icon={FolderKanban} variant="primary" />
        <StatCard title="Interest (Est.)" value={fmt(totals.interest)} icon={TrendingDown} variant="warning" />
        <StatCard title="Interest (Rec.)" value={fmt(totals.interestRecorded)} icon={TrendingDown} variant="warning" />
        <StatCard title="Repaid" value={fmt(totals.repaid)} icon={ArrowUpRight} variant="success" />
        <StatCard title="Outstanding" value={fmt(totals.outstanding)} icon={Banknote} variant="default" />
      </div>

      {/* Fund Allocation Summary by Project */}
      {totals.allocated > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FolderKanban className="w-4 h-4" /> Where Money Was Invested (Fund Allocations)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {(() => {
                const byProject: Record<string, { name: string; amount: number; charges: number; sources: string[] }> = {};
                borrowings.forEach(b => {
                  b.allocations.forEach(a => {
                    if (!byProject[a.project_id]) byProject[a.project_id] = { name: a.projectName || "—", amount: 0, charges: 0, sources: [] };
                    byProject[a.project_id].amount += a.amount;
                    const prop = b.borrowed_amount > 0 ? a.amount / b.borrowed_amount : 0;
                    byProject[a.project_id].charges += Math.round(b.totalCharges * prop);
                    if (!byProject[a.project_id].sources.includes(b.lender)) byProject[a.project_id].sources.push(b.lender);
                  });
                });
                return Object.entries(byProject).map(([pid, data]) => (
                  <div key={pid} className="flex justify-between items-center py-2.5 px-3 rounded-lg bg-muted/50">
                    <div>
                      <p className="font-medium text-sm">{data.name}</p>
                      <p className="text-xs text-muted-foreground">
                        From: {data.sources.join(", ")}
                        {data.charges > 0 && <span className="text-warning ml-1">• Charges: {fmt(data.charges)}</span>}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-primary">{fmt(data.amount)}</span>
                      {data.charges > 0 && <p className="text-[10px] text-warning">+ {fmt(data.charges)} charges</p>}
                    </div>
                  </div>
                ));
              })()}
              <Separator />
              <div className="flex justify-between font-bold px-3">
                <span>Total Allocated to Projects</span>
                <span className="text-primary">{fmt(totals.allocated)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Borrowings Table */}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">All Borrowings</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center text-muted-foreground py-8">Loading...</p>
          ) : borrowings.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No borrowings yet.</p>
          ) : (
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <table className="w-full text-sm min-w-[900px]">
                <thead>
                  <tr className="border-b">
                    {["Type", "Lender", "Project", "Borrowed", "Charges", "Net", "Allocated", "Rate/M", "Interest", "Repaid", "Balance"].map(h => (
                      <th key={h} className="text-left py-3 px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {borrowings.map((b) => (
                    <tr key={b.id} className="border-b last:border-0 hover:bg-muted/50 transition-colors cursor-pointer"
                      onClick={() => { setSelectedBorrowing(b); setShowRepayForm(false); setShowAllocForm(false); setShowInterestForm(false); }}>
                      <td className="py-3 px-2">
                        <Badge variant="outline" className={cn("text-[11px]",
                          b.type === "credit-card" ? "bg-accent/10 text-accent border-accent/20" : "bg-primary/10 text-primary border-primary/20"
                        )}>{b.type === "credit-card" ? "CC" : "Loan"}</Badge>
                      </td>
                      <td className="py-3 px-2 font-medium max-w-[120px] truncate">{b.lender}</td>
                      <td className="py-3 px-2 text-xs text-muted-foreground max-w-[100px] truncate">{b.projectName || "General"}</td>
                      <td className="py-3 px-2">{fmt(b.borrowed_amount)}</td>
                      <td className="py-3 px-2 text-warning">{fmt(b.totalCharges)}</td>
                      <td className="py-3 px-2 text-primary font-medium">{fmt(b.netReceived)}</td>
                      <td className="py-3 px-2">{fmt(b.totalAllocated)}</td>
                      <td className="py-3 px-2">{b.monthly_rate}%</td>
                      <td className="py-3 px-2 text-warning">{fmt(b.interestAccrued)}</td>
                      <td className="py-3 px-2 text-success">{fmt(b.totalRepaid)}</td>
                      <td className="py-3 px-2 font-semibold">{fmt(b.outstandingBalance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={!!selectedBorrowing} onOpenChange={(o) => { if (!o) { setSelectedBorrowing(null); setShowRepayForm(false); setShowAllocForm(false); setShowInterestForm(false); } }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {selectedBorrowing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {selectedBorrowing.type === "credit-card" ? <CreditCardIcon className="w-5 h-5" /> : <Landmark className="w-5 h-5" />}
                  {selectedBorrowing.lender}
                  {selectedBorrowing.projectName && (
                    <Badge variant="outline" className="text-xs ml-2">{selectedBorrowing.projectName}</Badge>
                  )}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">Borrowed</p>
                    <p className="font-bold text-lg">{fmt(selectedBorrowing.borrowed_amount)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">Net Received</p>
                    <p className="font-bold text-lg text-primary">{fmt(selectedBorrowing.netReceived)}</p>
                  </div>
                </div>

                {/* Charges */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Charges & Distribution</h4>
                  <div className="text-sm space-y-1.5">
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Processing Fee</span><span>{fmt(selectedBorrowing.processing_fee || 0)}</span></div>
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Bank Charges</span><span>{fmt(selectedBorrowing.bank_charges || 0)}</span></div>
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Penalty</span><span>{fmt(selectedBorrowing.penalty_charges || 0)}</span></div>
                    <Separator />
                    <div className="flex justify-between px-2 font-semibold"><span>Total Charges</span><span className="text-warning">{fmt(selectedBorrowing.totalCharges)}</span></div>
                  </div>
                  {selectedBorrowing.totalCharges > 0 && selectedBorrowing.allocations.length > 0 && (
                    <div className="mt-2 p-2 rounded-lg bg-warning/5 text-xs space-y-1">
                      <p className="font-semibold text-warning">Charge Distribution by Project:</p>
                      {(() => {
                        const chargesByProject: Record<string, { name: string; share: number }> = {};
                        selectedBorrowing.allocations.forEach(a => {
                          const prop = selectedBorrowing.borrowed_amount > 0 ? a.amount / selectedBorrowing.borrowed_amount : 0;
                          const share = Math.round(selectedBorrowing.totalCharges * prop);
                          if (!chargesByProject[a.project_id]) chargesByProject[a.project_id] = { name: a.projectName || "—", share: 0 };
                          chargesByProject[a.project_id].share += share;
                        });
                        return Object.values(chargesByProject).map((d, i) => (
                          <div key={i} className="flex justify-between px-1">
                            <span>{d.name}</span>
                            <span className="font-medium text-warning">{fmt(d.share)}</span>
                          </div>
                        ));
                      })()}
                      {selectedBorrowing.unallocated > 0 && (
                        <div className="flex justify-between px-1 text-muted-foreground">
                          <span>Unallocated ({(selectedBorrowing.unallocated / selectedBorrowing.borrowed_amount * 100).toFixed(0)}%)</span>
                          <span>{fmt(Math.round(selectedBorrowing.totalCharges * (selectedBorrowing.unallocated / selectedBorrowing.borrowed_amount)))}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Key metrics */}
                <div className="grid grid-cols-4 gap-2 text-sm text-center">
                  <div className="p-2 rounded-lg bg-warning/5">
                    <p className="text-[10px] text-muted-foreground">Interest</p>
                    <p className="font-bold text-warning text-xs">{fmt(selectedBorrowing.interestAccrued)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-success/5">
                    <p className="text-[10px] text-muted-foreground">Repaid</p>
                    <p className="font-bold text-success text-xs">{fmt(selectedBorrowing.totalRepaid)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-primary/5">
                    <p className="text-[10px] text-muted-foreground">Allocated</p>
                    <p className="font-bold text-primary text-xs">{fmt(selectedBorrowing.totalAllocated)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-destructive/5">
                    <p className="text-[10px] text-muted-foreground">Outstanding</p>
                    <p className="font-bold text-destructive text-xs">{fmt(selectedBorrowing.outstandingBalance)}</p>
                  </div>
                </div>

                {/* Fund Allocations */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold flex items-center gap-2">
                    <Send className="w-3 h-3" /> Fund Allocations ({selectedBorrowing.allocations.length})
                    <Badge variant="outline" className="text-[10px] ml-auto">
                      Unallocated: {fmt(selectedBorrowing.unallocated)}
                    </Badge>
                  </h4>
                  {selectedBorrowing.allocations.length === 0 ? (
                    <p className="text-sm text-muted-foreground px-2">No allocations yet – money not assigned to any project</p>
                  ) : (
                    <div className="text-sm space-y-1 max-h-40 overflow-y-auto">
                      {selectedBorrowing.allocations.map(a => {
                        const prop = selectedBorrowing.borrowed_amount > 0 ? a.amount / selectedBorrowing.borrowed_amount : 0;
                        const propCharges = Math.round(selectedBorrowing.totalCharges * prop);
                        return (
                          <div key={a.id} className="px-3 py-2 rounded bg-muted/50">
                            <div className="flex justify-between">
                              <div>
                                <span className="font-medium">{a.projectName}</span>
                                <span className="text-xs text-muted-foreground ml-2">{a.date}</span>
                                {a.note && <span className="text-xs text-muted-foreground ml-1">— {a.note}</span>}
                              </div>
                              <span className="font-medium text-primary">{fmt(a.amount)}</span>
                            </div>
                            {propCharges > 0 && (
                              <p className="text-[10px] text-warning mt-0.5">
                                Bears {fmt(propCharges)} charges ({(prop * 100).toFixed(0)}% of {fmt(selectedBorrowing.totalCharges)})
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Interest Entries */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Interest Recorded ({selectedBorrowing.interestEntries.length})</h4>
                  {selectedBorrowing.interestEntries.length > 0 && (
                    <div className="text-sm space-y-1 max-h-32 overflow-y-auto">
                      {selectedBorrowing.interestEntries.map(i => (
                        <div key={i.id} className="flex justify-between px-3 py-2 rounded bg-warning/5">
                          <span className="text-muted-foreground">{i.period_start} → {i.period_end}</span>
                          <span className="font-medium text-warning">{fmt(i.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Repayments */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Repayments ({selectedBorrowing.repayments.length})</h4>
                  {selectedBorrowing.repayments.length > 0 && (
                    <div className="text-sm space-y-1 max-h-32 overflow-y-auto">
                      {selectedBorrowing.repayments.map(r => (
                        <div key={r.id} className="flex justify-between px-3 py-2 rounded bg-muted/50">
                          <div>
                            <span className="text-muted-foreground">{r.date}</span>
                            {r.note && <span className="text-xs text-muted-foreground ml-2">— {r.note}</span>}
                          </div>
                          <span className="font-medium text-success">{fmt(r.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Action forms */}
                {showAllocForm ? (
                  <div className="space-y-3 p-4 rounded-lg border border-primary/20 bg-primary/5">
                    <h4 className="text-sm font-semibold">Allocate Funds to Project</h4>
                    <p className="text-xs text-muted-foreground">Available: {fmt(selectedBorrowing.unallocated)}</p>
                    <Select value={allocProjectId} onValueChange={setAllocProjectId}>
                      <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                      <SelectContent>
                        {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label className="text-xs">Amount (₹)</Label><Input type="number" value={allocAmount} onChange={e => setAllocAmount(e.target.value)} /></div>
                      <div className="space-y-1.5"><Label className="text-xs">Note</Label><Input placeholder="Purpose" value={allocNote} onChange={e => setAllocNote(e.target.value)} /></div>
                    </div>
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={handleAddAllocation}><Send className="w-4 h-4 mr-1" /> Allocate</Button>
                      <Button variant="outline" onClick={() => setShowAllocForm(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : showInterestForm ? (
                  <div className="space-y-3 p-4 rounded-lg border border-warning/20 bg-warning/5">
                    <h4 className="text-sm font-semibold">Record Interest Charge</h4>
                    <Select value={intProjectId} onValueChange={(v) => {
                      setIntProjectId(v);
                      // Auto-calculate interest for selected project
                      if (selectedBorrowing && v && v !== "none" && intPeriodStart && intPeriodEnd) {
                        const allocForProject = selectedBorrowing.allocations
                          .filter(a => a.project_id === v)
                          .reduce((s, a) => s + a.amount, 0);
                        const days = daysBetween(intPeriodStart, intPeriodEnd);
                        const autoInt = calcInterest(allocForProject, selectedBorrowing.monthly_rate || 0, days);
                        setIntAmount(String(autoInt));
                      }
                    }}>
                      <SelectTrigger><SelectValue placeholder="Charge to project (optional)" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">General</SelectItem>
                        {selectedBorrowing.allocations.length > 0 ? (
                          [...new Map(selectedBorrowing.allocations.map(a => [a.project_id, a])).values()].map(a => (
                            <SelectItem key={a.project_id} value={a.project_id}>
                              {a.projectName} ({fmt(selectedBorrowing.allocations.filter(x => x.project_id === a.project_id).reduce((s, x) => s + x.amount, 0))} allocated)
                            </SelectItem>
                          ))
                        ) : (
                          projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)
                        )}
                      </SelectContent>
                    </Select>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label className="text-xs">Period Start</Label><Input type="date" value={intPeriodStart} onChange={e => {
                        setIntPeriodStart(e.target.value);
                        // Auto-recalculate
                        if (selectedBorrowing && intProjectId && intProjectId !== "none" && e.target.value && intPeriodEnd) {
                          const allocForProject = selectedBorrowing.allocations.filter(a => a.project_id === intProjectId).reduce((s, a) => s + a.amount, 0);
                          const days = daysBetween(e.target.value, intPeriodEnd);
                          setIntAmount(String(calcInterest(allocForProject, selectedBorrowing.monthly_rate || 0, days)));
                        }
                      }} /></div>
                      <div className="space-y-1.5"><Label className="text-xs">Period End</Label><Input type="date" value={intPeriodEnd} onChange={e => {
                        setIntPeriodEnd(e.target.value);
                        if (selectedBorrowing && intProjectId && intProjectId !== "none" && intPeriodStart && e.target.value) {
                          const allocForProject = selectedBorrowing.allocations.filter(a => a.project_id === intProjectId).reduce((s, a) => s + a.amount, 0);
                          const days = daysBetween(intPeriodStart, e.target.value);
                          setIntAmount(String(calcInterest(allocForProject, selectedBorrowing.monthly_rate || 0, days)));
                        }
                      }} /></div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Interest Amount (₹) — auto-calculated or enter manually</Label>
                      <Input type="number" value={intAmount} onChange={e => setIntAmount(e.target.value)} />
                      {intProjectId && intProjectId !== "none" && selectedBorrowing && (
                        <p className="text-[10px] text-muted-foreground">
                          Based on {fmt(selectedBorrowing.allocations.filter(a => a.project_id === intProjectId).reduce((s, a) => s + a.amount, 0))} allocated × {selectedBorrowing.monthly_rate}%/month
                          {intPeriodStart && intPeriodEnd && ` × ${daysBetween(intPeriodStart, intPeriodEnd)} days`}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button className="flex-1" variant="outline" onClick={handleRecordInterest}>Record Interest</Button>
                      <Button variant="outline" onClick={() => setShowInterestForm(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : showRepayForm ? (
                  <div className="space-y-3 p-4 rounded-lg border border-success/20 bg-success/5">
                    <h4 className="text-sm font-semibold">Record Repayment</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label className="text-xs">Amount (₹)</Label><Input type="number" value={repayAmount} onChange={e => setRepayAmount(e.target.value)} /></div>
                      <div className="space-y-1.5"><Label className="text-xs">Date</Label><Input type="date" value={repayDate} onChange={e => setRepayDate(e.target.value)} /></div>
                    </div>
                    <div className="space-y-1.5"><Label className="text-xs">Note</Label><Input placeholder="e.g. EMI payment" value={repayNote} onChange={e => setRepayNote(e.target.value)} /></div>
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={handleAddRepayment}><HandCoins className="w-4 h-4 mr-1" /> Repay</Button>
                      <Button variant="outline" onClick={() => setShowRepayForm(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <Button variant="outline" size="sm" onClick={() => { setShowAllocForm(true); setShowRepayForm(false); setShowInterestForm(false); }}>
                      <Send className="w-3 h-3 mr-1" /> Allocate
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => { setShowInterestForm(true); setShowAllocForm(false); setShowRepayForm(false); }}>
                      <TrendingDown className="w-3 h-3 mr-1" /> Interest
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => { setShowRepayForm(true); setShowAllocForm(false); setShowInterestForm(false); }}>
                      <HandCoins className="w-3 h-3 mr-1" /> Repay
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
