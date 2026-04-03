import { useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Separator } from "@/components/ui/separator";
import {
  FolderKanban, Receipt, Landmark, CreditCard,
  TrendingUp, TrendingDown, AlertCircle, Wallet,
  ArrowDownRight, ArrowUpRight, IndianRupee, PiggyBank,
  Calculator, Banknote, Send, ArrowRight, Bell,
  CalendarClock, AlertTriangle, Truck
} from "lucide-react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { User } from "lucide-react";
import { calculateCashInHand } from "@/lib/finance";

const projectStatusColors: Record<string, string> = {
  "In Progress": "hsl(200, 80%, 45%)",
  "Completed": "hsl(142, 72%, 35%)",
  "On Hold": "hsl(45, 93%, 47%)",
  "Not Started": "hsl(215, 10%, 45%)",
};

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

function getDueStatus(dueDay: number): { label: string; daysLeft: number; variant: "destructive" | "warning" | "default" | "success" } {
  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  let nextDueDate: Date;
  if (currentDay <= dueDay) {
    nextDueDate = new Date(currentYear, currentMonth, dueDay);
  } else {
    nextDueDate = new Date(currentYear, currentMonth + 1, dueDay);
  }
  const diffMs = nextDueDate.getTime() - today.getTime();
  const daysLeft = Math.ceil(diffMs / 86400000);
  if (daysLeft <= 0) return { label: "Due Today!", daysLeft: 0, variant: "destructive" };
  if (daysLeft <= 3) return { label: `Due in ${daysLeft}d`, daysLeft, variant: "destructive" };
  if (daysLeft <= 7) return { label: `Due in ${daysLeft}d`, daysLeft, variant: "warning" };
  return { label: `Due in ${daysLeft}d`, daysLeft, variant: "default" };
}

const typeLabel: Record<string, string> = { emi: "EMI", repayment: "Repayment", credit_card_due: "CC Due" };
const typeIcon: Record<string, React.ElementType> = { emi: Banknote, repayment: CalendarClock, credit_card_due: CreditCard };

