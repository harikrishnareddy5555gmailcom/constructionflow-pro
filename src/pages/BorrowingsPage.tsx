import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Plus, Landmark, TrendingDown, CreditCard as CreditCardIcon,
  HandCoins, Wallet, IndianRupee, ArrowDownRight, ArrowUpRight,
  Calculator, Banknote, AlertTriangle, Receipt, FolderKanban, Send, Trash2, CheckCircle2
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { postLedger, borrowingLedger, repaymentLedger, fundAllocationLedger, interestLedger } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";
import { ReminderSection } from "@/components/ReminderSection";
import { calculateCashInHand, normalizeSelectValue } from "@/lib/finance";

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
  isFullyPaid: boolean;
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
  
  const isFullyPaid = b.status === "Closed" || totalRepaid >= b.borrowed_amount;
  const remainingPrincipal = Math.max(0, b.borrowed_amount - totalRepaid);
  
  // Don't calculate accrued interest if fully paid, closed, or EMI type
  let interestAccrued = 0;
  if (!isFullyPaid && remainingPrincipal > 0) {
    // Calculate interest on remaining principal from last repayment date or borrow date
    const lastRepaymentDate = repayments.length > 0 
      ? repayments[repayments.length - 1].date 
      : b.borrow_date;
    const days = daysBetween(lastRepaymentDate, TODAY);
    interestAccrued = calcInterest(remainingPrincipal, b.monthly_rate || 0, days);
  }
  
  const outstandingBalance = isFullyPaid ? 0 : remainingPrincipal + interestAccrued;
  const unallocated = netReceived - totalAllocated;
  return {
    ...b, repayments, allocations, interestEntries,
    totalCharges, netReceived, totalRepaid, totalAllocated,
    totalInterestRecorded, interestAccrued, outstandingBalance, projectName, unallocated,
    isFullyPaid
  };
};

/* ─── Mini stat pill for summary row ─── */
function MiniStat({ label, value, color = "text-foreground" }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex flex-col items-center p-3 rounded-xl bg-card border min-w-[120px]">
      <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1">{label}</span>
      <span className={cn("text-sm font-bold", color)}>{value}</span>
    </div>
  );
}

