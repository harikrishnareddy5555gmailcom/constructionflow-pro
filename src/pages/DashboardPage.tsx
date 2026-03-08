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
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell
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
  const [totalBorrowed, setTotalBorrowed] = useState(0);
  const [totalRepaid, setTotalRepaid] = useState(0);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [totalPayments, setTotalPayments] = useState(0);
  const [statusData, setStatusData] = useState<{ name: string; value: number; color: string }[]>([]);

  useEffect(() => {
    const fetchAll = async () => {
      const [{ data: proj }, { data: borr }, { data: rep }, { data: exp }, { data: pay }] = await Promise.all([
        supabase.from("projects").select("*").order("created_at", { ascending: false }),
        supabase.from("borrowings").select("borrowed_amount"),
        supabase.from("repayments").select("amount"),
        supabase.from("expenses").select("amount"),
        supabase.from("payments").select("amount, status"),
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

      setTotalBorrowed((borr || []).reduce((s, b) => s + (b.borrowed_amount || 0), 0));
      setTotalRepaid((rep || []).reduce((s, r) => s + (r.amount || 0), 0));
      setTotalExpenses((exp || []).reduce((s, e) => s + (e.amount || 0), 0));
      setTotalPayments((pay || []).filter(p => p.status === "Received").reduce((s, p) => s + (p.amount || 0), 0));
    };
    fetchAll();
  }, []);

  const cashInHand = totalBorrowed - totalRepaid - totalExpenses + totalPayments;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Overview of your construction business" />

      {/* KPI Cards - fixed grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Projects"
          value={String(projects.length)}
          subtitle={`${statusData.find(s => s.name === "In Progress")?.value || 0} active`}
          icon={FolderKanban}
          variant="primary"
        />
        <StatCard
          title="Total Expenses"
          value={fmt(totalExpenses)}
          icon={Receipt}
          variant="warning"
        />
        <StatCard
          title="Payments Received"
          value={fmt(totalPayments)}
          icon={CreditCard}
          variant="success"
        />
        <StatCard
          title="Cash In Hand"
          value={fmt(cashInHand)}
          subtitle="Borrowed − Repaid − Expenses + Payments"
          icon={Wallet}
          variant="accent"
        />
      </div>

      {/* Borrowing summary row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Borrowed" value={fmt(totalBorrowed)} icon={Landmark} variant="accent" />
        <StatCard title="Total Repaid" value={fmt(totalRepaid)} icon={TrendingUp} variant="success" />
        <StatCard title="Outstanding Debt" value={fmt(totalBorrowed - totalRepaid)} icon={AlertCircle} variant="warning" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Financial Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 rounded-lg bg-accent/5">
                <p className="text-xs text-muted-foreground">Borrowed</p>
                <p className="text-lg font-bold">{fmt(totalBorrowed)}</p>
              </div>
              <div className="p-3 rounded-lg bg-success/5">
                <p className="text-xs text-muted-foreground">Repaid</p>
                <p className="text-lg font-bold text-success">{fmt(totalRepaid)}</p>
              </div>
              <div className="p-3 rounded-lg bg-warning/5">
                <p className="text-xs text-muted-foreground">Expenses</p>
                <p className="text-lg font-bold text-warning">{fmt(totalExpenses)}</p>
              </div>
              <div className="p-3 rounded-lg bg-primary/5">
                <p className="text-xs text-muted-foreground">Payments In</p>
                <p className="text-lg font-bold text-primary">{fmt(totalPayments)}</p>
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
                    <Pie
                      data={statusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={3}
                      dataKey="value"
                    >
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

      {/* Recent Projects */}
      <DataTable columns={projectColumns} data={projects.slice(0, 10)} title="Recent Projects" />
    </div>
  );
}
