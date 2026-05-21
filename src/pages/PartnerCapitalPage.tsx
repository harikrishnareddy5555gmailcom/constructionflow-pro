import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { StatCard } from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, ArrowUpRight, ArrowDownLeft, RotateCcw, Wallet, TrendingUp, Users, Landmark, ArrowRight, DollarSign, Banknote, FileDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { createLedgerEntry, postLedger } from "@/lib/ledger";
import { isBorrowingChargeDebitAccount } from "@/lib/finance";
import jsPDF from "jspdf";
import "jspdf-autotable";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const SOURCES = ["Cash", "Bank Transfer", "Credit Card Withdrawal", "Borrowed From Someone", "Personal Funds"];

export default function PartnerCapitalPage() {
  const { canAdmin } = useAuth();
  const navigate = useNavigate();
  const [partners, setPartners] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [contributions, setContributions] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [profitShares, setProfitShares] = useState<any[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Contribution form
  const [contribOpen, setContribOpen] = useState(false);
  const [cPartnerId, setCPartnerId] = useState("");
  const [cProjectId, setCProjectId] = useState("");
  const [cAmount, setCAmount] = useState("");
  const [cSource, setCSource] = useState("Cash");
  const [cInterestRate, setCInterestRate] = useState("");
  const [cDate, setCDate] = useState(new Date().toISOString().split("T")[0]);
  const [cNotes, setCNotes] = useState("");

  // Withdrawal form
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [wPartnerId, setWPartnerId] = useState("");
  const [wProjectId, setWProjectId] = useState("");
  const [wAmount, setWAmount] = useState("");
  const [wDate, setWDate] = useState(new Date().toISOString().split("T")[0]);
  const [wNotes, setWNotes] = useState("");

  // Return form
  const [returnOpen, setReturnOpen] = useState(false);
  const [rPartnerId, setRPartnerId] = useState("");
  const [rProjectId, setRProjectId] = useState("");
  const [rAmount, setRAmount] = useState("");
  const [rDate, setRDate] = useState(new Date().toISOString().split("T")[0]);
  const [rNotes, setRNotes] = useState("");

  // Distribute profit form
  const [distributeOpen, setDistributeOpen] = useState(false);
  const [distProjectId, setDistProjectId] = useState("");

  // Additional data for full partner balance
  const [borrowings, setBorrowings] = useState<any[]>([]);
  const [repaymentsList, setRepaymentsList] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [rentalPaymentsList, setRentalPaymentsList] = useState<any[]>([]);
  const [equipmentRentals, setEquipmentRentals] = useState<any[]>([]);
  const [contractPayments, setContractPayments] = useState<any[]>([]);
  const [moneyTransfers, setMoneyTransfers] = useState<any[]>([]);
  const [clientPayments, setClientPayments] = useState<any[]>([]);

  const fetchData = async () => {
    setLoading(true);
    const [{ data: p }, { data: proj }, { data: cont }, { data: wd }, { data: ret }, { data: ps }, { data: le },
      { data: borr }, { data: repays }, { data: exp }, { data: rentPay }, { data: eqRent }, { data: conPay }, { data: transfers }, { data: cliPay }
    ] = await Promise.all([
      supabase.from("partners").select("*").order("name"),
      supabase.from("projects").select("*"),
      supabase.from("capital_contributions" as any).select("*").order("date", { ascending: false }),
      supabase.from("capital_withdrawals" as any).select("*").order("date", { ascending: false }),
      supabase.from("capital_returns" as any).select("*").order("date", { ascending: false }),
      supabase.from("profit_shares").select("*"),
      supabase.from("ledger_entries").select("*").order("date", { ascending: true }),
      supabase.from("borrowings").select("*"),
      supabase.from("repayments").select("*"),
      supabase.from("expenses").select("*"),
      supabase.from("rental_payments").select("*"),
      supabase.from("equipment_rentals").select("*"),
      supabase.from("contract_payments").select("*"),
      supabase.from("money_transfers").select("*"),
      supabase.from("payments").select("*").eq("status", "Received"),
    ]);
    setPartners(p || []);
    setProjects(proj || []);
    setContributions(cont || []);
    setWithdrawals(wd || []);
    setReturns(ret || []);
    setProfitShares(ps || []);
    setLedgerEntries(le || []);
    setBorrowings(borr || []);
    setRepaymentsList(repays || []);
    setExpenses(exp || []);
    setRentalPaymentsList(rentPay || []);
    setEquipmentRentals(eqRent || []);
    setContractPayments(conPay || []);
    setMoneyTransfers(transfers || []);
    setClientPayments(cliPay || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  // Calculate project-level profit from ledger
  // Calculate project-level profit from ledger
  // Revenue = Client Bill + Retention Deduction (accrual basis - when bill is raised)
  // Client Payment & Retention Release are just cash collections, NOT new revenue
  const projectProfits = useMemo(() => {
    const map: Record<string, { revenue: number; costs: number; profit: number; cashIn: number; cashOut: number }> = {};
    ledgerEntries.forEach((e: any) => {
      const pid = e.project_id;
      if (!pid) return;
      if (!map[pid]) map[pid] = { revenue: 0, costs: 0, profit: 0, cashIn: 0, cashOut: 0 };
      // Revenue (accrual): bill raised = payable + retention
      if (["Client Bill", "Retention Deduction"].includes(e.transaction_type)) {
        map[pid].revenue += Number(e.amount || 0);
      }
      // Cash inflows (for tracking)
      if (["Client Payment", "Retention Release", "Capital Contribution"].includes(e.transaction_type)) {
        map[pid].cashIn += Number(e.amount || 0);
      }
      // Costs
      if (
        ["Expense", "Vendor Payment", "Borrowing Interest", "Equipment Rental"].includes(e.transaction_type) ||
        isBorrowingChargeDebitAccount(e.debit_account)
      ) {
        map[pid].costs += Number(e.amount || 0);
        map[pid].cashOut += Number(e.amount || 0);
      }
    });
    Object.keys(map).forEach(pid => {
      map[pid].profit = map[pid].revenue - map[pid].costs;
    });
    return map;
  }, [ledgerEntries]);

  // Already distributed profit per partner per project
  const distributedProfit = useMemo(() => {
    const map: Record<string, number> = {}; // key: `${partnerId}-${projectId}`
    ledgerEntries.forEach((e: any) => {
      if (e.transaction_type === "Profit Distribution") {
        // credit_account format: "PartnerName Profit Account"
        // We match by checking which partner the description mentions
        partners.forEach(p => {
          if (e.description?.includes(p.name)) {
            const key = `${p.id}-${e.project_id}`;
            map[key] = (map[key] || 0) + Number(e.amount || 0);
          }
        });
      }
    });
    return map;
  }, [ledgerEntries, partners]);

  // Partner summaries — full financial picture
  const partnerSummaries = useMemo(() => {
    const partnerMap = Object.fromEntries(partners.map(p => [p.id, p.name]));

    return partners.map(partner => {
      // Direct capital entered from Partner Capital page
      const directCapitalContributed = contributions
        .filter((c: any) => c.partner_id === partner.id)
        .reduce((sum: number, c: any) => sum + Number(c.amount || 0), 0);

      const totalWithdrawn = withdrawals
        .filter((w: any) => w.partner_id === partner.id)
        .reduce((sum: number, w: any) => sum + Number(w.amount || 0), 0);

      const totalReturned = returns
        .filter((r: any) => r.partner_id === partner.id)
        .reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0);

      // Borrowings by this partner (net received = borrowed - charges)
      const partnerBorrowings = borrowings.filter((b: any) => b.borrowed_by === partner.name);
      const grossBorrowed = partnerBorrowings.reduce((s: number, b: any) => s + Number(b.borrowed_amount || 0), 0);
      const totalCharges = partnerBorrowings.reduce((s: number, b: any) => {
        return s + Number(b.processing_fee || 0) + Number(b.bank_charges || 0) + Number(b.penalty_charges || 0);
      }, 0);
      const netBorrowed = grossBorrowed - totalCharges;

      // Repayments made by this partner (via borrowing's borrowed_by)
      const partnerBorrowingIds = new Set(partnerBorrowings.map((b: any) => b.id));
      const totalRepaid = repaymentsList
        .filter((r: any) => partnerBorrowingIds.has(r.borrowing_id))
        .reduce((s: number, r: any) => s + Number(r.amount || 0), 0);

      // Expenses paid by this partner
      const totalExpensesPaid = expenses
        .filter((e: any) => e.paid_by_partner_id === partner.id)
        .reduce((s: number, e: any) => s + Number(e.amount || 0), 0);

      // Rental payments by this partner
      const totalRentalPaid = rentalPaymentsList
        .filter((r: any) => r.paid_by_partner_id === partner.id)
        .reduce((s: number, r: any) => s + Number(r.amount || 0), 0);

      // Equipment rental advances by this partner
      const totalRentalAdvance = equipmentRentals
        .filter((r: any) => r.paid_by_partner_id === partner.id)
        .reduce((s: number, r: any) => s + Number(r.advance_paid || 0), 0);

      // Contract payments by this partner
      const totalContractPaid = contractPayments
        .filter((c: any) => c.paid_by_partner_id === partner.id)
        .reduce((s: number, c: any) => s + Number(c.amount || 0), 0);

      // Money transfers: received vs sent
      const transfersReceived = moneyTransfers
        .filter((t: any) => t.to_person === partner.name && t.transfer_type !== "personal_use" && t.purpose !== "Personal Use")
        .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
      const transfersSent = moneyTransfers
        .filter((t: any) => t.from_person === partner.name)
        .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);

      // Client payments received by this partner (match by partner ID or partner name)
      const totalClientReceived = clientPayments
        .filter((p: any) => p.received_by === partner.name || p.received_by === partner.id)
        .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);

      // Interest cost from capital contributions
      const partnerContribs = contributions.filter((c: any) => c.partner_id === partner.id && Number(c.interest_rate) > 0);
      let totalInterestCost = 0;
      partnerContribs.forEach((c: any) => {
        const rate = Number(c.interest_rate) / 100;
        const amount = Number(c.amount);
        const startDate = new Date(c.date);
        const now = new Date();
        const days = Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
        totalInterestCost += (amount * rate / 30) * days;
      });
      totalInterestCost = Math.round(totalInterestCost);

      // Profit earned from distributions
      let totalProfitEarned = 0;
      profitShares.filter((s: any) => s.partner_id === partner.id).forEach((share: any) => {
        const key = `${partner.id}-${share.project_id}`;
        totalProfitEarned += distributedProfit[key] || 0;
      });

      const totalRentals = totalRentalPaid + totalRentalAdvance;

      // Total money in for this partner
      const totalMoneyIn = directCapitalContributed + netBorrowed + transfersReceived + totalClientReceived;
      // Total money out for this partner
      const totalMoneyOut = totalWithdrawn + totalReturned + totalRepaid + totalExpensesPaid + totalRentals + totalContractPaid + transfersSent;
      // Net holding = what the partner currently holds in hand
      const netHolding = totalMoneyIn - totalMoneyOut;

      // Per-capital actual investment = every partner-attributed rupee paid into/for the project.
      // This is intentionally separate from final profit share %, which is used only after completion.
      const totalInvested = directCapitalContributed + totalExpensesPaid + totalRentals + totalContractPaid + totalRepaid + totalCharges;

      // Capital balance (traditional: invested - withdrawn - returned)
      const capitalBalance = totalInvested - totalWithdrawn - totalReturned;

      return {
        id: partner.id,
        name: partner.name,
        phone: partner.phone || "—",
        email: partner.email || "—",
        directCapitalContributed,
        totalInvested,
        totalWithdrawn,
        totalReturned,
        grossBorrowed,
        totalCharges,
        netBorrowed,
        totalBorrowed: netBorrowed,
        totalRepaid,
        totalExpensesPaid,
        totalRentalPaid: totalRentals,
        totalContractPaid,
        transfersReceived,
        transfersSent,
        totalClientReceived,
        totalInterestCost,
        totalProfitEarned,
        capitalBalance,
        totalMoneyIn,
        totalMoneyOut,
        netHolding,
        currentBalance: capitalBalance,
      };
    });
  }, [partners, contributions, withdrawals, returns, profitShares, distributedProfit,
      borrowings, repaymentsList, expenses, rentalPaymentsList, equipmentRentals,
      contractPayments, moneyTransfers, clientPayments]);

  const totalCapital = partnerSummaries.reduce((s, p) => s + p.totalInvested, 0);
  const totalWithdrawnAll = partnerSummaries.reduce((s, p) => s + p.totalWithdrawn, 0);
  const totalBalance = partnerSummaries.reduce((s, p) => s + p.currentBalance, 0);
  const totalInterest = partnerSummaries.reduce((s, p) => s + p.totalInterestCost, 0);
  const totalNetHolding = partnerSummaries.reduce((s, p) => s + p.netHolding, 0);

  const getName = (id: string, list: any[]) => list.find(i => i.id === id)?.name || "—";

  // Money flow: all ledger entries grouped by project
  const moneyFlow = useMemo(() => {
    const projectIds = [...new Set(ledgerEntries.map((e: any) => e.project_id).filter(Boolean))];
    return projectIds.map(pid => {
      const project = projects.find(p => p.id === pid);
      const entries = ledgerEntries.filter((e: any) => e.project_id === pid).sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      // Money in (capital contributions, client payments, fund allocations)
      const moneyIn = entries.filter((e: any) => 
        ["Capital Contribution", "Client Payment", "Fund Allocation", "Retention Release"].includes(e.transaction_type)
      );
      // Money out (expenses, withdrawals, returns, interest)
      const moneyOut = entries.filter((e: any) => 
        ["Expense", "Capital Withdrawal", "Capital Return", "Borrowing Interest", "Vendor Payment", "Profit Distribution", "Equipment Rental"].includes(e.transaction_type) || isBorrowingChargeDebitAccount(e.debit_account)
      );

      return {
        projectId: pid,
        projectName: project?.name || "Unknown",
        entries,
        totalIn: moneyIn.reduce((s: number, e: any) => s + Number(e.amount || 0), 0),
        totalOut: moneyOut.reduce((s: number, e: any) => s + Number(e.amount || 0), 0),
        profit: projectProfits[pid]?.profit || 0,
      };
    });
  }, [ledgerEntries, projects, projectProfits]);

  // Profit distribution calculation for selected project
  const distCalc = useMemo(() => {
    if (!distProjectId) return null;
    const profit = projectProfits[distProjectId]?.profit || 0;
    const shares = profitShares.filter((s: any) => s.project_id === distProjectId);
    const alreadyDistributed = shares.reduce((sum: number, s: any) => {
      const key = `${s.partner_id}-${distProjectId}`;
      return sum + (distributedProfit[key] || 0);
    }, 0);
    const remainingProfit = profit - alreadyDistributed;
    
    return {
      projectName: getName(distProjectId, projects),
      totalProfit: profit,
      alreadyDistributed,
      remainingProfit,
      shares: shares.map((s: any) => ({
        partnerId: s.partner_id,
        partnerName: getName(s.partner_id, partners),
        percent: Number(s.share_percent),
        amount: Math.round(Math.max(0, remainingProfit) * Number(s.share_percent) / 100),
        alreadyReceived: distributedProfit[`${s.partner_id}-${distProjectId}`] || 0,
      })),
    };
  }, [distProjectId, projectProfits, profitShares, distributedProfit, partners, projects]);

  const handleContribution = async () => {
    if (!cPartnerId || !cAmount || !cDate) { toast.error("Fill required fields"); return; }
    const amount = Number(cAmount);
    const partnerName = getName(cPartnerId, partners);

    const { data: inserted, error } = await supabase.from("capital_contributions" as any).insert({
      partner_id: cPartnerId,
      project_id: cProjectId || null,
      amount,
      source: cSource,
      interest_rate: Number(cInterestRate) || 0,
      date: cDate,
      notes: cNotes || null,
    }).select().single();
    if (error) { toast.error("Failed to record contribution"); return; }

    await createLedgerEntry({
      date: cDate,
      transaction_type: "Capital Contribution",
      debit_account: "Project Cash Account",
      credit_account: `${partnerName} Capital Account`,
      amount,
      description: `Capital contribution by ${partnerName} via ${cSource}`,
      reference_module: "capital_contributions",
      reference_id: (inserted as any)?.id,
      project_id: cProjectId || null,
    });

    toast.success("Capital contribution recorded");
    setContribOpen(false);
    setCPartnerId(""); setCProjectId(""); setCAmount(""); setCSource("Cash"); setCInterestRate(""); setCNotes("");
    setCDate(new Date().toISOString().split("T")[0]);
    fetchData();
  };

  const handleWithdrawal = async () => {
    if (!wPartnerId || !wAmount || !wDate) { toast.error("Fill required fields"); return; }
    const amount = Number(wAmount);
    const partnerName = getName(wPartnerId, partners);

    const { data: inserted, error } = await supabase.from("capital_withdrawals" as any).insert({
      partner_id: wPartnerId,
      project_id: wProjectId || null,
      amount,
      date: wDate,
      notes: wNotes || null,
    }).select().single();
    if (error) { toast.error("Failed to record withdrawal"); return; }

    await createLedgerEntry({
      date: wDate,
      transaction_type: "Capital Withdrawal",
      debit_account: `${partnerName} Capital Account`,
      credit_account: "Cash Account",
      amount,
      description: `Capital withdrawal by ${partnerName}`,
      reference_module: "capital_withdrawals",
      reference_id: (inserted as any)?.id,
      project_id: wProjectId || null,
    });

    toast.success("Withdrawal recorded");
    setWithdrawOpen(false);
    setWPartnerId(""); setWProjectId(""); setWAmount(""); setWNotes("");
    setWDate(new Date().toISOString().split("T")[0]);
    fetchData();
  };

  const handleReturn = async () => {
    if (!rPartnerId || !rAmount || !rDate) { toast.error("Fill required fields"); return; }
    const amount = Number(rAmount);
    const partnerName = getName(rPartnerId, partners);

    const { data: inserted, error } = await supabase.from("capital_returns" as any).insert({
      partner_id: rPartnerId,
      project_id: rProjectId || null,
      amount,
      date: rDate,
      notes: rNotes || null,
    }).select().single();
    if (error) { toast.error("Failed to record capital return"); return; }

    await createLedgerEntry({
      date: rDate,
      transaction_type: "Capital Return",
      debit_account: `${partnerName} Capital Account`,
      credit_account: "Cash Account",
      amount,
      description: `Capital returned to ${partnerName}`,
      reference_module: "capital_returns",
      reference_id: (inserted as any)?.id,
      project_id: rProjectId || null,
    });

    toast.success("Capital return recorded");
    setReturnOpen(false);
    setRPartnerId(""); setRProjectId(""); setRAmount(""); setRNotes("");
    setRDate(new Date().toISOString().split("T")[0]);
    fetchData();
  };

  const handleDistributeProfit = async () => {
    if (!distCalc || distCalc.remainingProfit <= 0) {
      toast.error("No remaining profit to distribute");
      return;
    }
    const entries = distCalc.shares
      .filter(s => s.amount > 0)
      .map(s => ({
        date: new Date().toISOString().split("T")[0],
        transaction_type: "Profit Distribution" as const,
        debit_account: "Profit & Loss Account",
        credit_account: `${s.partnerName} Profit Account`,
        amount: s.amount,
        description: `Profit distribution to ${s.partnerName} (${s.percent}%) from ${distCalc.projectName}`,
        reference_module: "profit_distribution",
        project_id: distProjectId,
      }));

    if (entries.length === 0) { toast.error("No shares to distribute"); return; }

    const err = await postLedger(entries);
    if (err) { toast.error("Failed to distribute profit"); return; }

    toast.success(`Profit distributed: ${fmt(distCalc.remainingProfit)}`);
    setDistributeOpen(false);
    setDistProjectId("");
    fetchData();
  };

  const fmtPdf = (n: number) => "Rs " + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

  const exportSummaryPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("Partner Capital Summary", 14, 20);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleDateString("en-IN")}`, 14, 28);

    (doc as any).autoTable({
      startY: 36,
      head: [["Partner", "Invested", "Withdrawn", "Returned", "Interest Cost", "Profit Earned", "Balance"]],
      body: partnerSummaries.map(p => [
        p.name, fmtPdf(p.totalInvested), fmtPdf(p.totalWithdrawn), fmtPdf(p.totalReturned),
        fmtPdf(p.totalInterestCost), fmtPdf(p.totalProfitEarned), fmtPdf(p.currentBalance),
      ]),
      foot: [["Total", fmtPdf(totalCapital), fmtPdf(totalWithdrawnAll), "", fmtPdf(totalInterest), "", fmtPdf(totalBalance)]],
      theme: "grid",
      headStyles: { fillColor: [41, 128, 185] },
      footStyles: { fillColor: [52, 73, 94], textColor: 255 },
    });

    // Money flow per project
    moneyFlow.forEach(flow => {
      const lastY = (doc as any).lastAutoTable.finalY + 10;
      if (lastY > 250) doc.addPage();
      const startY = lastY > 250 ? 20 : lastY;
      doc.setFontSize(12);
      doc.text(`${flow.projectName} — In: ${fmtPdf(flow.totalIn)} | Out: ${fmtPdf(flow.totalOut)} | Profit: ${fmtPdf(flow.profit)}`, 14, startY);
      (doc as any).autoTable({
        startY: startY + 4,
        head: [["Date", "Type", "Debit", "Credit", "Amount"]],
        body: flow.entries.map((e: any) => [e.date, e.transaction_type, e.debit_account, e.credit_account, fmtPdf(Number(e.amount))]),
        theme: "grid",
        headStyles: { fillColor: [41, 128, 185] },
        styles: { fontSize: 7 },
      });
    });

    doc.save("partner-capital-summary.pdf");
    toast.success("PDF exported");
  };

  const contribRows = contributions.map((c: any) => ({
    ...c,
    partnerName: getName(c.partner_id, partners),
    projectName: getName(c.project_id, projects),
    amountDisplay: fmt(Number(c.amount)),
    interestDisplay: Number(c.interest_rate) > 0 ? `${c.interest_rate}%/mo` : "—",
  }));

  const withdrawalRows = withdrawals.map((w: any) => ({
    ...w,
    partnerName: getName(w.partner_id, partners),
    projectName: getName(w.project_id, projects),
    amountDisplay: fmt(Number(w.amount)),
  }));

  const returnRows = returns.map((r: any) => ({
    ...r,
    partnerName: getName(r.partner_id, partners),
    projectName: getName(r.project_id, projects),
    amountDisplay: fmt(Number(r.amount)),
  }));

  const summaryRows = partnerSummaries.map(p => ({
    ...p,
    investedDisplay: fmt(p.totalInvested),
    directCapitalDisplay: fmt(p.directCapitalContributed),
    borrowedDisplay: fmt(p.totalBorrowed),
    expensesDisplay: fmt(p.totalExpensesPaid),
    repaidDisplay: fmt(p.totalRepaid),
    transfersInDisplay: fmt(p.transfersReceived),
    transfersOutDisplay: fmt(p.transfersSent),
    clientReceivedDisplay: fmt(p.totalClientReceived),
    moneyInDisplay: fmt(p.totalMoneyIn),
    moneyOutDisplay: fmt(p.totalMoneyOut),
    holdingDisplay: fmt(p.netHolding),
    withdrawnDisplay: fmt(p.totalWithdrawn),
    returnedDisplay: fmt(p.totalReturned),
    interestDisplay: fmt(p.totalInterestCost),
    profitDisplay: fmt(p.totalProfitEarned),
    balanceDisplay: fmt(p.currentBalance),
  }));

  const txTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      "Capital Contribution": "bg-primary/10 text-primary",
      "Client Payment": "bg-primary/10 text-primary",
      "Client Bill": "bg-primary/10 text-primary",
      "Retention Release": "bg-primary/10 text-primary",
      "Fund Allocation": "bg-accent/50 text-accent-foreground",
      "Expense": "bg-destructive/10 text-destructive",
      "Vendor Payment": "bg-destructive/10 text-destructive",
      "Borrowing Interest": "bg-destructive/10 text-destructive",
      "Capital Withdrawal": "bg-destructive/10 text-destructive",
      "Capital Return": "bg-muted text-muted-foreground",
      "Profit Distribution": "bg-primary/20 text-primary",
    };
    return colors[type] || "bg-muted text-muted-foreground";
  };

  if (loading) return <p className="text-center text-muted-foreground py-8">Loading...</p>;

  return (
    <div className="space-y-6">
      <PageHeader title="Partner Capital" description="Track partner investments, withdrawals, interest & profit distribution">
        {canAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportSummaryPDF}>
              <FileDown className="w-4 h-4 mr-1" /> Export PDF
            </Button>
            {/* Add Contribution Dialog */}
            <Dialog open={contribOpen} onOpenChange={setContribOpen}>
              <DialogTrigger asChild>
                <Button><ArrowDownLeft className="w-4 h-4 mr-1" /> Add Contribution</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle>Record Capital Contribution</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label>Partner *</Label>
                    <Select value={cPartnerId} onValueChange={setCPartnerId}>
                      <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                      <SelectContent>{partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Project</Label>
                    <Select value={cProjectId} onValueChange={setCProjectId}>
                      <SelectTrigger><SelectValue placeholder="Select project (optional)" /></SelectTrigger>
                      <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Amount *</Label>
                      <Input type="number" placeholder="500000" value={cAmount} onChange={e => setCAmount(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date *</Label>
                      <Input type="date" value={cDate} onChange={e => setCDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Source of Money</Label>
                      <Select value={cSource} onValueChange={setCSource}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{SOURCES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Interest Rate (%/mo)</Label>
                      <Input type="number" placeholder="2" value={cInterestRate} onChange={e => setCInterestRate(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Notes</Label>
                    <Textarea placeholder="Additional details..." value={cNotes} onChange={e => setCNotes(e.target.value)} />
                  </div>
                  <Button className="w-full" onClick={handleContribution}>Record Contribution</Button>
                </div>
              </DialogContent>
            </Dialog>

            {/* Withdraw Dialog */}
            <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
              <DialogTrigger asChild>
                <Button variant="outline"><ArrowUpRight className="w-4 h-4 mr-1" /> Withdraw</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle>Record Capital Withdrawal</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label>Partner *</Label>
                    <Select value={wPartnerId} onValueChange={setWPartnerId}>
                      <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                      <SelectContent>{partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Project</Label>
                    <Select value={wProjectId} onValueChange={setWProjectId}>
                      <SelectTrigger><SelectValue placeholder="Select project (optional)" /></SelectTrigger>
                      <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Amount *</Label>
                      <Input type="number" placeholder="100000" value={wAmount} onChange={e => setWAmount(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date *</Label>
                      <Input type="date" value={wDate} onChange={e => setWDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Notes</Label>
                    <Textarea placeholder="Reason for withdrawal..." value={wNotes} onChange={e => setWNotes(e.target.value)} />
                  </div>
                  <Button className="w-full" onClick={handleWithdrawal}>Record Withdrawal</Button>
                </div>
              </DialogContent>
            </Dialog>

            {/* Return Capital Dialog */}
            <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
              <DialogTrigger asChild>
                <Button variant="outline"><RotateCcw className="w-4 h-4 mr-1" /> Return Capital</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle>Return Capital to Partner</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label>Partner *</Label>
                    <Select value={rPartnerId} onValueChange={setRPartnerId}>
                      <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                      <SelectContent>{partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Project</Label>
                    <Select value={rProjectId} onValueChange={setRProjectId}>
                      <SelectTrigger><SelectValue placeholder="Select project (optional)" /></SelectTrigger>
                      <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Amount *</Label>
                      <Input type="number" placeholder="200000" value={rAmount} onChange={e => setRAmount(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date *</Label>
                      <Input type="date" value={rDate} onChange={e => setRDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Notes</Label>
                    <Textarea placeholder="Details..." value={rNotes} onChange={e => setRNotes(e.target.value)} />
                  </div>
                  <Button className="w-full" onClick={handleReturn}>Return Capital</Button>
                </div>
              </DialogContent>
            </Dialog>

            {/* Distribute Profit Dialog */}
            <Dialog open={distributeOpen} onOpenChange={setDistributeOpen}>
              <DialogTrigger asChild>
                <Button variant="secondary"><Banknote className="w-4 h-4 mr-1" /> Distribute Profit</Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle>Distribute Project Profit</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label>Select Project</Label>
                    <Select value={distProjectId} onValueChange={setDistProjectId}>
                      <SelectTrigger><SelectValue placeholder="Choose project" /></SelectTrigger>
                      <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>

                  {distCalc && (
                    <div className="space-y-3">
                      <div className="bg-muted/50 p-3 rounded-lg space-y-1 text-sm">
                        <div className="flex justify-between"><span>Project Revenue</span><span className="font-medium text-primary">{fmt(projectProfits[distProjectId]?.revenue || 0)}</span></div>
                        <div className="flex justify-between"><span>Project Costs</span><span className="font-medium text-destructive">- {fmt(projectProfits[distProjectId]?.costs || 0)}</span></div>
                        <div className="flex justify-between border-t border-border pt-1"><span className="font-semibold">Total Profit</span><span className="font-bold">{fmt(distCalc.totalProfit)}</span></div>
                        {distCalc.alreadyDistributed > 0 && (
                          <div className="flex justify-between"><span>Already Distributed</span><span className="text-muted-foreground">- {fmt(distCalc.alreadyDistributed)}</span></div>
                        )}
                        <div className="flex justify-between border-t border-border pt-1"><span className="font-semibold">Remaining to Distribute</span><span className="font-bold text-primary">{fmt(distCalc.remainingProfit)}</span></div>
                      </div>

                      {distCalc.shares.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No profit shares defined for this project. Set them up in Profit Sharing page.</p>
                      ) : (
                        <div className="space-y-2">
                          <Label>Distribution Breakdown</Label>
                          {distCalc.shares.map(s => (
                            <div key={s.partnerId} className="flex items-center justify-between p-2 bg-muted/30 rounded-lg text-sm">
                              <div>
                                <span className="font-medium">{s.partnerName}</span>
                                <span className="text-muted-foreground ml-1">({s.percent}%)</span>
                              </div>
                              <div className="text-right">
                                <span className="font-semibold text-primary">{fmt(s.amount)}</span>
                                {s.alreadyReceived > 0 && (
                                  <span className="text-xs text-muted-foreground block">Already received: {fmt(s.alreadyReceived)}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <Button
                        className="w-full"
                        onClick={handleDistributeProfit}
                        disabled={distCalc.remainingProfit <= 0 || distCalc.shares.length === 0}
                      >
                        Distribute {fmt(Math.max(0, distCalc.remainingProfit))}
                      </Button>
                    </div>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </PageHeader>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard title="Per-Capital Invested" value={fmt(totalCapital)} icon={Wallet} />
        <StatCard title="Total Withdrawn" value={fmt(totalWithdrawnAll)} icon={ArrowUpRight} />
        <StatCard title="Capital Balance" value={fmt(totalBalance)} icon={Landmark} />
        <StatCard title="Net Holding" value={fmt(totalNetHolding)} icon={DollarSign} />
        <StatCard title="Interest Cost" value={fmt(totalInterest)} icon={TrendingUp} />
      </div>

      {/* Partner Financial Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4" /> Partner Financial Summary</CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Per-capital invested = direct capital + expenses + rentals + contract payments + loan repayments paid by each partner.
          </p>
        </CardHeader>
        <CardContent>
          {summaryRows.length === 0 ? (
            <p className="text-center text-muted-foreground py-4">No partners found. Add partners in Profit Sharing first.</p>
          ) : (
            <div className="space-y-6">
              {partnerSummaries.map(row => (
                <Card key={row.id} className="border">
                  <CardContent className="p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <button className="text-primary hover:underline cursor-pointer font-semibold text-base" onClick={() => navigate(`/partner-capital/${row.id}`)}>
                        {row.name}
                      </button>
                      <Badge variant={row.netHolding >= 0 ? "default" : "destructive"} className="text-sm px-3 py-1">
                        Net Holding: {fmt(row.netHolding)}
                      </Badge>
                    </div>

                    {/* Money IN */}
                    <div>
                      <p className="text-xs font-semibold text-primary uppercase tracking-wider mb-2 flex items-center gap-1">
                        <ArrowDownLeft className="w-3 h-3" /> Money Received (In)
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        {row.directCapitalContributed > 0 && (
                          <div className="bg-primary/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Direct Capital</p>
                            <p className="font-bold text-primary">{fmt(row.directCapitalContributed)}</p>
                          </div>
                        )}
                        {row.grossBorrowed > 0 && (
                          <div className="bg-primary/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Borrowed (Gross)</p>
                            <p className="font-bold text-primary">{fmt(row.grossBorrowed)}</p>
                            {row.totalCharges > 0 && <p className="text-[10px] text-destructive">- {fmt(row.totalCharges)} charges</p>}
                            <p className="text-[10px] text-muted-foreground">Net: {fmt(row.netBorrowed)}</p>
                          </div>
                        )}
                        {row.transfersReceived > 0 && (
                          <div className="bg-primary/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Transfers In</p>
                            <p className="font-bold text-primary">{fmt(row.transfersReceived)}</p>
                          </div>
                        )}
                        {row.totalClientReceived > 0 && (
                          <div className="bg-primary/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Client Payments Rcvd</p>
                            <p className="font-bold text-primary">{fmt(row.totalClientReceived)}</p>
                          </div>
                        )}
                        {row.totalMoneyIn === 0 && (
                          <p className="text-muted-foreground col-span-4 text-center py-1">No money received</p>
                        )}
                      </div>
                      <p className="text-xs font-medium text-right mt-1">Total In: {fmt(row.totalMoneyIn)}</p>
                    </div>

                    <div className="rounded-lg bg-muted/50 p-3 text-sm flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">Per-capital actual invested</span>
                      <span className="font-bold text-primary">{fmt(row.totalInvested)}</span>
                    </div>

                    {/* Money OUT */}
                    <div>
                      <p className="text-xs font-semibold text-destructive uppercase tracking-wider mb-2 flex items-center gap-1">
                        <ArrowUpRight className="w-3 h-3" /> Money Spent (Out)
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        {row.totalExpensesPaid > 0 && (
                          <div className="bg-destructive/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Expenses Paid</p>
                            <p className="font-bold text-destructive">{fmt(row.totalExpensesPaid)}</p>
                          </div>
                        )}
                        {row.totalRepaid > 0 && (
                          <div className="bg-destructive/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Loans Repaid</p>
                            <p className="font-bold text-destructive">{fmt(row.totalRepaid)}</p>
                          </div>
                        )}
                        {row.totalRentalPaid > 0 && (
                          <div className="bg-destructive/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Rentals Paid</p>
                            <p className="font-bold text-destructive">{fmt(row.totalRentalPaid)}</p>
                          </div>
                        )}
                        {row.totalContractPaid > 0 && (
                          <div className="bg-destructive/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Contract Payments</p>
                            <p className="font-bold text-destructive">{fmt(row.totalContractPaid)}</p>
                          </div>
                        )}
                        {row.transfersSent > 0 && (
                          <div className="bg-destructive/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Transfers Out</p>
                            <p className="font-bold text-destructive">{fmt(row.transfersSent)}</p>
                          </div>
                        )}
                        {row.totalWithdrawn > 0 && (
                          <div className="bg-destructive/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Capital Withdrawn</p>
                            <p className="font-bold text-destructive">{fmt(row.totalWithdrawn)}</p>
                          </div>
                        )}
                        {row.totalReturned > 0 && (
                          <div className="bg-destructive/5 rounded-lg p-2 text-center">
                            <p className="text-muted-foreground">Capital Returned</p>
                            <p className="font-bold text-destructive">{fmt(row.totalReturned)}</p>
                          </div>
                        )}
                        {row.totalMoneyOut === 0 && (
                          <p className="text-muted-foreground col-span-4 text-center py-1">No money spent</p>
                        )}
                      </div>
                      <p className="text-xs font-medium text-right mt-1">Total Out: {fmt(row.totalMoneyOut)}</p>
                    </div>

                    {/* Additional info */}
                    {(row.totalProfitEarned > 0 || row.totalInterestCost > 0) && (
                      <div className="flex gap-4 text-xs border-t border-border pt-2">
                        {row.totalProfitEarned > 0 && (
                          <span className="text-primary">Profit Earned: {fmt(row.totalProfitEarned)}</span>
                        )}
                        {row.totalInterestCost > 0 && (
                          <span className="text-destructive">Interest Cost: {fmt(row.totalInterestCost)}</span>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs: Transactions + Money Flow */}
      <Tabs defaultValue="contributions">
        <TabsList className="flex-wrap">
          <TabsTrigger value="contributions">Contributions ({contributions.length})</TabsTrigger>
          <TabsTrigger value="withdrawals">Withdrawals ({withdrawals.length})</TabsTrigger>
          <TabsTrigger value="returns">Returns ({returns.length})</TabsTrigger>
          <TabsTrigger value="moneyflow">Money Flow</TabsTrigger>
        </TabsList>

        <TabsContent value="contributions" className="mt-4">
          <DataTable
            title="Capital Contributions"
            columns={[
              { key: "date", label: "Date" },
              { key: "partnerName", label: "Partner" },
              { key: "projectName", label: "Project" },
              { key: "amountDisplay", label: "Amount" },
              { key: "source", label: "Source" },
              { key: "interestDisplay", label: "Interest Rate" },
              { key: "notes", label: "Notes" },
            ]}
            data={contribRows}
          />
        </TabsContent>

        <TabsContent value="withdrawals" className="mt-4">
          <DataTable
            title="Capital Withdrawals"
            columns={[
              { key: "date", label: "Date" },
              { key: "partnerName", label: "Partner" },
              { key: "projectName", label: "Project" },
              { key: "amountDisplay", label: "Amount" },
              { key: "notes", label: "Notes" },
            ]}
            data={withdrawalRows}
          />
        </TabsContent>

        <TabsContent value="returns" className="mt-4">
          <DataTable
            title="Capital Returns"
            columns={[
              { key: "date", label: "Date" },
              { key: "partnerName", label: "Partner" },
              { key: "projectName", label: "Project" },
              { key: "amountDisplay", label: "Amount" },
              { key: "notes", label: "Notes" },
            ]}
            data={returnRows}
          />
        </TabsContent>

        {/* Money Flow Tab */}
        <TabsContent value="moneyflow" className="mt-4 space-y-4">
          {moneyFlow.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No financial transactions recorded yet.</p>
          ) : moneyFlow.map(flow => (
            <Card key={flow.projectId}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold">{flow.projectName}</CardTitle>
                  <div className="flex gap-3 text-xs">
                    <span className="text-primary font-medium">In: {fmt(flow.totalIn)}</span>
                    <span className="text-destructive font-medium">Out: {fmt(flow.totalOut)}</span>
                    <span className={`font-bold ${flow.profit >= 0 ? "text-primary" : "text-destructive"}`}>
                      Profit: {fmt(flow.profit)}
                    </span>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {flow.entries.map((e: any, i: number) => (
                    <div key={e.id || i} className="flex items-center gap-2 text-xs py-1.5 border-b border-border/30 last:border-0">
                      <span className="text-muted-foreground w-20 shrink-0">{e.date}</span>
                      <Badge variant="outline" className={`text-[10px] px-1.5 py-0 shrink-0 ${txTypeColor(e.transaction_type)}`}>
                        {e.transaction_type}
                      </Badge>
                      <div className="flex items-center gap-1 min-w-0 flex-1">
                        <span className="truncate text-muted-foreground">{e.debit_account}</span>
                        <ArrowRight className="w-3 h-3 shrink-0 text-muted-foreground" />
                        <span className="truncate text-muted-foreground">{e.credit_account}</span>
                      </div>
                      <span className="font-semibold shrink-0">{fmt(Number(e.amount))}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
