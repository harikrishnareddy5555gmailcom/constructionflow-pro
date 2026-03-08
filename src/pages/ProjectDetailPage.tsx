import { useParams, Link } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { StatusBadge, DataTable } from "@/components/DataTable";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  Receipt, CreditCard, Landmark, FileText, ArrowLeft,
  TrendingUp, Calendar, MapPin, IndianRupee, CheckCircle2, Clock
} from "lucide-react";

const expenses = [
  { date: "2025-06-01", category: "Material", description: "Steel TMT Bars 500kg", amount: "₹4,50,000" },
  { date: "2025-05-28", category: "Labour", description: "Mason wages - Week 22", amount: "₹1,20,000" },
  { date: "2025-05-25", category: "Vehicle", description: "Concrete mixer rental", amount: "₹35,000" },
  { date: "2025-05-20", category: "Equipment", description: "Scaffolding material", amount: "₹78,000" },
];

const bills = [
  { billNo: "BILL-001", date: "2025-04-15", amount: "₹25,00,000", retention: "₹2,50,000", payable: "₹22,50,000", status: "Paid" },
  { billNo: "BILL-002", date: "2025-05-20", amount: "₹18,00,000", retention: "₹1,80,000", payable: "₹16,20,000", status: "Pending" },
];

const workLogs = [
  { date: "2025-06-02", description: "Foundation excavation completed for block C. Soil testing done.", status: "Approved", images: 3 },
  { date: "2025-06-01", description: "Concrete pouring for pillars P1-P4. Curing started.", status: "Approved", images: 5 },
  { date: "2025-05-31", description: "Reinforcement binding for second floor slab.", status: "Pending", images: 2 },
];

export default function ProjectDetailPage() {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/projects">
          <Button variant="ghost" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
        </Link>
        <PageHeader title="Highway Bridge Section A" description="NHAI • Mumbai-Pune Expressway" className="mb-0" />
      </div>

      {/* Project Info */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Contract Value</p>
          <p className="font-semibold">₹2.5 Cr</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Status</p>
          <StatusBadge status="In Progress" />
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Start Date</p>
          <p className="font-medium">Jan 15, 2025</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Expected End</p>
          <p className="font-medium">Jun 30, 2026</p>
        </div>
      </div>

      {/* Financial Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Expenses" value="₹6,83,000" icon={Receipt} variant="warning" />
        <StatCard title="Borrowed" value="₹10,00,000" icon={Landmark} variant="accent" />
        <StatCard title="Payments Received" value="₹22,50,000" icon={CreditCard} variant="success" />
        <StatCard title="Net Profit" value="₹15,67,000" icon={TrendingUp} variant="primary" trend={{ value: "Profitable", positive: true }} />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="expenses">
        <TabsList>
          <TabsTrigger value="expenses">Expenses</TabsTrigger>
          <TabsTrigger value="billing">Client Bills</TabsTrigger>
          <TabsTrigger value="worklogs">Work Logs</TabsTrigger>
        </TabsList>
        <TabsContent value="expenses" className="mt-4">
          <DataTable
            columns={[
              { key: "date", label: "Date" },
              { key: "category", label: "Category" },
              { key: "description", label: "Description" },
              { key: "amount", label: "Amount" },
            ]}
            data={expenses}
          />
        </TabsContent>
        <TabsContent value="billing" className="mt-4">
          <DataTable
            columns={[
              { key: "billNo", label: "Bill #" },
              { key: "date", label: "Date" },
              { key: "amount", label: "Amount" },
              { key: "retention", label: "Retention" },
              { key: "payable", label: "Payable" },
              { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status} /> },
            ]}
            data={bills}
          />
        </TabsContent>
        <TabsContent value="worklogs" className="mt-4">
          <div className="space-y-3">
            {workLogs.map((log, i) => (
              <Card key={i} className="animate-fade-in">
                <CardContent className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">{log.date}</span>
                      <StatusBadge status={log.status} />
                    </div>
                    <p className="text-sm">{log.description}</p>
                    <p className="text-xs text-muted-foreground">{log.images} images attached</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
