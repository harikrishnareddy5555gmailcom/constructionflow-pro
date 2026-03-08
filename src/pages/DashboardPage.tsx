import { useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Separator } from "@/components/ui/separator";
import {
  FolderKanban, Receipt, Landmark, CreditCard,
  TrendingUp, TrendingDown, AlertCircle, Wallet,
  ArrowDownRight, ArrowUpRight, IndianRupee, PiggyBank,
  Calculator, Banknote
} from "lucide-react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend
} from "recharts";
import { supabase } from "@/integrations/supabase/client";

const projectStatusColors: Record<string, string> = {
  "In Progress": "hsl(200, 80%, 45%)",
  "Completed": "hsl(142, 72%, 35%)",
  "On Hold": "hsl(45, 93%, 47%)",
  "Not Started": "hsl(215, 10%, 45%)",
};

const projectColumns = [
  { key: "name", label: "Project" },
  { key: "client", label: "Client" },
  { key: "contractDisplay", label: "Contract Value" },
  { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status || "Not Started"} /> },
];

const fmt = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function DashboardPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [statusData, setStatusData] = useState<{ name: string; value: number; color: string }[]>([]);
  const [totals, setTotals] = useState({
    // INVESTED (Money Going Out)
    expenses: 0,
    vendorPayments: 0,
    borrowingCharges: 0, // processing + bank + penalty
    interestAccrued: 0,
    // RECEIVED (Money Coming In from Clients)
    clientPayments: 0,
    retentionReleased: 0,
    // BORROWING TRACKING
    totalBorrowed: 0,
    totalRepaid: 0,
    // BILLING
    totalBilled: 0, // total bill amount (payable + retention)
    retentionHeld: 0,
  });

  useEffect(() => {
    const fetchAll = async () => {
      const [{ data: proj }, { data: ledger }] = await Promise.all([
        supabase.from("projects").select("*").order("created_at", { ascending: false }),
        supabase.from("ledger_entries").select("transaction_type, debit_account, credit_account, amount"),
      ]);

      const projectRows = (proj || []).map(p => ({
        ...p,
        contractDisplay: fmt(p.contract_value || 0),
      }));
      setProjects(projectRows);

      // Status breakdown
      const statusCount: Record<string, number> = {};
      (proj || []).forEach(p => {
        const s = p.status || "Not Started";
        statusCount[s] = (statusCount[s] || 0) + 1;
      });
      setStatusData(Object.entries(statusCount).map(([name, value]) => ({
        name, value, color: projectStatusColors[name] || "hsl(215, 10%, 45%)",
      })));

      // Calculate all totals from ledger
      const t = {
        expenses: 0, vendorPayments: 0, borrowingCharges: 0, interestAccrued: 0,
        clientPayments: 0, retentionReleased: 0,
        totalBorrowed: 0, totalRepaid: 0,
        totalBilled: 0, retentionHeld: 0,
      };

      (ledger || []).forEach(e => {
        const amt = e.amount || 0;
        switch (e.transaction_type) {
          case "Expense":
            t.expenses += amt;
            break;
          case "Vendor Payment":
            t.vendorPayments += amt;
            break;
          case "Borrowing":
          case "Credit Card Withdrawal":
            if (e.debit_account === "Cash Account") {
              t.totalBorrowed += amt;
            } else {
              // Processing fee, bank charges, penalty = borrowing charges
              t.borrowingCharges += amt;
            }
            break;
          case "Borrowing Interest":
            t.interestAccrued += amt;
            break;
          case "Borrowing Repayment":
            t.totalRepaid += amt;
            break;
          case "Client Bill":
            t.totalBilled += amt;
            break;
          case "Client Payment":
            t.clientPayments += amt;
            break;
          case "Retention Deduction":
            t.retentionHeld += amt;
            t.totalBilled += amt;
            break;
          case "Retention Release":
            t.retentionReleased += amt;
            break;
        }
      });
      setTotals(t);
    };
    fetchAll();
  }, []);

  // ─── CORE PROFIT CALCULATION ───────────────────────────────
  // Total Invested = all money spent on work + borrowing costs
  const totalInvested = totals.expenses + totals.vendorPayments + totals.borrowingCharges + totals.interestAccrued;
  // Total Received = money actually received from clients
  const totalReceived = totals.clientPayments + totals.retentionReleased;
  // Profit = what came back minus what went out
  const profit = totalReceived - totalInvested;
  const profitPercent = totalInvested > 0 ? ((profit / totalInvested) * 100).toFixed(1) : "0";

  // Outstanding debt
  const outstandingDebt = totals.totalBorrowed + totals.borrowingCharges + totals.interestAccrued - totals.totalRepaid;
  // Receivable from clients (billed but not paid)
  const receivableFromClients = totals.totalBilled - totals.clientPayments;
  // Cash position
  const cashInHand = totals.totalBorrowed - totals.totalRepaid - totals.expenses - totals.vendorPayments + totals.clientPayments + totals.retentionReleased;

  // Bar chart data for investment vs returns
  const investmentData = [
    { name: "Expenses", invested: totals.expenses, received: 0 },
    { name: "Vendor Pay", invested: totals.vendorPayments, received: 0 },
    { name: "Borrowing Charges", invested: totals.borrowingCharges, received: 0 },
    { name: "Interest", invested: totals.interestAccrued, received: 0 },
    { name: "Client Payments", invested: 0, received: totals.clientPayments },
    { name: "Retention Released", invested: 0, received: totals.retentionReleased },
  ].filter(d => d.invested > 0 || d.received > 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Complete financial overview — Invested vs Received" />

      {/* ─── PROFIT / LOSS HERO ──────────────────────────────── */}
      <Card className={profit >= 0 ? "bg-success/5 border-success/20" : "bg-destructive/5 border-destructive/20"}>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={`p-3 rounded-xl ${profit >= 0 ? "bg-success/10" : "bg-destructive/10"}`}>
                <PiggyBank className={`w-8 h-8 ${profit >= 0 ? "text-success" : "text-destructive"}`} />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">
                  {profit >= 0 ? "Net Profit" : "Net Loss"}
                </p>
                <p className={`text-2xl sm:text-3xl font-bold ${profit >= 0 ? "text-success" : "text-destructive"}`}>
                  {fmt(Math.abs(profit))}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {profitPercent}% {profit >= 0 ? "return" : "loss"} on total investment of {fmt(totalInvested)}
                </p>
              </div>
            </div>
            <div className="flex gap-6 text-sm">
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Total Invested</p>
                <p className="text-lg font-bold text-destructive">{fmt(totalInvested)}</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Total Received</p>
                <p className="text-lg font-bold text-success">{fmt(totalReceived)}</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ─── KPI CARDS ───────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard title="Total Projects" value={String(projects.length)} subtitle={`${statusData.find(s => s.name === "In Progress")?.value || 0} active`} icon={FolderKanban} variant="primary" />
        <StatCard title="Cash In Hand" value={fmt(cashInHand)} subtitle="Borrowings + Payments − Spent" icon={Wallet} variant="accent" />
        <StatCard title="Receivable" value={fmt(receivableFromClients)} subtitle="Billed but not received" icon={CreditCard} variant="warning" />
        <StatCard title="Outstanding Debt" value={fmt(outstandingDebt)} subtitle="Borrowed + Charges − Repaid" icon={AlertCircle} variant="warning" />
      </div>

      {/* ─── INVESTMENT BREAKDOWN ────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Total Invested breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2 text-destructive">
              <ArrowUpRight className="w-4 h-4" /> Total Invested (Money Going Out)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">Project Expenses</span>
                </div>
                <span className="font-semibold">{fmt(totals.expenses)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">Vendor Payments</span>
                </div>
                <span className="font-semibold">{fmt(totals.vendorPayments)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">Borrowing Charges</span>
                </div>
                <span className="font-semibold">{fmt(totals.borrowingCharges)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2">
                  <TrendingDown className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">Interest Accrued</span>
                </div>
                <span className="font-semibold">{fmt(totals.interestAccrued)}</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold px-3 text-destructive">
                <span>Total Invested</span>
                <span>{fmt(totalInvested)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Total Received breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2 text-success">
              <ArrowDownRight className="w-4 h-4" /> Total Received (Money Coming In)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">Client Payments Received</span>
                </div>
                <span className="font-semibold">{fmt(totals.clientPayments)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">Retention Released</span>
                </div>
                <span className="font-semibold">{fmt(totals.retentionReleased)}</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold px-3 text-success">
                <span>Total Received</span>
                <span>{fmt(totalReceived)}</span>
              </div>

              <Separator className="my-2" />

              {/* Additional info */}
              <div className="space-y-2 text-sm text-muted-foreground">
                <div className="flex justify-between items-center py-1.5 px-3 rounded bg-muted/30">
                  <span>Total Billed to Clients</span>
                  <span className="font-medium text-foreground">{fmt(totals.totalBilled)}</span>
                </div>
                <div className="flex justify-between items-center py-1.5 px-3 rounded bg-muted/30">
                  <span>Retention Still Held</span>
                  <span className="font-medium text-foreground">{fmt(totals.retentionHeld - totals.retentionReleased)}</span>
                </div>
                <div className="flex justify-between items-center py-1.5 px-3 rounded bg-muted/30">
                  <span>Pending from Clients</span>
                  <span className="font-medium text-foreground">{fmt(receivableFromClients)}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── BORROWING SUMMARY ───────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Landmark className="w-4 h-4" /> Borrowing Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div className="p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Total Borrowed</p>
              <p className="text-lg font-bold">{fmt(totals.totalBorrowed)}</p>
            </div>
            <div className="p-3 rounded-lg bg-warning/5">
              <p className="text-xs text-muted-foreground">Charges (Fee+Bank+Penalty)</p>
              <p className="text-lg font-bold text-warning">{fmt(totals.borrowingCharges)}</p>
            </div>
            <div className="p-3 rounded-lg bg-warning/5">
              <p className="text-xs text-muted-foreground">Interest Accrued</p>
              <p className="text-lg font-bold text-warning">{fmt(totals.interestAccrued)}</p>
            </div>
            <div className="p-3 rounded-lg bg-success/5">
              <p className="text-xs text-muted-foreground">Total Repaid</p>
              <p className="text-lg font-bold text-success">{fmt(totals.totalRepaid)}</p>
            </div>
            <div className="p-3 rounded-lg bg-destructive/5">
              <p className="text-xs text-muted-foreground">Outstanding Debt</p>
              <p className="text-lg font-bold text-destructive">{fmt(outstandingDebt)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ─── CHART + PROJECT STATUS ──────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Investment vs Returns</CardTitle>
          </CardHeader>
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
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Project Status</CardTitle>
          </CardHeader>
          <CardContent>
            {statusData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={statusData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={3} dataKey="value">
                      {statusData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {statusData.map((item) => (
                    <div key={item.name} className="flex items-center gap-2 text-xs">
                      <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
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

      <DataTable columns={projectColumns} data={projects.slice(0, 10)} title="Recent Projects" />
    </div>
  );
}
