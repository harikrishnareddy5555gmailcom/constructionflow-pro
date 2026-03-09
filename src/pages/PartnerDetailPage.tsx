import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Wallet, ArrowUpRight, ArrowDownLeft, TrendingUp, RotateCcw, Banknote, ArrowRight, FileDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from "recharts";
import jsPDF from "jspdf";
import "jspdf-autotable";
import { toast } from "sonner";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const fmtPdf = (n: number) => "Rs " + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function PartnerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [partner, setPartner] = useState<any>(null);
  const [contributions, setContributions] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [profitShares, setProfitShares] = useState<any[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    const fetch = async () => {
      setLoading(true);
      const [{ data: p }, { data: cont }, { data: wd }, { data: ret }, { data: ps }, { data: le }, { data: proj }] = await Promise.all([
        supabase.from("partners").select("*").eq("id", id).maybeSingle(),
        supabase.from("capital_contributions" as any).select("*").eq("partner_id", id).order("date"),
        supabase.from("capital_withdrawals" as any).select("*").eq("partner_id", id).order("date"),
        supabase.from("capital_returns" as any).select("*").eq("partner_id", id).order("date"),
        supabase.from("profit_shares").select("*").eq("partner_id", id),
        supabase.from("ledger_entries").select("*").order("date"),
        supabase.from("projects").select("*"),
      ]);
      setPartner(p);
      setContributions(cont || []);
      setWithdrawals(wd || []);
      setReturns(ret || []);
      setProfitShares(ps || []);
      setLedgerEntries(le || []);
      setProjects(proj || []);
      setLoading(false);
    };
    fetch();
  }, [id]);

  const getName = (pid: string) => projects.find(p => p.id === pid)?.name || "—";

  // Calculations
  const totalInvested = contributions.reduce((s, c) => s + Number(c.amount || 0), 0);
  const totalWithdrawn = withdrawals.reduce((s, w) => s + Number(w.amount || 0), 0);
  const totalReturned = returns.reduce((s, r) => s + Number(r.amount || 0), 0);

  // Interest breakdown
  const interestBreakdown = useMemo(() => {
    return contributions
      .filter(c => Number(c.interest_rate) > 0)
      .map(c => {
        const rate = Number(c.interest_rate) / 100;
        const amount = Number(c.amount);
        const startDate = new Date(c.date);
        const now = new Date();
        const days = Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
        const monthlyInterest = amount * rate;
        const dailyInterest = monthlyInterest / 30;
        const totalInterest = Math.round(dailyInterest * days);
        return {
          date: c.date,
          source: c.source,
          principal: amount,
          rate: c.interest_rate,
          days,
          monthlyInterest: Math.round(monthlyInterest),
          totalInterest,
          projectName: getName(c.project_id),
        };
      });
  }, [contributions, projects]);

  const totalInterestCost = interestBreakdown.reduce((s, i) => s + i.totalInterest, 0);

  // Profit earned (from distributions in ledger)
  const totalProfitEarned = useMemo(() => {
    if (!partner) return 0;
    return ledgerEntries
      .filter(e => e.transaction_type === "Profit Distribution" && e.description?.includes(partner.name))
      .reduce((s, e) => s + Number(e.amount || 0), 0);
  }, [ledgerEntries, partner]);

  const currentBalance = totalInvested - totalWithdrawn - totalReturned;

  // Balance timeline chart data
  const balanceTimeline = useMemo(() => {
    const events: { date: string; type: string; amount: number }[] = [];
    contributions.forEach(c => events.push({ date: c.date, type: "contribution", amount: Number(c.amount) }));
    withdrawals.forEach(w => events.push({ date: w.date, type: "withdrawal", amount: -Number(w.amount) }));
    returns.forEach(r => events.push({ date: r.date, type: "return", amount: -Number(r.amount) }));
    events.sort((a, b) => a.date.localeCompare(b.date));

    let runningBalance = 0;
    return events.map(e => {
      runningBalance += e.amount;
      return { date: e.date, balance: runningBalance, type: e.type };
    });
  }, [contributions, withdrawals, returns]);

  // All transactions (combined timeline)
  const allTransactions = useMemo(() => {
    const txns: any[] = [];
    contributions.forEach(c => txns.push({
      date: c.date, type: "Contribution", amount: Number(c.amount),
      detail: `${c.source} → ${getName(c.project_id)}`,
      direction: "in",
    }));
    withdrawals.forEach(w => txns.push({
      date: w.date, type: "Withdrawal", amount: Number(w.amount),
      detail: getName(w.project_id),
      direction: "out",
    }));
    returns.forEach(r => txns.push({
      date: r.date, type: "Capital Return", amount: Number(r.amount),
      detail: getName(r.project_id),
      direction: "out",
    }));
    // Profit distributions
    if (partner) {
      ledgerEntries
        .filter(e => e.transaction_type === "Profit Distribution" && e.description?.includes(partner.name))
        .forEach(e => txns.push({
          date: e.date, type: "Profit Distribution", amount: Number(e.amount),
          detail: getName(e.project_id),
          direction: "in",
        }));
    }
    return txns.sort((a, b) => b.date.localeCompare(a.date));
  }, [contributions, withdrawals, returns, ledgerEntries, partner, projects]);

  // Profit shares by project
  const projectShares = useMemo(() => {
    return profitShares.map(ps => ({
      projectName: getName(ps.project_id),
      percent: Number(ps.share_percent),
      projectId: ps.project_id,
    }));
  }, [profitShares, projects]);

  const exportPartnerPDF = () => {
    if (!partner) return;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`Partner Statement: ${partner.name}`, 14, 20);
    doc.setFontSize(10);
    doc.text(`Email: ${partner.email || "—"} | Phone: ${partner.phone || "—"}`, 14, 28);
    doc.text(`Generated: ${new Date().toLocaleDateString("en-IN")}`, 14, 34);

    // Summary
    (doc as any).autoTable({
      startY: 42,
      head: [["Category", "Amount"]],
      body: [
        ["Total Invested", fmtPdf(totalInvested)],
        ["Total Withdrawn", fmtPdf(totalWithdrawn)],
        ["Total Returned", fmtPdf(totalReturned)],
        ["Interest Cost (Accrued)", fmtPdf(totalInterestCost)],
        ["Profit Earned", fmtPdf(totalProfitEarned)],
        ["Current Balance", fmtPdf(currentBalance)],
      ],
      theme: "grid",
      headStyles: { fillColor: [41, 128, 185] },
    });

    // Contributions
    if (contributions.length > 0) {
      const lastY = (doc as any).lastAutoTable.finalY + 10;
      doc.setFontSize(12);
      doc.text("Capital Contributions", 14, lastY);
      (doc as any).autoTable({
        startY: lastY + 4,
        head: [["Date", "Project", "Amount", "Source", "Interest Rate"]],
        body: contributions.map(c => [
          c.date, getName(c.project_id), fmtPdf(Number(c.amount)),
          c.source, Number(c.interest_rate) > 0 ? `${c.interest_rate}%/mo` : "—",
        ]),
        theme: "grid",
        headStyles: { fillColor: [46, 204, 113] },
      });
    }

    // Withdrawals
    if (withdrawals.length > 0) {
      const lastY = (doc as any).lastAutoTable.finalY + 10;
      doc.setFontSize(12);
      doc.text("Capital Withdrawals", 14, lastY);
      (doc as any).autoTable({
        startY: lastY + 4,
        head: [["Date", "Project", "Amount", "Notes"]],
        body: withdrawals.map(w => [w.date, getName(w.project_id), fmtPdf(Number(w.amount)), w.notes || "—"]),
        theme: "grid",
        headStyles: { fillColor: [231, 76, 60] },
      });
    }

    // Returns
    if (returns.length > 0) {
      const lastY = (doc as any).lastAutoTable.finalY + 10;
      doc.setFontSize(12);
      doc.text("Capital Returns", 14, lastY);
      (doc as any).autoTable({
        startY: lastY + 4,
        head: [["Date", "Project", "Amount", "Notes"]],
        body: returns.map(r => [r.date, getName(r.project_id), fmtPdf(Number(r.amount)), r.notes || "—"]),
        theme: "grid",
        headStyles: { fillColor: [155, 89, 182] },
      });
    }

    // Interest breakdown
    if (interestBreakdown.length > 0) {
      const lastY = (doc as any).lastAutoTable.finalY + 10;
      doc.setFontSize(12);
      doc.text("Interest Breakdown", 14, lastY);
      (doc as any).autoTable({
        startY: lastY + 4,
        head: [["Date", "Principal", "Rate (%/mo)", "Days", "Monthly Interest", "Total Interest"]],
        body: interestBreakdown.map(i => [
          i.date, fmtPdf(i.principal), `${i.rate}%`, i.days,
          fmtPdf(i.monthlyInterest), fmtPdf(i.totalInterest),
        ]),
        theme: "grid",
        headStyles: { fillColor: [243, 156, 18] },
      });
    }

    doc.save(`${partner.name}-statement.pdf`);
    toast.success("PDF exported");
  };

  if (loading) return <p className="text-center text-muted-foreground py-8">Loading...</p>;
  if (!partner) return <p className="text-center text-muted-foreground py-8">Partner not found.</p>;

  const txColor = (type: string) => {
    const c: Record<string, string> = {
      "Contribution": "bg-primary/10 text-primary",
      "Withdrawal": "bg-destructive/10 text-destructive",
      "Capital Return": "bg-muted text-muted-foreground",
      "Profit Distribution": "bg-primary/20 text-primary",
    };
    return c[type] || "bg-muted text-muted-foreground";
  };

  return (
    <div className="space-y-6">
      <PageHeader title={partner.name} description={`${partner.email || ""} ${partner.phone ? `• ${partner.phone}` : ""}`}>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate("/partner-capital")}>
            <ArrowLeft className="w-4 h-4 mr-1" /> Back
          </Button>
          <Button variant="outline" size="sm" onClick={exportPartnerPDF}>
            <FileDown className="w-4 h-4 mr-1" /> Export PDF
          </Button>
        </div>
      </PageHeader>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard title="Invested" value={fmt(totalInvested)} icon={ArrowDownLeft} variant="primary" />
        <StatCard title="Withdrawn" value={fmt(totalWithdrawn)} icon={ArrowUpRight} />
        <StatCard title="Returned" value={fmt(totalReturned)} icon={RotateCcw} />
        <StatCard title="Interest Cost" value={fmt(totalInterestCost)} icon={TrendingUp} variant="warning" />
        <StatCard title="Profit Earned" value={fmt(totalProfitEarned)} icon={Banknote} variant="success" />
        <StatCard title="Balance" value={fmt(currentBalance)} icon={Wallet} variant="primary" />
      </div>

      {/* Profit Shares */}
      {projectShares.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Profit Share Allocation</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {projectShares.map((ps, i) => (
                <Badge key={i} variant="outline" className="text-xs px-3 py-1">
                  {ps.projectName}: <span className="font-bold ml-1">{ps.percent}%</span>
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Balance Timeline Chart */}
      {balanceTimeline.length > 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Balance Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={balanceTimeline}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} className="text-muted-foreground" />
                  <YAxis tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 10 }} className="text-muted-foreground" />
                  <Tooltip formatter={(v: number) => fmt(v)} labelFormatter={(l) => `Date: ${l}`} />
                  <Area type="monotone" dataKey="balance" className="fill-primary/20 stroke-primary" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tabs: Transactions, Interest Breakdown */}
      <Tabs defaultValue="transactions">
        <TabsList>
          <TabsTrigger value="transactions">All Transactions ({allTransactions.length})</TabsTrigger>
          <TabsTrigger value="interest">Interest Breakdown ({interestBreakdown.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="transactions" className="mt-4">
          <Card>
            <CardContent className="p-0">
              {allTransactions.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No transactions yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {allTransactions.map((tx, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3">
                      <div className={`p-1.5 rounded-lg ${tx.direction === "in" ? "bg-primary/10" : "bg-destructive/10"}`}>
                        {tx.direction === "in" ? <ArrowDownLeft className="w-4 h-4 text-primary" /> : <ArrowUpRight className="w-4 h-4 text-destructive" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${txColor(tx.type)}`}>{tx.type}</Badge>
                          <span className="text-xs text-muted-foreground">{tx.date}</span>
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">{tx.detail}</p>
                      </div>
                      <span className={`text-sm font-semibold ${tx.direction === "in" ? "text-primary" : "text-destructive"}`}>
                        {tx.direction === "in" ? "+" : "-"}{fmt(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="interest" className="mt-4">
          <Card>
            <CardContent className="pt-4">
              {interestBreakdown.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No interest-bearing contributions.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th className="py-2 pr-3 font-medium text-muted-foreground">Date</th>
                        <th className="py-2 pr-3 font-medium text-muted-foreground">Project</th>
                        <th className="py-2 pr-3 font-medium text-muted-foreground text-right">Principal</th>
                        <th className="py-2 pr-3 font-medium text-muted-foreground text-right">Rate</th>
                        <th className="py-2 pr-3 font-medium text-muted-foreground text-right">Days</th>
                        <th className="py-2 pr-3 font-medium text-muted-foreground text-right">Monthly Int.</th>
                        <th className="py-2 font-medium text-muted-foreground text-right">Total Interest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {interestBreakdown.map((item, i) => (
                        <tr key={i} className="border-b border-border/50">
                          <td className="py-2 pr-3">{item.date}</td>
                          <td className="py-2 pr-3">{item.projectName}</td>
                          <td className="py-2 pr-3 text-right">{fmt(item.principal)}</td>
                          <td className="py-2 pr-3 text-right">{item.rate}%/mo</td>
                          <td className="py-2 pr-3 text-right">{item.days}</td>
                          <td className="py-2 pr-3 text-right text-muted-foreground">{fmt(item.monthlyInterest)}</td>
                          <td className="py-2 text-right font-semibold text-destructive">{fmt(item.totalInterest)}</td>
                        </tr>
                      ))}
                      <tr className="font-semibold">
                        <td colSpan={6} className="py-2 pr-3 text-right">Total Interest Cost:</td>
                        <td className="py-2 text-right text-destructive">{fmt(totalInterestCost)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}