export default function BorrowingsPage() {
  const { canAdmin, profileName } = useAuth();
  const [borrowings, setBorrowings] = useState<BorrowingWithDetails[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBorrowing, setSelectedBorrowing] = useState<BorrowingWithDetails | null>(null);
  const [spendTotals, setSpendTotals] = useState({ expenses: 0, rentals: 0, contractPay: 0, clientPay: 0, retentionReleased: 0, repaid: 0 });
  const [repayAmount, setRepayAmount] = useState("");
  const [repayDate, setRepayDate] = useState(TODAY);
  const [repayNote, setRepayNote] = useState("");
  const [showRepayForm, setShowRepayForm] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const [showAllocForm, setShowAllocForm] = useState(false);
  const [allocProjectId, setAllocProjectId] = useState("");
  const [allocAmount, setAllocAmount] = useState("");
  const [allocNote, setAllocNote] = useState("");

  const [showInterestForm, setShowInterestForm] = useState(false);
  const [intProjectId, setIntProjectId] = useState("");

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<{ type: "borrowing" | "allocation" | "interest" | "repayment"; id: string; label: string } | null>(null);
  const [intAmount, setIntAmount] = useState("");
  const [intPeriodStart, setIntPeriodStart] = useState("");
  const [intPeriodEnd, setIntPeriodEnd] = useState(TODAY);

  const [newType, setNewType] = useState<"loan" | "credit-card" | "personal">("loan");
  const [newLender, setNewLender] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newRate, setNewRate] = useState("");
  const [newProcessing, setNewProcessing] = useState("");
  const [newBankCharges, setNewBankCharges] = useState("");
  const [newPenalty, setNewPenalty] = useState("");
  const [newDate, setNewDate] = useState(TODAY);
  const [newNotes, setNewNotes] = useState("");
  const [newProjectId, setNewProjectId] = useState("");
  const [newBorrowedBy, setNewBorrowedBy] = useState("");

  // Reminder fields
  const [newReminderEnabled, setNewReminderEnabled] = useState(false);
  const [newReminderType, setNewReminderType] = useState("emi");
  const [newDueDay, setNewDueDay] = useState("1");
  const [newEmiAmount, setNewEmiAmount] = useState("");
  const [newReminderEndDate, setNewReminderEndDate] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: bRows }, { data: rRows }, { data: aRows }, { data: iRows }, { data: proj }, { data: partnerRows },
      { data: expData }, { data: rentalData }, { data: rentalPayData }, { data: contractPayData }, { data: payData }, { data: ledgerData }, { data: workContracts }
    ] = await Promise.all([
      supabase.from("borrowings").select("*").order("borrow_date", { ascending: false }),
      supabase.from("repayments").select("*").order("date", { ascending: true }),
      supabase.from("fund_allocations").select("*").order("date"),
      supabase.from("interest_entries").select("*").order("period_end"),
      supabase.from("projects").select("id, name").order("name"),
      supabase.from("partners").select("id, name").order("name"),
      supabase.from("expenses").select("amount"),
      supabase.from("equipment_rentals").select("advance_paid"),
      supabase.from("rental_payments").select("amount"),
      supabase.from("contract_payments").select("amount"),
      supabase.from("payments").select("amount").eq("status", "Received"),
      supabase.from("ledger_entries").select("transaction_type, amount"),
      supabase.from("work_contracts").select("id"),
    ]);
    setProjects(proj || []);
    setPartners(partnerRows || []);
    const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));

    // Calculate spend totals for cash-in-hand
    const totalExpenses = (expData || []).reduce((s, e) => s + (e.amount || 0), 0);
    const totalRentalAdv = (rentalData || []).reduce((s, r) => s + (r.advance_paid || 0), 0);
    const totalRentalPay = (rentalPayData || []).reduce((s, r) => s + (r.amount || 0), 0);
    const totalContractPay = (contractPayData || []).reduce((s, c) => s + (c.amount || 0), 0);
    const totalClientPay = (payData || []).reduce((s, p) => s + (p.amount || 0), 0);
    const totalRetentionReleased = (ledgerData || []).reduce((s, entry) => s + (entry.transaction_type === "Retention Release" ? entry.amount || 0 : 0), 0);
    const totalRepaid = (rRows || []).reduce((s, r) => s + (r.amount || 0), 0);
    setSpendTotals({
      expenses: totalExpenses,
      rentals: totalRentalAdv + totalRentalPay,
      contractPay: totalContractPay,
      clientPay: totalClientPay,
      retentionReleased: totalRetentionReleased,
      repaid: totalRepaid,
    });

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
    if (!newBorrowedBy) {
      toast.error("Select who borrowed the money"); return;
    }
    const { data, error } = await supabase.from("borrowings").insert({
      type: newType, lender: newLender, borrowed_amount: Number(newAmount),
      processing_fee: Number(newProcessing) || 0, bank_charges: Number(newBankCharges) || 0,
      penalty_charges: Number(newPenalty) || 0, monthly_rate: Number(newRate) || 0,
      borrow_date: newDate, notes: newNotes || null,
      project_id: normalizeSelectValue(newProjectId),
      borrowed_by: newBorrowedBy || null,
      added_by: profileName || null,
    } as any).select().single();
    if (error || !data) { toast.error("Failed to add borrowing"); return; }
    await postLedger(borrowingLedger(data));
    // Create reminder if enabled
    if (newReminderEnabled && data) {
      await supabase.from("borrowing_reminders").insert({
        borrowing_id: data.id,
        reminder_type: newReminderType,
        due_day: Number(newDueDay) || 1,
        emi_amount: Number(newEmiAmount) || 0,
        start_date: newDate,
        end_date: newReminderEndDate || null,
        notes: `${newReminderType === "emi" ? "EMI" : newReminderType === "credit_card_due" ? "Credit Card Due" : "Repayment"} for ${newLender}`,
        is_active: true,
      });
    }
    toast.success("Borrowing added");
    setAddOpen(false);
    setNewLender(""); setNewAmount(""); setNewRate(""); setNewProcessing("");
    setNewBankCharges(""); setNewPenalty(""); setNewNotes(""); setNewProjectId(""); setNewBorrowedBy("");
    setNewReminderEnabled(false); setNewReminderType("emi"); setNewDueDay("1"); setNewEmiAmount(""); setNewReminderEndDate("");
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
    
    // Check if fully paid after this repayment
    const newTotalRepaid = selectedBorrowing.totalRepaid + Number(repayAmount);
    if (newTotalRepaid >= selectedBorrowing.borrowed_amount) {
      await supabase.from("borrowings").update({ status: "Closed" } as any).eq("id", selectedBorrowing.id);
      toast.success(`Fully paid! Borrowing marked as Closed.`);
    } else {
      toast.success(`Repayment of ${fmt(Number(repayAmount))} recorded`);
    }
    setRepayAmount(""); setRepayNote(""); setShowRepayForm(false);
    await fetchData();
  };

  const handleMarkFullyPaid = async () => {
    if (!selectedBorrowing) return;
    const { error } = await supabase.from("borrowings").update({ status: "Closed" } as any).eq("id", selectedBorrowing.id);
    if (error) { toast.error("Failed to update status"); return; }
    toast.success("Borrowing marked as Fully Paid / Closed");
    await fetchData();
  };

  const handleReopenBorrowing = async () => {
    if (!selectedBorrowing) return;
    const { error } = await supabase.from("borrowings").update({ status: "Active" } as any).eq("id", selectedBorrowing.id);
    if (error) { toast.error("Failed to update status"); return; }
    toast.success("Borrowing reopened");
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
    if (selectedBorrowing.isFullyPaid) {
      toast.error("Cannot record interest for a fully paid borrowing"); return;
    }
    const remainingPrincipal = Math.max(0, selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid);
    const { data, error } = await supabase.from("interest_entries").insert({
      borrowing_id: selectedBorrowing.id,
      project_id: normalizeSelectValue(intProjectId),
      amount: Number(intAmount),
      period_start: intPeriodStart,
      period_end: intPeriodEnd,
      rate_used: selectedBorrowing.monthly_rate || 0,
      principal_used: remainingPrincipal,
    }).select().single();
    if (error || !data) { toast.error("Failed to record interest"); return; }
    await postLedger(interestLedger({ ...data, lender: selectedBorrowing.lender }));
    toast.success(`Interest of ${fmt(Number(intAmount))} recorded`);
    setIntAmount(""); setIntPeriodStart(""); setIntProjectId(""); setShowInterestForm(false);
    await fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { type, id } = deleteTarget;
    let error: any;
    if (type === "borrowing") {
      await supabase.from("interest_entries").delete().eq("borrowing_id", id);
      await supabase.from("fund_allocations").delete().eq("borrowing_id", id);
      await supabase.from("repayments").delete().eq("borrowing_id", id);
      await supabase.from("ledger_entries").delete().eq("reference_id", id);
      ({ error } = await supabase.from("borrowings").delete().eq("id", id));
      if (!error) { setSelectedBorrowing(null); }
    } else if (type === "allocation") {
      await supabase.from("ledger_entries").delete().eq("reference_id", id);
      ({ error } = await supabase.from("fund_allocations").delete().eq("id", id));
    } else if (type === "interest") {
      await supabase.from("ledger_entries").delete().eq("reference_id", id);
      ({ error } = await supabase.from("interest_entries").delete().eq("id", id));
    } else if (type === "repayment") {
      await supabase.from("ledger_entries").delete().eq("reference_id", id);
      ({ error } = await supabase.from("repayments").delete().eq("id", id));
      if (!error && selectedBorrowing) {
        const remainingRepaid = selectedBorrowing.repayments
          .filter((repayment) => repayment.id !== id)
          .reduce((sum, repayment) => sum + repayment.amount, 0);
        await supabase
          .from("borrowings")
          .update({ status: remainingRepaid >= selectedBorrowing.borrowed_amount ? "Closed" : "Active" } as any)
          .eq("id", selectedBorrowing.id);
      }
    }
    if (error) { toast.error("Failed to delete"); } else { toast.success("Deleted successfully"); }
    setDeleteTarget(null);
    await fetchData();
  };

  useEffect(() => {
    if (selectedBorrowing) {
      const updated = borrowings.find(b => b.id === selectedBorrowing.id);
      if (updated) setSelectedBorrowing(updated);
    }
  }, [borrowings]);

  const openDetail = (b: BorrowingWithDetails) => {
    setSelectedBorrowing(b);
    setShowRepayForm(false);
    setShowAllocForm(false);
    setShowInterestForm(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Borrowings" description="Track money sources, fund allocation, interest & repayments">
        {canAdmin && (
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 mr-1" /> Add Borrowing</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Add Borrowing</DialogTitle></DialogHeader>
              <div className="grid gap-4 py-4">
                <Tabs value={newType} onValueChange={(v) => setNewType(v as "loan" | "credit-card" | "personal")}>
                  <TabsList className="w-full">
                    <TabsTrigger value="loan" className="flex-1">Bank Loan</TabsTrigger>
                    <TabsTrigger value="credit-card" className="flex-1">Credit Card</TabsTrigger>
                    <TabsTrigger value="personal" className="flex-1">Personal</TabsTrigger>
                  </TabsList>
                </Tabs>
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>{newType === "credit-card" ? "Credit Card Name" : newType === "personal" ? "Person Name" : "Bank / Lender Name"}</Label>
                    <Input placeholder={newType === "credit-card" ? "e.g. HDFC Regalia" : newType === "personal" ? "e.g. Ramesh" : "e.g. SBI Bank"} value={newLender} onChange={e => setNewLender(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Borrowed By (Partner) <span className="text-destructive">*</span></Label>
                    <Select value={newBorrowedBy} onValueChange={setNewBorrowedBy}>
                      <SelectTrigger><SelectValue placeholder="Select partner who borrowed" /></SelectTrigger>
                      <SelectContent>
                        {partners.map(p => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] text-muted-foreground">Track which partner is responsible for this borrowing</p>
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
                  
                  {/* ─── Reminder / Due Date Section ─── */}
                  <Separator />
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <input type="checkbox" id="reminder-toggle" checked={newReminderEnabled} onChange={e => setNewReminderEnabled(e.target.checked)} className="rounded border-input" />
                      <Label htmlFor="reminder-toggle" className="text-sm font-medium cursor-pointer">Set Payment Reminder / Due Date</Label>
                    </div>
                    {newReminderEnabled && (
                      <div className="space-y-3 pl-1 border-l-2 border-primary/20 ml-1 pb-1">
                        <div className="space-y-1.5">
                          <Label>Reminder Type</Label>
                          <Select value={newReminderType} onValueChange={setNewReminderType}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="emi">EMI Payment</SelectItem>
                              <SelectItem value="repayment">Loan Repayment</SelectItem>
                              <SelectItem value="credit_card_due">Credit Card Due Date</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label>Due Day of Month</Label>
                            <Input type="number" min="1" max="31" placeholder="5" value={newDueDay} onChange={e => setNewDueDay(e.target.value)} />
                          </div>
                          <div className="space-y-1.5">
                            <Label>{newReminderType === "emi" ? "EMI Amount (₹)" : "Due Amount (₹)"}</Label>
                            <Input type="number" placeholder="25000" value={newEmiAmount} onChange={e => setNewEmiAmount(e.target.value)} />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label>End Date (optional)</Label>
                          <Input type="date" value={newReminderEndDate} onChange={e => setNewReminderEndDate(e.target.value)} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <Button className="w-full mt-2" onClick={handleAddBorrowing}>Add Borrowing</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </PageHeader>

      {/* ─── Cash In Hand Hero ─── */}
      {(() => {
        const totalClientInflow = spendTotals.clientPay + spendTotals.retentionReleased;
        const actualCashInHand = calculateCashInHand({
          netBorrowed: totals.netReceived,
          clientPayments: spendTotals.clientPay,
          retentionReleased: spendTotals.retentionReleased,
          expenses: spendTotals.expenses,
          rentals: spendTotals.rentals,
          contractPayments: spendTotals.contractPay,
          repayments: spendTotals.repaid,
        });
        return (
          <Card className="border-primary/20 bg-gradient-to-r from-primary/5 to-primary/10">
            <CardContent className="p-5">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-primary/15 shrink-0">
                    <Wallet className="w-7 h-7 text-primary" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Actual Cash In Hand</p>
                    <p className={cn("text-3xl font-bold tracking-tight mt-0.5", actualCashInHand < 0 ? "text-destructive" : "")}>{fmt(actualCashInHand)}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Net Borrowed {fmt(totals.netReceived)} + Client Inflow {fmt(totalClientInflow)} − Expenses {fmt(spendTotals.expenses)} − Rental {fmt(spendTotals.rentals)} − Contract {fmt(spendTotals.contractPay)} − Repaid {fmt(spendTotals.repaid)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs py-1.5 px-3 font-medium">
                    <Send className="w-3 h-3 mr-1.5" /> Allocated: {fmt(totals.allocated)}
                  </Badge>
                  <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20 text-xs py-1.5 px-3 font-medium">
                    <AlertTriangle className="w-3 h-3 mr-1.5" /> Outstanding: {fmt(totals.outstanding)}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* ─── Summary Stats ─── */}
      <div className="overflow-x-auto pb-2">
        <div className="flex gap-3 min-w-max">
          <MiniStat label="Total Borrowed" value={fmt(totals.borrowed)} />
          <MiniStat label="Charges" value={fmt(totals.charges)} color="text-warning" />
          <MiniStat label="Net Received" value={fmt(totals.netReceived)} color="text-primary" />
          <MiniStat label="Allocated" value={fmt(totals.allocated)} color="text-primary" />
          <MiniStat label="Interest (Est.)" value={fmt(totals.interest)} color="text-warning" />
          <MiniStat label="Interest (Rec.)" value={fmt(totals.interestRecorded)} color="text-warning" />
          <MiniStat label="Repaid" value={fmt(totals.repaid)} color="text-success" />
          <MiniStat label="Outstanding" value={fmt(totals.outstanding)} color="text-destructive" />
        </div>
      </div>

      {/* ─── Fund Allocation Summary ─── */}
      {totals.allocated > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-primary" /> Where Money Was Invested
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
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
                  <div key={pid} className="flex justify-between items-center py-2.5 px-4 rounded-lg bg-muted/50 border">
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
              <div className="flex justify-between font-bold px-4 text-sm">
                <span>Total Allocated</span>
                <span className="text-primary">{fmt(totals.allocated)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ─── Borrowings List ─── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">All Borrowings</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {loading ? (
            <p className="text-center text-muted-foreground py-8">Loading...</p>
          ) : borrowings.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No borrowings yet.</p>
          ) : (
            <div className="space-y-3">
              {borrowings.map((b) => (
                <div
                  key={b.id}
                  onClick={() => openDetail(b)}
                  className={cn(
                    "flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl border bg-card hover:bg-muted/40 transition-colors cursor-pointer",
                    b.isFullyPaid && "opacity-70 border-success/30 bg-success/5"
                  )}
                >
                  {/* Left: Type + Lender + Project */}
                  <div className="flex items-center gap-3 sm:min-w-[200px]">
                    <div className={cn(
                      "w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold",
                      b.isFullyPaid ? "bg-success/10 text-success" :
                      b.type === "credit-card" ? "bg-accent/10 text-accent" : b.type === "personal" ? "bg-warning/10 text-warning" : "bg-primary/10 text-primary"
                    )}>
                      {b.isFullyPaid ? <CheckCircle2 className="w-4 h-4" /> :
                       b.type === "credit-card" ? <CreditCardIcon className="w-4 h-4" /> : b.type === "personal" ? <HandCoins className="w-4 h-4" /> : <Landmark className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm truncate">{b.lender}</p>
                        {b.isFullyPaid && (
                          <Badge className="text-[10px] bg-success/20 text-success border-success/30">Fully Paid</Badge>
                        )}
                        {b.borrowed_by && (
                          <Badge variant="outline" className="text-[10px] shrink-0 border-primary/30 text-primary">
                            {b.borrowed_by}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {b.type === "credit-card" ? "Credit Card" : b.type === "personal" ? "Personal" : "Bank Loan"} • {b.projectName || "General"}
                        {b.added_by ? ` • Added by ${b.added_by}` : ""}
                      </p>
                    </div>
                  </div>

                  {/* Middle: Key numbers */}
                  <div className="flex flex-wrap gap-x-5 gap-y-1 flex-1 text-xs">
                    <div>
                      <span className="text-muted-foreground">Borrowed: </span>
                      <span className="font-semibold">{fmt(b.borrowed_amount)}</span>
                    </div>
                    {b.totalCharges > 0 && (
                      <div>
                        <span className="text-muted-foreground">Charges: </span>
                        <span className="font-semibold text-warning">{fmt(b.totalCharges)}</span>
                      </div>
                    )}
                    <div>
                      <span className="text-muted-foreground">Net: </span>
                      <span className="font-semibold text-primary">{fmt(b.netReceived)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Allocated: </span>
                      <span className="font-semibold">{fmt(b.totalAllocated)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Rate: </span>
                      <span className="font-semibold">{b.monthly_rate}%/m</span>
                    </div>
                    {!b.isFullyPaid && b.interestAccrued > 0 && (
                      <div>
                        <span className="text-muted-foreground">Interest: </span>
                        <span className="font-semibold text-warning">{fmt(b.interestAccrued)}</span>
                      </div>
                    )}
                  </div>

                  {/* Right: Outstanding */}
                  <div className="text-right sm:min-w-[140px] shrink-0">
                    {b.isFullyPaid ? (
                      <>
                        <p className="text-[10px] text-muted-foreground uppercase">Status</p>
                        <p className="font-bold text-sm text-success">Fully Paid ✓</p>
                        <p className="text-[10px] text-muted-foreground">Repaid: {fmt(b.totalRepaid)}</p>
                      </>
                    ) : (
                      <>
                        <p className="text-[10px] text-muted-foreground uppercase">Outstanding</p>
                        <p className="font-bold text-sm text-destructive">{fmt(b.outstandingBalance)}</p>
                        {b.totalRepaid > 0 && (
                          <p className="text-[10px] text-success">Repaid: {fmt(b.totalRepaid)}</p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── Detail Dialog ─── */}
      <Dialog open={!!selectedBorrowing} onOpenChange={(o) => { if (!o) { setSelectedBorrowing(null); setShowRepayForm(false); setShowAllocForm(false); setShowInterestForm(false); } }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {selectedBorrowing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 flex-wrap">
                  {selectedBorrowing.type === "credit-card" ? <CreditCardIcon className="w-5 h-5" /> : selectedBorrowing.type === "personal" ? <HandCoins className="w-5 h-5" /> : <Landmark className="w-5 h-5" />}
                  {selectedBorrowing.lender}
                  <Badge variant="secondary" className="text-[10px]">
                    {selectedBorrowing.type === "credit-card" ? "Credit Card" : selectedBorrowing.type === "personal" ? "Personal Borrowing" : "Bank Loan"}
                  </Badge>
                  {selectedBorrowing.isFullyPaid && (
                    <Badge className="text-[10px] bg-success/20 text-success border-success/30">Fully Paid</Badge>
                  )}
                  {selectedBorrowing.projectName && (
                    <Badge variant="outline" className="text-xs">{selectedBorrowing.projectName}</Badge>
                  )}
                </DialogTitle>
                {selectedBorrowing.borrowed_by && (
                  <p className="text-xs text-muted-foreground mt-1">Borrowed by: <span className="font-medium text-foreground">{selectedBorrowing.borrowed_by}</span></p>
                )}
              </DialogHeader>

              <div className="space-y-4 py-2">
                {/* Fully Paid Banner */}
                {selectedBorrowing.isFullyPaid && (
                  <div className="p-3 rounded-xl bg-success/10 border border-success/30 flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-success">This borrowing is fully paid</p>
                      <p className="text-xs text-muted-foreground">No more interest will be calculated</p>
                    </div>
                    {canAdmin && selectedBorrowing.status === "Closed" && (
                      <Button variant="outline" size="sm" className="ml-auto text-xs" onClick={handleReopenBorrowing}>
                        Reopen
                      </Button>
                    )}
                  </div>
                )}

                {/* Top metrics */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-muted/50 border">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Borrowed</p>
                    <p className="font-bold text-lg mt-0.5">{fmt(selectedBorrowing.borrowed_amount)}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-primary/5 border border-primary/20">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Net Received</p>
                    <p className="font-bold text-lg text-primary mt-0.5">{fmt(selectedBorrowing.netReceived)}</p>
                  </div>
                </div>

                {/* Charges breakdown */}
                {selectedBorrowing.totalCharges > 0 && (
                  <div className="rounded-xl border p-3 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Charges Breakdown</h4>
                    <div className="text-sm space-y-1.5">
                      {(selectedBorrowing.processing_fee || 0) > 0 && (
                        <div className="flex justify-between"><span className="text-muted-foreground">Processing Fee</span><span>{fmt(selectedBorrowing.processing_fee || 0)}</span></div>
                      )}
                      {(selectedBorrowing.bank_charges || 0) > 0 && (
                        <div className="flex justify-between"><span className="text-muted-foreground">Bank Charges</span><span>{fmt(selectedBorrowing.bank_charges || 0)}</span></div>
                      )}
                      {(selectedBorrowing.penalty_charges || 0) > 0 && (
                        <div className="flex justify-between"><span className="text-muted-foreground">Penalty</span><span>{fmt(selectedBorrowing.penalty_charges || 0)}</span></div>
                      )}
                      <Separator />
                      <div className="flex justify-between font-semibold"><span>Total Charges</span><span className="text-warning">{fmt(selectedBorrowing.totalCharges)}</span></div>
                    </div>

                    {selectedBorrowing.allocations.length > 0 && (
                      <div className="mt-2 p-2.5 rounded-lg bg-warning/5 border border-warning/10 text-xs space-y-1">
                        <p className="font-semibold text-warning text-[10px] uppercase tracking-wider">Charge Distribution by Project</p>
                        {(() => {
                          const chargesByProject: Record<string, { name: string; share: number }> = {};
                          selectedBorrowing.allocations.forEach(a => {
                            const prop = selectedBorrowing.borrowed_amount > 0 ? a.amount / selectedBorrowing.borrowed_amount : 0;
                            const share = Math.round(selectedBorrowing.totalCharges * prop);
                            if (!chargesByProject[a.project_id]) chargesByProject[a.project_id] = { name: a.projectName || "—", share: 0 };
                            chargesByProject[a.project_id].share += share;
                          });
                          return Object.values(chargesByProject).map((d, i) => (
                            <div key={i} className="flex justify-between">
                              <span>{d.name}</span>
                              <span className="font-medium text-warning">{fmt(d.share)}</span>
                            </div>
                          ));
                        })()}
                        {selectedBorrowing.unallocated > 0 && (
                          <div className="flex justify-between text-muted-foreground">
                            <span>Unallocated ({(selectedBorrowing.unallocated / selectedBorrowing.borrowed_amount * 100).toFixed(0)}%)</span>
                            <span>{fmt(Math.round(selectedBorrowing.totalCharges * (selectedBorrowing.unallocated / selectedBorrowing.borrowed_amount)))}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Quick metrics */}
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-warning/5 border border-warning/10">
                    <p className="text-[9px] text-muted-foreground uppercase">Interest</p>
                    <p className="font-bold text-warning text-xs mt-0.5">
                      {selectedBorrowing.isFullyPaid ? "—" : fmt(selectedBorrowing.interestAccrued)}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-success/5 border border-success/10">
                    <p className="text-[9px] text-muted-foreground uppercase">Repaid</p>
                    <p className="font-bold text-success text-xs mt-0.5">{fmt(selectedBorrowing.totalRepaid)}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/10">
                    <p className="text-[9px] text-muted-foreground uppercase">Allocated</p>
                    <p className="font-bold text-primary text-xs mt-0.5">{fmt(selectedBorrowing.totalAllocated)}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-destructive/5 border border-destructive/10">
                    <p className="text-[9px] text-muted-foreground uppercase">Balance</p>
                    <p className={cn("font-bold text-xs mt-0.5", selectedBorrowing.isFullyPaid ? "text-success" : "text-destructive")}>
                      {selectedBorrowing.isFullyPaid ? "₹0" : fmt(selectedBorrowing.outstandingBalance)}
                    </p>
                  </div>
                </div>

                {/* Remaining Principal with Progress Bar */}
                {!selectedBorrowing.isFullyPaid && (
                  <div className="p-4 rounded-xl bg-muted/50 border space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Calculator className="w-3.5 h-3.5" /> Repayment Progress
                      </h4>
                      <span className="text-xs font-bold text-primary">
                        {selectedBorrowing.borrowed_amount > 0 
                          ? `${Math.min(100, Math.round((selectedBorrowing.totalRepaid / selectedBorrowing.borrowed_amount) * 100))}%`
                          : "0%"}
                      </span>
                    </div>
                    {/* Progress bar */}
                    <div className="w-full h-3 rounded-full bg-muted overflow-hidden">
                      <div 
                        className="h-full rounded-full bg-gradient-to-r from-success to-success/80 transition-all duration-500"
                        style={{ width: `${Math.min(100, selectedBorrowing.borrowed_amount > 0 ? (selectedBorrowing.totalRepaid / selectedBorrowing.borrowed_amount) * 100 : 0)}%` }}
                      />
                    </div>
                    <div className="text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Original Amount</span>
                        <span className="font-medium">{fmt(selectedBorrowing.borrowed_amount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Total Repaid</span>
                        <span className="font-medium text-success">{fmt(selectedBorrowing.totalRepaid)}</span>
                      </div>
                      <Separator />
                      <div className="flex justify-between font-semibold">
                        <span>Remaining Principal</span>
                        <span className="text-destructive">{fmt(Math.max(0, selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid))}</span>
                      </div>
                      {selectedBorrowing.interestAccrued > 0 && (
                        <>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">+ Estimated Interest</span>
                            <span className="font-medium text-warning">{fmt(selectedBorrowing.interestAccrued)}</span>
                          </div>
                          <div className="flex justify-between font-bold text-sm pt-1 border-t">
                            <span>Total Outstanding</span>
                            <span className="text-destructive">{fmt(selectedBorrowing.outstandingBalance)}</span>
                          </div>
                        </>
                      )}
                      {selectedBorrowing.totalInterestRecorded > 0 && (
                        <div className="flex justify-between pt-1">
                          <span className="text-muted-foreground">Interest Recorded So Far</span>
                          <span className="font-medium text-warning">{fmt(selectedBorrowing.totalInterestRecorded)}</span>
                        </div>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Interest calculated at {selectedBorrowing.monthly_rate}%/month on remaining principal
                    </p>
                  </div>
                )}

                {/* Fund Allocations section */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Send className="w-3 h-3" /> Fund Allocations ({selectedBorrowing.allocations.length})
                    </h4>
                    <Badge variant="outline" className="text-[10px]">Free: {fmt(selectedBorrowing.unallocated)}</Badge>
                  </div>
                  {selectedBorrowing.allocations.length === 0 ? (
                    <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-3 text-center">No allocations yet</p>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {selectedBorrowing.allocations.map(a => {
                        const prop = selectedBorrowing.borrowed_amount > 0 ? a.amount / selectedBorrowing.borrowed_amount : 0;
                        const propCharges = Math.round(selectedBorrowing.totalCharges * prop);
                        return (
                          <div key={a.id} className="px-3 py-2 rounded-lg bg-muted/50 border text-sm">
                            <div className="flex justify-between items-center">
                              <div className="min-w-0">
                                <span className="font-medium">{a.projectName}</span>
                                <span className="text-xs text-muted-foreground ml-2">{a.date}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-primary shrink-0">{fmt(a.amount)}</span>
                                {canAdmin && (
                                  <button onClick={() => setDeleteTarget({ type: "allocation", id: a.id, label: `${fmt(a.amount)} allocation to ${a.projectName}` })} className="text-destructive/50 hover:text-destructive transition-colors">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            {propCharges > 0 && (
                              <p className="text-[10px] text-warning mt-0.5">Bears {fmt(propCharges)} charges</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Interest entries */}
                {selectedBorrowing.interestEntries.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Interest Recorded ({selectedBorrowing.interestEntries.length})
                    </h4>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      {selectedBorrowing.interestEntries.map(i => (
                        <div key={i.id} className="flex justify-between items-center px-3 py-2 rounded-lg bg-warning/5 border border-warning/10 text-sm">
                          <div>
                            <span className="text-muted-foreground">{i.period_start} → {i.period_end}</span>
                            <p className="text-[10px] text-muted-foreground">On principal: {fmt(i.principal_used)}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-warning">{fmt(i.amount)}</span>
                            {canAdmin && (
                              <button onClick={() => setDeleteTarget({ type: "interest", id: i.id, label: `${fmt(i.amount)} interest (${i.period_start} → ${i.period_end})` })} className="text-destructive/50 hover:text-destructive transition-colors">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Repayments */}
                {selectedBorrowing.repayments.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Repayments ({selectedBorrowing.repayments.length})
                    </h4>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      {selectedBorrowing.repayments.map(r => (
                        <div key={r.id} className="flex justify-between items-center px-3 py-2 rounded-lg bg-muted/50 border text-sm">
                          <div>
                            <span className="text-muted-foreground">{r.date}</span>
                            {r.note && <span className="text-xs text-muted-foreground ml-2">— {r.note}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-success">{fmt(r.amount)}</span>
                            {canAdmin && (
                              <button onClick={() => setDeleteTarget({ type: "repayment", id: r.id, label: `${fmt(r.amount)} repayment on ${r.date}` })} className="text-destructive/50 hover:text-destructive transition-colors">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Reminders Section */}
                <ReminderSection borrowingId={selectedBorrowing.id} canAdmin={canAdmin} />

                {/* Action forms */}
                {selectedBorrowing.isFullyPaid ? (
                  <div className="space-y-2">
                    {canAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                        onClick={() => setDeleteTarget({ type: "borrowing", id: selectedBorrowing.id, label: `${selectedBorrowing.lender} (${fmt(selectedBorrowing.borrowed_amount)})` })}
                      >
                        <Trash2 className="w-3 h-3 mr-1" /> Delete Borrowing
                      </Button>
                    )}
                  </div>
                ) : showAllocForm ? (
                  <div className="space-y-3 p-4 rounded-xl border border-primary/20 bg-primary/5">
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
                  <div className="space-y-3 p-4 rounded-xl border border-warning/20 bg-warning/5">
                    <h4 className="text-sm font-semibold flex items-center gap-2">
                      <TrendingDown className="w-4 h-4 text-warning" /> Record Interest Charge
                    </h4>
                    <div className="p-2.5 rounded-lg bg-warning/10 border border-warning/20 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Remaining Principal</span>
                        <span className="font-bold">{fmt(Math.max(0, selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid))}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Monthly Rate</span>
                        <span className="font-bold">{selectedBorrowing.monthly_rate}%</span>
                      </div>
                      {selectedBorrowing.totalInterestRecorded > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Already Recorded</span>
                          <span className="font-bold text-warning">{fmt(selectedBorrowing.totalInterestRecorded)}</span>
                        </div>
                      )}
                    </div>
                    <Select value={intProjectId} onValueChange={(v) => {
                      setIntProjectId(v);
                      if (selectedBorrowing && intPeriodStart && intPeriodEnd) {
                        const remainingPrincipal = Math.max(0, selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid);
                        const days = daysBetween(intPeriodStart, intPeriodEnd);
                        if (v === "none" || !v) {
                          // General: use full remaining principal
                          setIntAmount(String(calcInterest(remainingPrincipal, selectedBorrowing.monthly_rate || 0, days)));
                        } else {
                          const allocForProject = selectedBorrowing.allocations
                            .filter(a => a.project_id === v)
                            .reduce((s, a) => s + a.amount, 0);
                          const proportion = selectedBorrowing.borrowed_amount > 0 ? allocForProject / selectedBorrowing.borrowed_amount : 0;
                          setIntAmount(String(calcInterest(remainingPrincipal * proportion, selectedBorrowing.monthly_rate || 0, days)));
                        }
                      }
                    }}>
                      <SelectTrigger><SelectValue placeholder="Charge to project (optional)" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">General (full principal)</SelectItem>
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
                        if (selectedBorrowing && e.target.value && intPeriodEnd) {
                          const remainingPrincipal = Math.max(0, selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid);
                          const days = daysBetween(e.target.value, intPeriodEnd);
                          if (!intProjectId || intProjectId === "none") {
                            setIntAmount(String(calcInterest(remainingPrincipal, selectedBorrowing.monthly_rate || 0, days)));
                          } else {
                            const allocForProject = selectedBorrowing.allocations.filter(a => a.project_id === intProjectId).reduce((s, a) => s + a.amount, 0);
                            const proportion = selectedBorrowing.borrowed_amount > 0 ? allocForProject / selectedBorrowing.borrowed_amount : 0;
                            setIntAmount(String(calcInterest(remainingPrincipal * proportion, selectedBorrowing.monthly_rate || 0, days)));
                          }
                        }
                      }} /></div>
                      <div className="space-y-1.5"><Label className="text-xs">Period End</Label><Input type="date" value={intPeriodEnd} onChange={e => {
                        setIntPeriodEnd(e.target.value);
                        if (selectedBorrowing && intPeriodStart && e.target.value) {
                          const remainingPrincipal = Math.max(0, selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid);
                          const days = daysBetween(intPeriodStart, e.target.value);
                          if (!intProjectId || intProjectId === "none") {
                            setIntAmount(String(calcInterest(remainingPrincipal, selectedBorrowing.monthly_rate || 0, days)));
                          } else {
                            const allocForProject = selectedBorrowing.allocations.filter(a => a.project_id === intProjectId).reduce((s, a) => s + a.amount, 0);
                            const proportion = selectedBorrowing.borrowed_amount > 0 ? allocForProject / selectedBorrowing.borrowed_amount : 0;
                            setIntAmount(String(calcInterest(remainingPrincipal * proportion, selectedBorrowing.monthly_rate || 0, days)));
                          }
                        }
                      }} /></div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Interest Amount (₹) — auto-calculated</Label>
                      <Input type="number" value={intAmount} onChange={e => setIntAmount(e.target.value)} />
                      <p className="text-[10px] text-muted-foreground">
                        {(!intProjectId || intProjectId === "none") 
                          ? `Full remaining principal × ${selectedBorrowing.monthly_rate}%/month`
                          : `Project proportion × ${selectedBorrowing.monthly_rate}%/month`}
                        {intPeriodStart && intPeriodEnd && ` × ${daysBetween(intPeriodStart, intPeriodEnd)} days`}
                        {" "}(editable)
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button className="flex-1" variant="outline" onClick={handleRecordInterest}>
                        <Calculator className="w-4 h-4 mr-1" /> Record Interest
                      </Button>
                      <Button variant="outline" onClick={() => setShowInterestForm(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : showRepayForm ? (
                  <div className="space-y-3 p-4 rounded-xl border border-success/20 bg-success/5">
                    <h4 className="text-sm font-semibold flex items-center gap-2">
                      <HandCoins className="w-4 h-4 text-success" /> Record Repayment
                    </h4>
                    {/* Remaining summary */}
                    <div className="p-2.5 rounded-lg bg-success/10 border border-success/20 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Remaining Principal</span>
                        <span className="font-bold">{fmt(Math.max(0, selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid))}</span>
                      </div>
                      {selectedBorrowing.interestAccrued > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">+ Est. Interest</span>
                          <span className="font-bold text-warning">{fmt(selectedBorrowing.interestAccrued)}</span>
                        </div>
                      )}
                      <Separator />
                      <div className="flex justify-between font-bold">
                        <span>Total Outstanding</span>
                        <span>{fmt(selectedBorrowing.outstandingBalance)}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label className="text-xs">Amount (₹)</Label><Input type="number" value={repayAmount} onChange={e => setRepayAmount(e.target.value)} /></div>
                      <div className="space-y-1.5"><Label className="text-xs">Date</Label><Input type="date" value={repayDate} onChange={e => setRepayDate(e.target.value)} /></div>
                    </div>
                    {/* Overpayment warning */}
                    {Number(repayAmount) > 0 && Number(repayAmount) > (selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid) && (
                      <div className="p-2 rounded-lg bg-warning/10 border border-warning/20 text-xs text-warning flex items-center gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Amount exceeds remaining principal of {fmt(selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid)}
                      </div>
                    )}
                    <div className="space-y-1.5"><Label className="text-xs">Note</Label><Input placeholder="e.g. EMI payment, partial repayment" value={repayNote} onChange={e => setRepayNote(e.target.value)} /></div>
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={handleAddRepayment}><HandCoins className="w-4 h-4 mr-1" /> Repay</Button>
                      <Button variant="outline" onClick={() => setShowRepayForm(false)}>Cancel</Button>
                    </div>
                    {/* Quick fill buttons */}
                    {selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid > 0 && (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 text-xs border-success/30 text-success hover:bg-success/10"
                          onClick={() => {
                            const remaining = selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid;
                            setRepayAmount(String(remaining));
                            setRepayNote("Full principal repayment");
                          }}
                        >
                          <Banknote className="w-3 h-3 mr-1" /> Principal Only ({fmt(selectedBorrowing.borrowed_amount - selectedBorrowing.totalRepaid)})
                        </Button>
                        {selectedBorrowing.interestAccrued > 0 && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs border-warning/30 text-warning hover:bg-warning/10"
                            onClick={() => {
                              setRepayAmount(String(selectedBorrowing.outstandingBalance));
                              setRepayNote("Full repayment (principal + interest)");
                            }}
                          >
                            <CheckCircle2 className="w-3 h-3 mr-1" /> + Interest ({fmt(selectedBorrowing.outstandingBalance)})
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <Button variant="outline" size="sm" className="text-xs" onClick={() => { setShowAllocForm(true); setShowRepayForm(false); setShowInterestForm(false); }}>
                        <Send className="w-3 h-3 mr-1" /> Allocate
                      </Button>
                      <Button variant="outline" size="sm" className="text-xs" onClick={() => { setShowInterestForm(true); setShowAllocForm(false); setShowRepayForm(false); }}>
                        <TrendingDown className="w-3 h-3 mr-1" /> Interest
                      </Button>
                      <Button variant="outline" size="sm" className="text-xs" onClick={() => { setShowRepayForm(true); setShowAllocForm(false); setShowInterestForm(false); }}>
                        <HandCoins className="w-3 h-3 mr-1" /> Repay
                      </Button>
                    </div>
                    {/* Mark as Fully Paid button */}
                    {canAdmin && !selectedBorrowing.isFullyPaid && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full text-xs text-success border-success/30 hover:bg-success/10"
                        onClick={handleMarkFullyPaid}
                      >
                        <CheckCircle2 className="w-3 h-3 mr-1" /> Mark as Fully Paid
                      </Button>
                    )}
                    {canAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                        onClick={() => setDeleteTarget({ type: "borrowing", id: selectedBorrowing.id, label: `${selectedBorrowing.lender} (${fmt(selectedBorrowing.borrowed_amount)})` })}
                      >
                        <Trash2 className="w-3 h-3 mr-1" /> Delete Borrowing
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Delete</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {deleteTarget?.label}? This action cannot be undone and related ledger entries will also be removed.
            </AlertDialogDescription>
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
