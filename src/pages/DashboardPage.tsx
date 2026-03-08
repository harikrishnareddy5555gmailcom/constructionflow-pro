import { useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, StatusBadge } from "@/components/DataTable";
import {
  FolderKanban, Receipt, Landmark, CreditCard,
  TrendingUp, AlertCircle, Wallet
} from "lucide-react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer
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
  const [ledgerTotals, setLedgerTotals] = useState({
    revenue: 0, expenses: 0, borrowed: 0, repaid: 0,
    interest: 0, vendorPayments: 0, paymentsReceived: 0,
    retentionHeld: 0, retentionReleased: 0, charges: 0,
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
      const totals = {
        revenue: 0, expenses: 0, borrowed: 0, repaid: 0,
        interest: 0, vendorPayments: 0, paymentsReceived: 0,
        retentionHeld: 0, retentionReleased: 0, charges: 0,
      };
      (ledger || []).forEach(e => {
        const amt = e.amount || 0;
        switch (e.transaction_type) {
          case "Expense": totals.expenses += amt; break;
          case "Borrowing":
          case "Credit Card Withdrawal":
            if (e.debit_account === "Cash Account") totals.borrowed += amt;
            else totals.charges += amt; // processing/bank/penalty
            break;
          case "Borrowing Repayment": totals.repaid += amt; break;
          case "Borrowing Interest": totals.interest += amt; break;
          case "Client Bill": totals.revenue += amt; break;
          case "Client Payment": totals.paymentsReceived += amt; break;
          case "Retention Deduction": totals.retentionHeld += amt; totals.revenue += amt; break;
          case "Retention Release": totals.retentionReleased += amt; break;
          case "Vendor Payment": totals.vendorPayments += amt; break;
        }
      });
      setLedgerTotals(totals);
    };
    fetchAll();
  }, []);

  const cashInHand = ledgerTotals.borrowed - ledgerTotals.repaid - ledgerTotals.expenses - ledgerTotals.vendorPayments + ledgerTotals.paymentsReceived + ledgerTotals.retentionReleased;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="All figures calculated from ledger entries" />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Projects" value={String(projects.length)} subtitle={`${statusData.find(s => s.name === "In Progress")?.value || 0} active`} icon={FolderKanban} variant="primary" />
        <StatCard title="Total Expenses" value={fmt(ledgerTotals.expenses)} icon={Receipt} variant="warning" />
        <StatCard title="Payments Received" value={fmt(ledgerTotals.paymentsReceived)} icon={CreditCard} variant="success" />
        <StatCard title="Cash In Hand" value={fmt(cashInHand)} subtitle="From ledger" icon={Wallet} variant="accent" />
      </div>

      {/* Borrowing summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Borrowed" value={fmt(ledgerTotals.borrowed)} icon={Landmark} variant="accent" />
        <StatCard title="Total Repaid" value={fmt(ledgerTotals.repaid)} icon={TrendingUp} variant="success" />
        <StatCard title="Outstanding Debt" value={fmt(ledgerTotals.borrowed + ledgerTotals.charges + ledgerTotals.interest - ledgerTotals.repaid)} icon={AlertCircle} variant="warning" />
      </div>

      {/* Financial Summary + Status Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Financial Summary (from Ledger)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 rounded-lg bg-accent/5">
                <p className="text-xs text-muted-foreground">Revenue</p>
                <p className="text-lg font-bold">{fmt(ledgerTotals.revenue)}</p>
              </div>
              <div className="p-3 rounded-lg bg-warning/5">
                <p className="text-xs text-muted-foreground">Expenses</p>
                <p className="text-lg font-bold text-warning">{fmt(ledgerTotals.expenses)}</p>
              </div>
              <div className="p-3 rounded-lg bg-success/5">
                <p className="text-xs text-muted-foreground">Payments In</p>
                <p className="text-lg font-bold text-success">{fmt(ledgerTotals.paymentsReceived)}</p>
              </div>
              <div className="p-3 rounded-lg bg-primary/5">
                <p className="text-xs text-muted-foreground">Vendor Payments</p>
                <p className="text-lg font-bold text-primary">{fmt(ledgerTotals.vendorPayments)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center mt-3">
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Borrowed</p>
                <p className="text-lg font-bold">{fmt(ledgerTotals.borrowed)}</p>
              </div>
              <div className="p-3 rounded-lg bg-warning/5">
                <p className="text-xs text-muted-foreground">Charges + Interest</p>
                <p className="text-lg font-bold text-warning">{fmt(ledgerTotals.charges + ledgerTotals.interest)}</p>
              </div>
              <div className="p-3 rounded-lg bg-success/5">
                <p className="text-xs text-muted-foreground">Repaid</p>
                <p className="text-lg font-bold text-success">{fmt(ledgerTotals.repaid)}</p>
              </div>
              <div className="p-3 rounded-lg bg-accent/5">
                <p className="text-xs text-muted-foreground">Retention Held</p>
                <p className="text-lg font-bold">{fmt(ledgerTotals.retentionHeld - ledgerTotals.retentionReleased)}</p>
              </div>
            </div>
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
