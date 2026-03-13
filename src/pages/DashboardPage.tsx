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
  const [personBalances, setPersonBalances] = useState<Record<string, { borrowed: number; given: number; received: number; personal: number; paymentCredits: number; expenses: number }>>({});
  const [personTransactions, setPersonTransactions] = useState<{ name: string; type: string; amount: number; date: string; detail: string; direction: "in" | "out" }[]>([]);
  const [showHistory, setShowHistory] = useState<string | null>(null);
  const [totals, setTotals] = useState({
    expenses: 0, vendorPayments: 0, borrowingCharges: 0, interestAccrued: 0,
    clientPayments: 0, retentionReleased: 0,
    totalBorrowed: 0, totalRepaid: 0,
    totalBilled: 0, retentionHeld: 0,
    fundAllocated: 0, equipmentRental: 0,
  });
  const [projectFinance, setProjectFinance] = useState<Record<string, { name: string; invested: number; received: number; allocated: number; interest: number }>>({});

  useEffect(() => {
    const fetchAll = async () => {
      const [{ data: proj }, { data: ledger }, { data: borr }, { data: allocs }, { data: intEntries }, { data: rems }, { data: transfers }, { data: payments }, { data: expenses }, { data: rentalData }, { data: rentalPayData }] = await Promise.all([
        supabase.from("projects").select("*").order("created_at", { ascending: false }),
        supabase.from("ledger_entries").select("transaction_type, debit_account, credit_account, amount, project_id"),
        supabase.from("borrowings").select("*").order("borrow_date", { ascending: false }),
        supabase.from("fund_allocations").select("*"),
        supabase.from("interest_entries").select("*"),
        supabase.from("borrowing_reminders").select("*").eq("is_active", true).order("due_day"),
        supabase.from("money_transfers").select("*"),
        supabase.from("payments").select("*").eq("status", "Received"),
        supabase.from("expenses").select("*"),
        supabase.from("equipment_rentals").select("*"),
        supabase.from("rental_payments").select("*"),
      ]);

      // Calculate person balances from borrowings + transfers + expenses
      const pb: Record<string, { borrowed: number; given: number; received: number; personal: number; paymentCredits: number; expenses: number }> = {};
      const txns: { name: string; type: string; amount: number; date: string; detail: string; direction: "in" | "out" }[] = [];
      const ensurePerson = (name: string) => {
        if (!name) return;
        if (!pb[name]) pb[name] = { borrowed: 0, given: 0, received: 0, personal: 0, paymentCredits: 0, expenses: 0 };
      };
      (borr || []).forEach(b => {
        if (b.borrowed_by) {
          ensurePerson(b.borrowed_by);
          pb[b.borrowed_by].borrowed += b.borrowed_amount;
          txns.push({ name: b.borrowed_by, type: "Borrowing", amount: b.borrowed_amount, date: b.borrow_date, detail: `From ${b.lender}`, direction: "in" });
        }
      });
      (transfers || []).forEach((t: any) => {
        ensurePerson(t.from_person);
        ensurePerson(t.to_person);
        if (t.purpose === "Personal Use") {
          pb[t.to_person].personal += t.amount;
        }
        pb[t.from_person].given += t.amount;
        pb[t.to_person].received += t.amount;
        txns.push({ name: t.from_person, type: "Transfer Out", amount: t.amount, date: t.date, detail: `To ${t.to_person}${t.purpose ? ` (${t.purpose})` : ""}`, direction: "out" });
        txns.push({ name: t.to_person, type: "Transfer In", amount: t.amount, date: t.date, detail: `From ${t.from_person}${t.purpose ? ` (${t.purpose})` : ""}`, direction: "in" });
      });
      // Add payment credits
      (payments || []).forEach((p: any) => {
        if (p.received_by) {
          ensurePerson(p.received_by);
          pb[p.received_by].paymentCredits += p.amount || 0;
          txns.push({ name: p.received_by, type: "Bill Payment", amount: p.amount, date: p.date || p.created_at?.split("T")[0], detail: `Bill ${p.bill_number || "—"}`, direction: "in" });
        }
      });
      // Add expenses per person
      (expenses || []).forEach((e: any) => {
        if (e.added_by) {
          ensurePerson(e.added_by);
          pb[e.added_by].expenses += e.amount || 0;
          txns.push({ name: e.added_by, type: "Expense", amount: e.amount, date: e.date, detail: e.description || e.category || "Expense", direction: "out" });
        }
      });
      txns.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setPersonTransactions(txns);
      setPersonBalances(pb);

      // Enrich reminders with borrowing info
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

      // Calculate total rental costs from direct data (for existing records without ledger entries)
      const directRentalAdvance = (rentalData || []).reduce((s: number, r: any) => s + (r.advance_paid || 0), 0);
      const directRentalPayments = (rentalPayData || []).reduce((s: number, r: any) => s + (r.amount || 0), 0);
      const directRentalTotal = directRentalAdvance + directRentalPayments;

      // Per-project rental costs
      const rentalByProject: Record<string, number> = {};
      (rentalData || []).forEach((r: any) => {
        if (r.project_id) {
          rentalByProject[r.project_id] = (rentalByProject[r.project_id] || 0) + (r.advance_paid || 0);
        }
      });
      const rentalIdToProject: Record<string, string> = {};
      (rentalData || []).forEach((r: any) => { if (r.project_id) rentalIdToProject[r.id] = r.project_id; });
      (rentalPayData || []).forEach((rp: any) => {
        const pid = rentalIdToProject[rp.rental_id];
        if (pid) rentalByProject[pid] = (rentalByProject[pid] || 0) + (rp.amount || 0);
      });

      const t = {
        expenses: 0, vendorPayments: 0, borrowingCharges: 0, interestAccrued: 0,
        clientPayments: 0, retentionReleased: 0,
        totalBorrowed: 0, totalRepaid: 0,
        totalBilled: 0, retentionHeld: 0,
        fundAllocated: 0, equipmentRental: 0,
      };

      (ledger || []).forEach(e => {
        const amt = e.amount || 0;
        switch (e.transaction_type) {
          case "Expense": t.expenses += amt; break;
          case "Vendor Payment": t.vendorPayments += amt; break;
          case "Borrowing": case "Credit Card Withdrawal":
            if (e.debit_account === "Cash Account") t.totalBorrowed += amt;
            else t.borrowingCharges += amt;
            break;
          case "Borrowing Interest": t.interestAccrued += amt; break;
          case "Borrowing Repayment": t.totalRepaid += amt; break;
          case "Client Bill": t.totalBilled += amt; break;
          case "Client Payment": t.clientPayments += amt; break;
          case "Retention Deduction": t.retentionHeld += amt; t.totalBilled += amt; break;
          case "Retention Release": t.retentionReleased += amt; break;
          case "Fund Allocation": t.fundAllocated += amt; break;
          case "Equipment Rental": t.equipmentRental += amt; break;
        }
      });
      // Use ledger rental if available, otherwise direct data
      if (t.equipmentRental === 0 && directRentalTotal > 0) {
        t.equipmentRental = directRentalTotal;
      }
      setTotals(t);

      const pf: Record<string, { name: string; invested: number; received: number; allocated: number; interest: number }> = {};
      (proj || []).forEach(p => { pf[p.id] = { name: p.name, invested: 0, received: 0, allocated: 0, interest: 0 }; });

      (ledger || []).forEach(e => {
        const pid = e.project_id;
        if (!pid || !pf[pid]) return;
        const amt = e.amount || 0;
        switch (e.transaction_type) {
          case "Expense": case "Vendor Payment": case "Equipment Rental": pf[pid].invested += amt; break;
          case "Client Payment": case "Retention Release": pf[pid].received += amt; break;
          case "Fund Allocation": pf[pid].allocated += amt; break;
          case "Borrowing Interest": pf[pid].interest += amt; break;
          case "Borrowing": case "Credit Card Withdrawal":
            if (e.debit_account !== "Cash Account") pf[pid].invested += amt; break;
        }
      });
      // Add direct rental costs to per-project finance (for existing records without ledger)
      Object.entries(rentalByProject).forEach(([pid, amt]) => {
        if (pf[pid]) {
          // Only add if not already in ledger
          const ledgerRentalForProject = (ledger || []).filter((e: any) => e.project_id === pid && e.transaction_type === "Equipment Rental").reduce((s: number, e: any) => s + (e.amount || 0), 0);
          if (ledgerRentalForProject === 0) {
            pf[pid].invested += amt;
          }
        }
      });
      setProjectFinance(pf);
    };
    fetchAll();
  }, []);

  const totalInvested = totals.expenses + totals.vendorPayments + totals.borrowingCharges + totals.interestAccrued + totals.equipmentRental;
  const totalReceived = totals.clientPayments + totals.retentionReleased;
  const profit = totalReceived - totalInvested;
  const profitPercent = totalInvested > 0 ? ((profit / totalInvested) * 100).toFixed(1) : "0";
  const outstandingDebt = totals.totalBorrowed + totals.borrowingCharges + totals.interestAccrued - totals.totalRepaid;
  const receivableFromClients = totals.totalBilled - totals.clientPayments;
  const cashInHand = totals.totalBorrowed - totals.totalRepaid - totals.expenses - totals.vendorPayments - totals.equipmentRental + totals.clientPayments + totals.retentionReleased;

  const investmentData = [
    { name: "Expenses", invested: totals.expenses, received: 0 },
    { name: "Rentals", invested: totals.equipmentRental, received: 0 },
    { name: "Vendor Pay", invested: totals.vendorPayments, received: 0 },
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

      {/* KPI CARDS - Fixed grid */}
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
                <p className="text-[10px] text-muted-foreground truncate">Inflows − Outflows</p>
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
              <User className="w-4 h-4 text-primary" /> Person Balances — Who Has How Much
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(personBalances).map(([name, bal]) => {
                const holding = bal.paymentCredits + bal.borrowed + bal.received - bal.given - bal.expenses;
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
                      {bal.paymentCredits > 0 && (
                        <div className="p-2 rounded-lg bg-accent/10 col-span-2">
                          <p className="text-muted-foreground text-[10px]">Bill Payments Credited</p>
                          <p className="font-bold text-accent-foreground">{fmt(bal.paymentCredits)}</p>
                        </div>
                      )}
                      {bal.borrowed > 0 && (
                        <div className="p-2 rounded-lg bg-muted/50">
                          <p className="text-muted-foreground text-[10px]">Borrowed</p>
                          <p className="font-bold">{fmt(bal.borrowed)}</p>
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
                      <p className="text-[9px] text-muted-foreground mt-0.5">= Credits + Borrowed + Received − Given − Expenses</p>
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

      {/* MONEY FLOW DIAGRAM — Visual overview */}
      {Object.keys(personBalances).length > 0 && (
        <Card className="border-accent/20">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ArrowRight className="w-4 h-4 text-accent-foreground" /> Money Flow — Bill → Person → Transfers → Balance
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-col items-center gap-3">
              {/* Step 1: Bill Credited */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-success/5 border border-success/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 1 — Client Bill Payment Credited</p>
                <p className="text-lg font-bold text-success mt-1">
                  {fmt(Object.values(personBalances).reduce((s, b) => s + b.paymentCredits, 0))}
                </p>
                <div className="flex justify-center gap-4 mt-2">
                  {Object.entries(personBalances).filter(([_, b]) => b.paymentCredits > 0).map(([name, b]) => (
                    <Badge key={name} variant="outline" className="bg-success/10 text-success border-success/20">
                      {name}: {fmt(b.paymentCredits)}
                    </Badge>
                  ))}
                </div>
              </div>
              <ArrowDownRight className="w-5 h-5 text-muted-foreground rotate-45" />

              {/* Step 2: Person Accounts */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-primary/5 border border-primary/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 2 — Person Accounts (Credits + Borrowings)</p>
                <div className="flex justify-center gap-4 mt-2">
                  {Object.entries(personBalances).map(([name, b]) => (
                    <div key={name} className="text-center">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold mx-auto">
                        {name.charAt(0)}
                      </div>
                      <p className="text-xs font-semibold mt-1">{name}</p>
                      <p className="text-xs text-muted-foreground">{fmt(b.paymentCredits + b.borrowed)}</p>
                    </div>
                  ))}
                </div>
              </div>
              <ArrowDownRight className="w-5 h-5 text-muted-foreground rotate-45" />

              {/* Step 3: Transfers between persons */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-warning/5 border border-warning/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 3 — Transfers Between Persons</p>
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

              {/* Step 4: Expenses spent */}
              <div className="w-full max-w-lg p-3 rounded-xl bg-destructive/5 border border-destructive/20 text-center">
                <p className="text-[10px] uppercase text-muted-foreground font-medium tracking-wide">Step 4 — Expenses Spent</p>
                <p className="text-lg font-bold text-destructive mt-1">
                  {fmt(Object.values(personBalances).reduce((s, b) => s + b.expenses, 0))}
                </p>
                <div className="flex justify-center gap-4 mt-2">
                  {Object.entries(personBalances).filter(([_, b]) => b.expenses > 0).map(([name, b]) => (
                    <Badge key={name} variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">
                      {name}: {fmt(b.expenses)}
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
                    const holding = b.paymentCredits + b.borrowed + b.received - b.given - b.expenses;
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
                <div className="flex justify-end font-bold text-sm px-3">Total Borrowed: {fmt(totals.totalBorrowed)}</div>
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
                    <span className="font-bold text-sm">{fmt(totals.totalBorrowed - totals.borrowingCharges - totals.fundAllocated)}</span>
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
                  <span className="text-sm"><Banknote className="w-3.5 h-3.5 inline mr-1" />Vendor/Contract Payments</span>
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
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
            <div className="p-3 rounded-lg bg-muted/50"><p className="text-[10px] text-muted-foreground uppercase">Total Borrowed</p><p className="text-base font-bold mt-0.5">{fmt(totals.totalBorrowed)}</p></div>
            <div className="p-3 rounded-lg bg-warning/5"><p className="text-[10px] text-muted-foreground uppercase">Charges</p><p className="text-base font-bold text-warning mt-0.5">{fmt(totals.borrowingCharges)}</p></div>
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
