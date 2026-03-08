import { StatCard } from "@/components/StatCard";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, StatusBadge } from "@/components/DataTable";
import {
  FolderKanban, Receipt, Landmark, CreditCard,
  TrendingUp, AlertCircle, CheckCircle2, Clock
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell
} from "recharts";

const monthlyData = [
  { month: "Jan", expenses: 320000, income: 450000 },
  { month: "Feb", expenses: 280000, income: 520000 },
  { month: "Mar", expenses: 410000, income: 380000 },
  { month: "Apr", expenses: 350000, income: 600000 },
  { month: "May", expenses: 390000, income: 550000 },
  { month: "Jun", expenses: 440000, income: 700000 },
];

const projectStatusData = [
  { name: "In Progress", value: 5, color: "hsl(200, 80%, 45%)" },
  { name: "Completed", value: 8, color: "hsl(142, 72%, 35%)" },
  { name: "On Hold", value: 2, color: "hsl(45, 93%, 47%)" },
  { name: "Not Started", value: 3, color: "hsl(215, 10%, 45%)" },
];

const recentProjects = [
  { name: "Highway Bridge Section A", client: "NHAI", status: "In Progress", value: "₹2.5 Cr" },
  { name: "Commercial Complex Phase 2", client: "Metro Developers", status: "In Progress", value: "₹4.8 Cr" },
  { name: "Residential Tower B", client: "Sunrise Builders", status: "Completed", value: "₹1.2 Cr" },
  { name: "Water Treatment Plant", client: "Municipal Corp", status: "On Hold", value: "₹3.1 Cr" },
  { name: "School Renovation", client: "ABC Trust", status: "Not Started", value: "₹0.8 Cr" },
];

const projectColumns = [
  { key: "name", label: "Project" },
  { key: "client", label: "Client" },
  { key: "value", label: "Contract Value" },
  { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status} /> },
];

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Overview of your construction business" />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Projects"
          value="18"
          subtitle="5 active"
          icon={FolderKanban}
          variant="primary"
        />
        <StatCard
          title="Total Expenses"
          value="₹21.9L"
          subtitle="This month"
          icon={Receipt}
          trend={{ value: "12% from last month", positive: false }}
          variant="warning"
        />
        <StatCard
          title="Payments Received"
          value="₹32.0L"
          subtitle="This month"
          icon={CreditCard}
          trend={{ value: "8% from last month", positive: true }}
          variant="success"
        />
        <StatCard
          title="Outstanding"
          value="₹15.4L"
          subtitle="Pending from clients"
          icon={AlertCircle}
          variant="accent"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Monthly Income vs Expenses</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={monthlyData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(215, 20%, 90%)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `₹${v / 1000}K`} />
                <Tooltip formatter={(v: number) => `₹${(v / 1000).toFixed(0)}K`} />
                <Bar dataKey="income" fill="hsl(142, 72%, 35%)" radius={[4, 4, 0, 0]} name="Income" />
                <Bar dataKey="expenses" fill="hsl(35, 92%, 50%)" radius={[4, 4, 0, 0]} name="Expenses" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Project Status</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={projectStatusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {projectStatusData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {projectStatusData.map((item) => (
                <div key={item.name} className="flex items-center gap-2 text-xs">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-muted-foreground">{item.name}</span>
                  <span className="font-semibold ml-auto">{item.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Projects */}
      <DataTable columns={projectColumns} data={recentProjects} title="Recent Projects" />
    </div>
  );
}