export default function DashboardPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [statusData, setStatusData] = useState<{ name: string; value: number; color: string }[]>([]);
  const [borrowingDetails, setBorrowingDetails] = useState<any[]>([]);
  const [fundAllocations, setFundAllocations] = useState<any[]>([]);
  const [reminders, setReminders] = useState<any[]>([]);
  const [personBalances, setPersonBalances] = useState<Record<string, { netBorrowed: number; clientPayments: number; given: number; received: number; personal: number; expenses: number; rentalPaid: number; repayments: number }>>({});
  const [personTransactions, setPersonTransactions] = useState<{ name: string; type: string; amount: number; date: string; detail: string; direction: "in" | "out" }[]>([]);
  const [showHistory, setShowHistory] = useState<string | null>(null);
  const [totals, setTotals] = useState({
    expenses: 0, vendorPayments: 0, borrowingCharges: 0, interestAccrued: 0,
    clientPayments: 0, retentionReleased: 0,
    totalBorrowed: 0, totalRepaid: 0,
    totalBilled: 0, retentionHeld: 0,
    fundAllocated: 0, equipmentRental: 0, contractPayments: 0,
  });
  const [projectFinance, setProjectFinance] = useState<Record<string, { name: string; invested: number; received: number; allocated: number; interest: number }>>({});

  useEffect(() => {
    const fetchAll = async () => {
      const [
        { data: proj }, { data: borr }, { data: allocs }, { data: intEntries },
        { data: rems }, { data: transfers }, { data: payments }, { data: expenses },
        { data: rentalData }, { data: rentalPayData }, { data: contractPayData },
        { data: repayData }, { data: billsData }, { data: workContracts },
        { data: partners }, { data: ledger },
      ] = await Promise.all([
        supabase.from("projects").select("*").order("created_at", { ascending: false }),
        supabase.from("borrowings").select("*").order("borrow_date", { ascending: false }),
        supabase.from("fund_allocations").select("*"),
        supabase.from("interest_entries").select("*"),
        supabase.from("borrowing_reminders").select("*").eq("is_active", true).order("due_day"),
        supabase.from("money_transfers").select("*"),
        supabase.from("payments").select("*").eq("status", "Received"),
        supabase.from("expenses").select("*"),
        supabase.from("equipment_rentals").select("*"),
        supabase.from("rental_payments").select("*"),
        supabase.from("contract_payments").select("*"),
        supabase.from("repayments").select("*"),
        supabase.from("bills").select("*"),
        supabase.from("work_contracts").select("*"),
        supabase.from("partners").select("*"),
        supabase.from("ledger_entries").select("transaction_type, debit_account, credit_account, amount, project_id"),
      ]);

      // ── Partner name lookup ──
      const partnerMap: Record<string, string> = {};
      (partners || []).forEach((p: any) => { partnerMap[p.id] = p.name; });

      // ── Contract → project mapping ──
      const contractToProject: Record<string, string | null> = {};
      (workContracts || []).forEach((wc: any) => { contractToProject[wc.id] = wc.project_id; });

      // ── Person Balances (NET borrowed, transfers, expenses) ──
      const pb: Record<string, { netBorrowed: number; clientPayments: number; given: number; received: number; personal: number; expenses: number; rentalPaid: number; repayments: number }> = {};
      const txns: { name: string; type: string; amount: number; date: string; detail: string; direction: "in" | "out" }[] = [];
      const ensurePerson = (name: string) => {
        if (!name) return;
        if (!pb[name]) pb[name] = { netBorrowed: 0, clientPayments: 0, given: 0, received: 0, personal: 0, expenses: 0, rentalPaid: 0, repayments: 0 };
      };

      // Borrowings → partner gets NET cash (borrowed - charges)
      (borr || []).forEach(b => {
        if (b.borrowed_by) {
          ensurePerson(b.borrowed_by);
          const charges = (b.processing_fee || 0) + (b.bank_charges || 0) + (b.penalty_charges || 0);
          const netAmount = b.borrowed_amount - charges;
          pb[b.borrowed_by].netBorrowed += netAmount;
          txns.push({ name: b.borrowed_by, type: "Borrowing (Net)", amount: netAmount, date: b.borrow_date, detail: `From ${b.lender} (Gross ${fmt(b.borrowed_amount)}, Charges ${fmt(charges)})`, direction: "in" });
        }
      });

      // Transfers → person-to-person, NOT project cost
      (transfers || []).forEach((t: any) => {
        const isPersonalUse = t.purpose === "Personal Use" || t.transfer_type === "personal_use";
        ensurePerson(t.from_person);
        pb[t.from_person].given += t.amount;
        txns.push({ name: t.from_person, type: "Transfer Out", amount: t.amount, date: t.date, detail: `To ${t.to_person}${t.purpose ? ` (${t.purpose})` : ""}`, direction: "out" });

        if (isPersonalUse) {
          pb[t.from_person].personal += t.amount;
          return;
        }

        ensurePerson(t.to_person);
        pb[t.to_person].received += t.amount;
        txns.push({ name: t.to_person, type: "Transfer In", amount: t.amount, date: t.date, detail: `From ${t.from_person}${t.purpose ? ` (${t.purpose})` : ""}`, direction: "in" });
      });

      // Client payments credited to partner
      (payments || []).forEach((payment: any) => {
        const personName = payment.received_by ? partnerMap[payment.received_by] : null;
        if (personName) {
          ensurePerson(personName);
          pb[personName].clientPayments += payment.amount || 0;
          txns.push({ name: personName, type: "Client Payment", amount: payment.amount, date: payment.date || payment.created_at?.split("T")[0], detail: payment.bill_number || "Client receipt", direction: "in" });
        }
      });

      // Expenses per person
      (expenses || []).forEach((e: any) => {
        const personName = e.paid_by_partner_id ? partnerMap[e.paid_by_partner_id] : e.added_by;
        if (personName) {
          ensurePerson(personName);
          pb[personName].expenses += e.amount || 0;
          txns.push({ name: personName, type: "Expense", amount: e.amount, date: e.date, detail: e.description || e.category || "Expense", direction: "out" });
        }
      });

      // Rental payments per person (using paid_by_partner_id)
      (rentalPayData || []).forEach((rp: any) => {
        if (rp.paid_by_partner_id) {
          const personName = partnerMap[rp.paid_by_partner_id];
          if (personName) {
            ensurePerson(personName);
            pb[personName].rentalPaid += rp.amount || 0;
            txns.push({ name: personName, type: "Rental Payment", amount: rp.amount, date: rp.date, detail: rp.note || "Equipment rental", direction: "out" });
          }
        }
      });

      // Rental advances per person
      (rentalData || []).forEach((r: any) => {
        if (r.paid_by_partner_id && (r.advance_paid || 0) > 0) {
          const personName = partnerMap[r.paid_by_partner_id];
          if (personName) {
            ensurePerson(personName);
            pb[personName].rentalPaid += r.advance_paid;
            txns.push({ name: personName, type: "Rental Advance", amount: r.advance_paid, date: r.start_date || r.created_at?.split("T")[0], detail: r.equipment_name, direction: "out" });
          }
        }
      });

      // Repayments are assumed to be paid by the borrowing partner
      const borrowingMap = Object.fromEntries((borr || []).map((borrowing: any) => [borrowing.id, borrowing]));
      (repayData || []).forEach((repayment: any) => {
        const borrowing = borrowingMap[repayment.borrowing_id];
        if (!borrowing?.borrowed_by) return;
        ensurePerson(borrowing.borrowed_by);
        pb[borrowing.borrowed_by].repayments += repayment.amount || 0;
        txns.push({ name: borrowing.borrowed_by, type: "Loan Repayment", amount: repayment.amount, date: repayment.date, detail: borrowing.lender || "Borrowing", direction: "out" });
      });

      txns.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setPersonTransactions(txns);
      setPersonBalances(pb);

      // ── Enrich reminders ──
      if (rems && rems.length > 0) {
        const bMap = Object.fromEntries((borr || []).map((b: any) => [b.id, b]));
        setReminders(rems.map(r => ({
          ...r,
          lender: bMap[r.borrowing_id]?.lender || "Unknown",
          borrowing_type: bMap[r.borrowing_id]?.type || "loan",
        })).sort((a, b) => getDueStatus(a.due_day).daysLeft - getDueStatus(b.due_day).daysLeft));
      } else {
        setReminders([]);
      }

      const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));
      setProjects((proj || []).map(p => ({ ...p, contractDisplay: fmt(p.contract_value || 0) })));

      const statusCount: Record<string, number> = {};
      (proj || []).forEach(p => {
        const s = p.status || "Not Started";
        statusCount[s] = (statusCount[s] || 0) + 1;
      });
      setStatusData(Object.entries(statusCount).map(([name, value]) => ({
        name, value, color: projectStatusColors[name] || "hsl(215, 10%, 45%)",
      })));

      setBorrowingDetails((borr || []).map(b => ({
        ...b,
        projectName: b.project_id ? projMap[b.project_id] : "General",
        totalCharges: (b.processing_fee || 0) + (b.bank_charges || 0) + (b.penalty_charges || 0),
      })));

      setFundAllocations((allocs || []).map(a => ({ ...a, projectName: projMap[a.project_id] || "—" })));

      // ── Calculate totals from DIRECT SOURCE TABLES (not ledger) ──
      const directRentalAdvance = (rentalData || []).reduce((s: number, r: any) => s + (r.advance_paid || 0), 0);
      const directRentalPayments = (rentalPayData || []).reduce((s: number, r: any) => s + (r.amount || 0), 0);
      const directRentalTotal = directRentalAdvance + directRentalPayments;
      const directContractPayments = (contractPayData || []).reduce((s: number, cp: any) => s + (cp.amount || 0), 0);
      const directExpenses = (expenses || []).reduce((s: number, e: any) => s + (e.amount || 0), 0);
      const directCharges = (borr || []).reduce((s: number, b: any) => s + (b.processing_fee || 0) + (b.bank_charges || 0) + (b.penalty_charges || 0), 0);
      const directInterest = (intEntries || []).reduce((s: number, ie: any) => s + (ie.amount || 0), 0);
      const directClientPayments = (payments || []).reduce((s: number, p: any) => s + (p.amount || 0), 0);
      const directBorrowed = (borr || []).reduce((s: number, b: any) => s + (b.borrowed_amount || 0), 0);
      const directRepaid = (repayData || []).reduce((s: number, r: any) => s + (r.amount || 0), 0);
      const directBilled = (billsData || []).reduce((s: number, b: any) => s + (b.amount || 0), 0);
      const directRetentionHeld = (billsData || []).reduce((s: number, b: any) => s + (b.retention_amount || 0), 0);
      const directAllocated = (allocs || []).reduce((s: number, a: any) => s + (a.amount || 0), 0);

      // Retention released from ledger (no direct table for this)
      let retentionReleased = 0;
      (ledger || []).forEach(e => {
        if (e.transaction_type === "Retention Release") retentionReleased += (e.amount || 0);
      });

      const t = {
        expenses: directExpenses,
        vendorPayments: directContractPayments,
        borrowingCharges: directCharges,
        interestAccrued: directInterest,
        clientPayments: directClientPayments,
        retentionReleased,
        totalBorrowed: directBorrowed,
        totalRepaid: directRepaid,
        totalBilled: directBilled,
        retentionHeld: directRetentionHeld,
        fundAllocated: directAllocated,
        equipmentRental: directRentalTotal,
        contractPayments: directContractPayments,
      };
      setTotals(t);

      // ── Per-project finance from direct source tables ──
      const pf: Record<string, { name: string; invested: number; received: number; allocated: number; interest: number }> = {};
      (proj || []).forEach(p => { pf[p.id] = { name: p.name, invested: 0, received: 0, allocated: 0, interest: 0 }; });

      // Expenses by project
      (expenses || []).forEach((e: any) => {
        if (e.project_id && pf[e.project_id]) pf[e.project_id].invested += (e.amount || 0);
      });

      // Rental by project
      const rentalByProject: Record<string, number> = {};
      (rentalData || []).forEach((r: any) => {
        if (r.project_id) rentalByProject[r.project_id] = (rentalByProject[r.project_id] || 0) + (r.advance_paid || 0);
      });
      const rentalIdToProject: Record<string, string> = {};
      (rentalData || []).forEach((r: any) => { if (r.project_id) rentalIdToProject[r.id] = r.project_id; });
      (rentalPayData || []).forEach((rp: any) => {
        const pid = rentalIdToProject[rp.rental_id];
        if (pid) rentalByProject[pid] = (rentalByProject[pid] || 0) + (rp.amount || 0);
      });
      Object.entries(rentalByProject).forEach(([pid, amt]) => {
        if (pf[pid]) pf[pid].invested += amt;
      });

      // Contract payments by project
      (contractPayData || []).forEach((cp: any) => {
        const pid = contractToProject[cp.contract_id];
        if (pid && pf[pid]) pf[pid].invested += (cp.amount || 0);
      });

      // Borrowing charges by project
      (borr || []).forEach((b: any) => {
        if (b.project_id && pf[b.project_id]) {
          pf[b.project_id].invested += (b.processing_fee || 0) + (b.bank_charges || 0) + (b.penalty_charges || 0);
        }
      });

      // Interest by project
      (intEntries || []).forEach((ie: any) => {
        if (ie.project_id && pf[ie.project_id]) pf[ie.project_id].interest += (ie.amount || 0);
      });

      // Client payments by project
      (payments || []).forEach((p: any) => {
        if (p.project_id && pf[p.project_id]) pf[p.project_id].received += (p.amount || 0);
      });

      // Fund allocations
      (allocs || []).forEach((a: any) => {
        if (a.project_id && pf[a.project_id]) pf[a.project_id].allocated += (a.amount || 0);
      });

      setProjectFinance(pf);
    };
    fetchAll();
  }, []);

  // ── Computed values from DIRECT source data ──
  const totalInvested = totals.expenses + totals.equipmentRental + totals.vendorPayments + totals.borrowingCharges + totals.interestAccrued;
  const totalReceived = totals.clientPayments + totals.retentionReleased;
  const profit = totalReceived - totalInvested;
  const profitPercent = totalInvested > 0 ? ((profit / totalInvested) * 100).toFixed(1) : "0";
  const netBorrowed = totals.totalBorrowed - totals.borrowingCharges;
  const outstandingDebt = totals.totalBorrowed + totals.interestAccrued - totals.totalRepaid;
  const receivableFromClients = totals.totalBilled - totals.clientPayments - totals.retentionReleased;
  const cashInHand = calculateCashInHand({
    netBorrowed,
    clientPayments: totals.clientPayments,
    retentionReleased: totals.retentionReleased,
    expenses: totals.expenses,
    rentals: totals.equipmentRental,
    contractPayments: totals.vendorPayments,
    repayments: totals.totalRepaid,
  });

  const investmentData = [
    { name: "Expenses", invested: totals.expenses, received: 0 },
    { name: "Rentals", invested: totals.equipmentRental, received: 0 },
    { name: "Contract Pay", invested: totals.vendorPayments, received: 0 },
    { name: "Charges", invested: totals.borrowingCharges, received: 0 },
    { name: "Interest", invested: totals.interestAccrued, received: 0 },
    { name: "Client Pay", invested: 0, received: totals.clientPayments },
    { name: "Retention", invested: 0, received: totals.retentionReleased },
  ].filter(d => d.invested > 0 || d.received > 0);

  const projectPLData = Object.entries(projectFinance)
    .filter(([_, d]) => d.invested > 0 || d.received > 0)
    .map(([pid, d]) => ({
      name: d.name.length > 15 ? d.name.slice(0, 15) + "…" : d.name,
      invested: d.invested + d.interest,
      received: d.received,
      profit: d.received - d.invested - d.interest,
    }));

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Complete financial overview — End-to-end money tracking" />

      {/* PROFIT / LOSS HERO */}
      <Card className={profit >= 0 ? "bg-success/5 border-success/20" : "bg-destructive/5 border-destructive/20"}>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={`p-3 rounded-xl shrink-0 ${profit >= 0 ? "bg-success/10" : "bg-destructive/10"}`}>
                <PiggyBank className={`w-8 h-8 ${profit >= 0 ? "text-success" : "text-destructive"}`} />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">{profit >= 0 ? "Net Profit" : "Net Loss"}</p>
                <p className={`text-2xl sm:text-3xl font-bold ${profit >= 0 ? "text-success" : "text-destructive"}`}>{fmt(Math.abs(profit))}</p>
                <p className="text-xs text-muted-foreground mt-1">{profitPercent}% {profit >= 0 ? "return" : "loss"} on {fmt(totalInvested)} invested</p>
              </div>
            </div>
            <div className="flex gap-6 text-sm">
              <div className="text-center"><p className="text-xs text-muted-foreground">Total Invested</p><p className="text-lg font-bold text-destructive">{fmt(totalInvested)}</p></div>
              <div className="text-center"><p className="text-xs text-muted-foreground">Total Received</p><p className="text-lg font-bold text-success">{fmt(totalReceived)}</p></div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Projects</p>
                <p className="text-xl font-bold mt-0.5">{projects.length}</p>
                <p className="text-[10px] text-muted-foreground truncate">{statusData.find(s => s.name === "In Progress")?.value || 0} active</p>
              </div>
              <div className="p-2 rounded-lg bg-primary/10 shrink-0"><FolderKanban className="w-4 h-4 text-primary" /></div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-accent/5 border-accent/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Cash In Hand</p>
                <p className="text-xl font-bold mt-0.5">{fmt(cashInHand)}</p>
                <p className="text-[10px] text-muted-foreground truncate">Net Borrow + Client − Costs − Repaid</p>
              </div>
              <div className="p-2 rounded-lg bg-accent/10 shrink-0"><Wallet className="w-4 h-4 text-accent" /></div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-warning/5 border-warning/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Receivable</p>
                <p className="text-xl font-bold mt-0.5">{fmt(receivableFromClients)}</p>
                <p className="text-[10px] text-muted-foreground truncate">Billed − Received</p>
              </div>
              <div className="p-2 rounded-lg bg-warning/10 shrink-0"><CreditCard className="w-4 h-4 text-warning" /></div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-warning/5 border-warning/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Outstanding Debt</p>
                <p className="text-xl font-bold mt-0.5">{fmt(outstandingDebt)}</p>
                <p className="text-[10px] text-muted-foreground truncate">Borrowed − Repaid</p>
              </div>
              <div className="p-2 rounded-lg bg-warning/10 shrink-0"><AlertCircle className="w-4 h-4 text-warning" /></div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Fund Allocated</p>
                <p className="text-xl font-bold mt-0.5">{fmt(totals.fundAllocated)}</p>
                <p className="text-[10px] text-muted-foreground truncate">Borrowed → Projects</p>
              </div>
              <div className="p-2 rounded-lg bg-primary/10 shrink-0"><Send className="w-4 h-4 text-primary" /></div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* UPCOMING PAYMENT REMINDERS */}
      {reminders.length > 0 && (
        <Card className="border-warning/20">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Bell className="w-4 h-4 text-warning" /> Upcoming Payment Reminders
              <Badge variant="outline" className="ml-auto text-xs">{reminders.length} active</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {reminders.slice(0, 6).map(r => {
                const status = getDueStatus(r.due_day);
                const Icon = typeIcon[r.reminder_type] || CalendarClock;
                return (
                  <div key={r.id} className={cn(
                    "flex items-start gap-3 p-3 rounded-xl border transition-colors",
                    status.variant === "destructive" ? "bg-destructive/5 border-destructive/20" :
                    status.variant === "warning" ? "bg-warning/5 border-warning/20" :
                    "bg-muted/50 border-border"
                  )}>
                    <div className={cn(
                      "p-2 rounded-lg shrink-0",
                      status.variant === "destructive" ? "bg-destructive/15 text-destructive" :
                      status.variant === "warning" ? "bg-warning/15 text-warning" :
                      "bg-primary/10 text-primary"
                    )}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium truncate">{r.lender}</span>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
                          {typeLabel[r.reminder_type] || r.reminder_type}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Due on {r.due_day}{r.due_day === 1 ? "st" : r.due_day === 2 ? "nd" : r.due_day === 3 ? "rd" : "th"} every month
                      </p>
                      <div className="flex items-center justify-between mt-1.5">
                        {r.emi_amount > 0 && <span className="text-sm font-semibold">{fmt(r.emi_amount)}</span>}
                        <Badge
                          variant={status.variant === "destructive" ? "destructive" : "outline"}
                          className={cn(
                            "text-[10px] ml-auto",
                            status.variant === "warning" && "bg-warning/15 text-warning border-warning/30"
                          )}
                        >
                          {status.variant === "destructive" && <AlertTriangle className="w-3 h-3 mr-1" />}
                          {status.label}
                        </Badge>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* PERSON BALANCES */}
      {Object.keys(personBalances).length > 0 && (
        <Card className="border-primary/20">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <User className="w-4 h-4 text-primary" /> Partner Balances — Who Has How Much
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(personBalances).map(([name, bal]) => {
                const holding = bal.netBorrowed + bal.clientPayments + bal.received - bal.given - bal.expenses - bal.rentalPaid - bal.repayments;
                return (
                  <div key={name} className="p-4 rounded-xl border bg-card space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
                        {name.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-semibold text-sm">{name}</span>
                      <Button variant="ghost" size="sm" className="ml-auto text-[10px] h-6 px-2"
                        onClick={() => setShowHistory(showHistory === name ? null : name)}>
                        {showHistory === name ? "Hide" : "History"}
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {bal.netBorrowed > 0 && (
                        <div className="p-2 rounded-lg bg-muted/50">
                          <p className="text-muted-foreground text-[10px]">Net Borrowed</p>
                          <p className="font-bold">{fmt(bal.netBorrowed)}</p>
                        </div>
                      )}
                      {bal.clientPayments > 0 && (
                        <div className="p-2 rounded-lg bg-success/5">
                          <p className="text-muted-foreground text-[10px]">Client Payments</p>
                          <p className="font-bold text-success">{fmt(bal.clientPayments)}</p>
                        </div>
                      )}
                      {bal.received > 0 && (
                        <div className="p-2 rounded-lg bg-success/5">
                          <p className="text-muted-foreground text-[10px]">Received (Transfers)</p>
                          <p className="font-bold text-success">{fmt(bal.received)}</p>
                        </div>
                      )}
                      {bal.given > 0 && (
                        <div className="p-2 rounded-lg bg-destructive/5">
                          <p className="text-muted-foreground text-[10px]">Given Out</p>
                          <p className="font-bold text-destructive">{fmt(bal.given)}</p>
                        </div>
                      )}
                      {bal.expenses > 0 && (
                        <div className="p-2 rounded-lg bg-destructive/5">
                          <p className="text-muted-foreground text-[10px]">Expenses Spent</p>
                          <p className="font-bold text-destructive">{fmt(bal.expenses)}</p>
                        </div>
                      )}
                      {bal.rentalPaid > 0 && (
                        <div className="p-2 rounded-lg bg-destructive/5">
                          <p className="text-muted-foreground text-[10px]">Rental Paid</p>
                          <p className="font-bold text-destructive">{fmt(bal.rentalPaid)}</p>
                        </div>
                      )}
                      {bal.repayments > 0 && (
                        <div className="p-2 rounded-lg bg-destructive/5">
                          <p className="text-muted-foreground text-[10px]">Repaid</p>
                          <p className="font-bold text-destructive">{fmt(bal.repayments)}</p>
                        </div>
                      )}
                      {bal.personal > 0 && (
                        <div className="p-2 rounded-lg bg-warning/5">
                          <p className="text-muted-foreground text-[10px]">Personal Use</p>
                          <p className="font-bold text-warning">{fmt(bal.personal)}</p>
                        </div>
                      )}
                    </div>
                    <div className="pt-1 border-t">
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-muted-foreground">Net Holding</span>
                        <span className={cn("font-bold text-sm", holding >= 0 ? "text-primary" : "text-destructive")}>{fmt(holding)}</span>
                      </div>
                      <p className="text-[9px] text-muted-foreground mt-0.5">= Net Borrowed + Client + Transfers In − Transfers Out − Expenses − Rental − Repaid</p>
                    </div>

                    {/* Transaction History */}
                    {showHistory === name && (
                      <div className="pt-2 border-t space-y-1 max-h-60 overflow-y-auto">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase">Transaction History</p>
                        {personTransactions.filter(t => t.name === name).map((t, i) => (
                          <div key={i} className="flex items-center gap-2 py-1.5 px-2 rounded-lg bg-muted/30 text-xs">
                            <div className={cn("w-1.5 h-1.5 rounded-full shrink-0", t.direction === "in" ? "bg-success" : "bg-destructive")} />
                            <div className="flex-1 min-w-0">
                              <span className="font-medium">{t.type}</span>
                              <span className="text-muted-foreground ml-1 truncate">— {t.detail}</span>
                            </div>
                            <span className="text-[10px] text-muted-foreground shrink-0">{t.date}</span>
                            <span className={cn("font-bold shrink-0", t.direction === "in" ? "text-success" : "text-destructive")}>
                              {t.direction === "in" ? "+" : "−"}{fmt(t.amount)}
                            </span>
                          </div>
                        ))}
                        {personTransactions.filter(t => t.name === name).length === 0 && (
                          <p className="text-xs text-muted-foreground text-center py-2">No transactions yet</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* MONEY FLOW DIAGRAM */}
      {Object.keys(personBalances).length > 0 && (
        <Card className="border-accent/20">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ArrowRight className="w-4 h-4 text-accent-foreground" /> Money Flow — Borrowed → Transfers → Expenses → Balance
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-col items-center gap-3">
              {/* Step 1: Net Borrowed */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-primary/5 border border-primary/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 1 — Net Cash from Borrowings</p>
                <p className="text-lg font-bold text-primary mt-1">{fmt(netBorrowed)}</p>
                <p className="text-[10px] text-muted-foreground">Gross {fmt(totals.totalBorrowed)} − Charges {fmt(totals.borrowingCharges)}</p>
                <div className="flex justify-center gap-4 mt-2">
                  {Object.entries(personBalances).filter(([_, b]) => b.netBorrowed > 0).map(([name, b]) => (
                    <Badge key={name} variant="outline" className="bg-primary/10 text-primary border-primary/20">
                      {name}: {fmt(b.netBorrowed)}
                    </Badge>
                  ))}
                </div>
              </div>
              <ArrowDownRight className="w-5 h-5 text-muted-foreground rotate-45" />

              {/* Step 2: Person Cash Holdings */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-accent/5 border border-accent/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 2 — Partner Cash (Net Borrowed)</p>
                <div className="flex justify-center gap-4 mt-2">
                  {Object.entries(personBalances).map(([name, b]) => (
                    <div key={name} className="text-center">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold mx-auto">
                        {name.charAt(0)}
                      </div>
                      <p className="text-xs font-semibold mt-1">{name}</p>
                      <p className="text-xs text-muted-foreground">{fmt(b.netBorrowed)}</p>
                    </div>
                  ))}
                </div>
              </div>
              <ArrowDownRight className="w-5 h-5 text-muted-foreground rotate-45" />

              {/* Step 3: Transfers between persons */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-warning/5 border border-warning/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 3 — Transfers Between Partners (NOT cost)</p>
                <div className="flex justify-center gap-4 mt-2 flex-wrap">
                  {Object.entries(personBalances).filter(([_, b]) => b.given > 0 || b.received > 0).map(([name, b]) => (
                    <div key={name} className="text-center">
                      <p className="text-xs font-semibold">{name}</p>
                      <p className="text-[10px] text-success">↓ Received: {fmt(b.received)}</p>
                      <p className="text-[10px] text-destructive">↑ Given: {fmt(b.given)}</p>
                    </div>
                  ))}
                </div>
              </div>
              <ArrowDownRight className="w-5 h-5 text-muted-foreground rotate-45" />

              {/* Step 4: Expenses + Rental spent */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-destructive/5 border border-destructive/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 4 — Money Spent (Expenses + Rental)</p>
                <p className="text-lg font-bold text-destructive mt-1">
                  {fmt(Object.values(personBalances).reduce((s, b) => s + b.expenses + b.rentalPaid, 0))}
                </p>
                <div className="flex justify-center gap-4 mt-2 flex-wrap">
                  {Object.entries(personBalances).filter(([_, b]) => b.expenses > 0 || b.rentalPaid > 0).map(([name, b]) => (
                    <Badge key={name} variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">
                      {name}: {fmt(b.expenses + b.rentalPaid)}
                    </Badge>
                  ))}
                </div>
              </div>
              <ArrowDownRight className="w-5 h-5 text-muted-foreground rotate-45" />

              {/* Step 5: Current holdings */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-accent/5 border border-accent/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 5 — Current Net Holding</p>
                <div className="flex justify-center gap-6 mt-2">
                  {Object.entries(personBalances).map(([name, b]) => {
                    const holding = b.netBorrowed + b.received - b.given - b.expenses - b.rentalPaid;
                    return (
                      <div key={name} className="text-center">
                        <div className={cn("w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg mx-auto",
                          holding >= 0 ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
                        )}>
                          {name.charAt(0)}
                        </div>
                        <p className="text-xs font-semibold mt-1">{name}</p>
                        <p className={cn("text-sm font-bold", holding >= 0 ? "text-success" : "text-destructive")}>{fmt(holding)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* COMPLETE MONEY FLOW */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <IndianRupee className="w-4 h-4" /> Complete Money Flow — Source → Where Invested
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Step 1: Money Sources */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">1</span>
                Money Sources (Where it came from)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {borrowingDetails.map((b: any) => (
                  <div key={b.id} className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{b.lender}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {b.type === "credit-card" ? "Credit Card" : "Loan"} • {b.projectName}
                        {b.totalCharges > 0 && ` • Charges: ${fmt(b.totalCharges)}`}
                      </p>
                    </div>
                    <span className="font-bold text-sm shrink-0 ml-2">{fmt(b.borrowed_amount)}</span>
                  </div>
                ))}
                {borrowingDetails.length === 0 && <p className="text-sm text-muted-foreground px-3">No borrowings yet</p>}
              </div>
              {borrowingDetails.length > 0 && (
                <div className="flex justify-end gap-4 font-bold text-sm px-3">
                  <span>Gross: {fmt(totals.totalBorrowed)}</span>
                  <span className="text-warning">Charges: {fmt(totals.borrowingCharges)}</span>
                  <span className="text-primary">Net: {fmt(netBorrowed)}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-center text-muted-foreground">
              <ArrowRight className="w-5 h-5" />
            </div>

            {/* Step 2: Where allocated */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">2</span>
                Fund Allocation (Where money was sent)
              </h4>
              {fundAllocations.length > 0 ? (
                <div className="space-y-1">
                  {(() => {
                    const byProject: Record<string, { name: string; amount: number }> = {};
                    fundAllocations.forEach((a: any) => {
                      if (!byProject[a.project_id]) byProject[a.project_id] = { name: a.projectName, amount: 0 };
                      byProject[a.project_id].amount += a.amount;
                    });
                    return Object.entries(byProject).map(([pid, d]) => (
                      <div key={pid} className="flex justify-between items-center py-2 px-3 rounded-lg bg-primary/5">
                        <span className="text-sm font-medium truncate">{d.name}</span>
                        <span className="font-bold text-primary text-sm shrink-0 ml-2">{fmt(d.amount)}</span>
                      </div>
                    ));
                  })()}
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/30">
                    <span className="text-sm text-muted-foreground">Unallocated (in hand)</span>
                    <span className="font-bold text-sm">{fmt(netBorrowed - totals.fundAllocated)}</span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground px-3">No fund allocations yet</p>
              )}
            </div>

            <div className="flex items-center justify-center text-muted-foreground">
              <ArrowRight className="w-5 h-5" />
            </div>

            {/* Step 3: How it was spent */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-destructive/10 flex items-center justify-center text-xs font-bold text-destructive shrink-0">3</span>
                How Money Was Spent (Invested)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                  <span className="text-sm"><Receipt className="w-3.5 h-3.5 inline mr-1" />Expenses</span>
                  <span className="font-semibold">{fmt(totals.expenses)}</span>
                </div>
                <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                  <span className="text-sm"><Truck className="w-3.5 h-3.5 inline mr-1" />Equipment Rentals</span>
                  <span className="font-semibold">{fmt(totals.equipmentRental)}</span>
                </div>
                <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                  <span className="text-sm"><Banknote className="w-3.5 h-3.5 inline mr-1" />Contract Payments</span>
                  <span className="font-semibold">{fmt(totals.vendorPayments)}</span>
                </div>
                <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-warning/5">
                  <span className="text-sm"><Calculator className="w-3.5 h-3.5 inline mr-1" />Borrowing Charges</span>
                  <span className="font-semibold text-warning">{fmt(totals.borrowingCharges)}</span>
                </div>
                <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-warning/5">
                  <span className="text-sm"><TrendingDown className="w-3.5 h-3.5 inline mr-1" />Interest</span>
                  <span className="font-semibold text-warning">{fmt(totals.interestAccrued)}</span>
                </div>
              </div>
              <div className="flex justify-end font-bold text-sm px-3 text-destructive">Total Invested: {fmt(totalInvested)}</div>
            </div>

            <div className="flex items-center justify-center text-muted-foreground">
              <ArrowRight className="w-5 h-5" />
            </div>

            {/* Step 4: Money coming back */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-success/10 flex items-center justify-center text-xs font-bold text-success shrink-0">4</span>
                Money Coming Back (Received from Clients)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-success/5">
                  <span className="text-sm">Client Payments</span>
                  <span className="font-semibold text-success">{fmt(totals.clientPayments)}</span>
                </div>
                <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-success/5">
                  <span className="text-sm">Retention Released</span>
                  <span className="font-semibold text-success">{fmt(totals.retentionReleased)}</span>
                </div>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/30">
                <span className="text-sm text-muted-foreground">Still pending from clients</span>
                <span className="font-semibold">{fmt(receivableFromClients)}</span>
              </div>
              <div className="flex justify-end font-bold text-sm px-3 text-success">Total Received: {fmt(totalReceived)}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* PROJECT-WISE P&L */}
      {projectPLData.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Project-wise Profit & Loss</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 mb-4">
              {Object.entries(projectFinance).filter(([_, d]) => d.invested > 0 || d.received > 0).map(([pid, d]) => {
                const pProfit = d.received - d.invested - d.interest;
                return (
                  <Link key={pid} to={`/projects/${pid}`}>
                    <div className="flex items-center justify-between py-3 px-4 rounded-lg bg-muted/50 hover:bg-muted/80 transition-colors">
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{d.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Invested: {fmt(d.invested + d.interest)} • Received: {fmt(d.received)}
                          {d.allocated > 0 && ` • Allocated: ${fmt(d.allocated)}`}
                        </p>
                      </div>
                      <div className={`font-bold text-sm shrink-0 ml-2 ${pProfit >= 0 ? "text-success" : "text-destructive"}`}>
                        {pProfit >= 0 ? "+" : ""}{fmt(pProfit)}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={projectPLData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(value: number) => fmt(value)} />
                <Legend />
                <Bar dataKey="invested" name="Invested" fill="hsl(0, 72%, 51%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="received" name="Received" fill="hsl(142, 72%, 35%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* BORROWING SUMMARY */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2"><Landmark className="w-4 h-4" /> Borrowing Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 text-center">
            <div className="p-3 rounded-lg bg-muted/50"><p className="text-[10px] text-muted-foreground uppercase">Gross Borrowed</p><p className="text-base font-bold mt-0.5">{fmt(totals.totalBorrowed)}</p></div>
            <div className="p-3 rounded-lg bg-warning/5"><p className="text-[10px] text-muted-foreground uppercase">Charges</p><p className="text-base font-bold text-warning mt-0.5">{fmt(totals.borrowingCharges)}</p></div>
            <div className="p-3 rounded-lg bg-primary/5"><p className="text-[10px] text-muted-foreground uppercase">Net Received</p><p className="text-base font-bold text-primary mt-0.5">{fmt(netBorrowed)}</p></div>
            <div className="p-3 rounded-lg bg-warning/5"><p className="text-[10px] text-muted-foreground uppercase">Interest</p><p className="text-base font-bold text-warning mt-0.5">{fmt(totals.interestAccrued)}</p></div>
            <div className="p-3 rounded-lg bg-primary/5"><p className="text-[10px] text-muted-foreground uppercase">Allocated</p><p className="text-base font-bold text-primary mt-0.5">{fmt(totals.fundAllocated)}</p></div>
            <div className="p-3 rounded-lg bg-success/5"><p className="text-[10px] text-muted-foreground uppercase">Repaid</p><p className="text-base font-bold text-success mt-0.5">{fmt(totals.totalRepaid)}</p></div>
            <div className="p-3 rounded-lg bg-destructive/5"><p className="text-[10px] text-muted-foreground uppercase">Outstanding</p><p className="text-base font-bold text-destructive mt-0.5">{fmt(outstandingDebt)}</p></div>
          </div>
        </CardContent>
      </Card>

      {/* CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-base">Investment vs Returns</CardTitle></CardHeader>
          <CardContent>
            {investmentData.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={investmentData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(value: number) => fmt(value)} />
                  <Legend />
                  <Bar dataKey="invested" name="Invested (Out)" fill="hsl(0, 72%, 51%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="received" name="Received (In)" fill="hsl(142, 72%, 35%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-muted-foreground py-8 text-sm">No financial data yet</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Project Status</CardTitle></CardHeader>
          <CardContent>
            {statusData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={statusData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={3} dataKey="value">
                      {statusData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {statusData.map((item) => (
                    <div key={item.name} className="flex items-center gap-2 text-xs">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="text-muted-foreground truncate">{item.name}</span>
                      <span className="font-semibold ml-auto">{item.value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-center text-muted-foreground py-8 text-sm">No projects yet</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Projects */}
      <DataTable
        title="Recent Projects"
        columns={[
          { key: "name", label: "Project" },
          { key: "client", label: "Client" },
          { key: "contractDisplay", label: "Contract Value" },
          { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status || "Not Started"} /> },
        ]}
        data={projects.slice(0, 5)}
      />
    </div>
  );
}
