import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { StatusBadge, DataTable } from "@/components/DataTable";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Receipt, CreditCard, Landmark, FileText, ArrowLeft,
  TrendingUp, Calendar, MapPin, IndianRupee, CheckCircle2, Clock,
  Wrench, Plus, Truck, Image as ImageIcon
} from "lucide-react";

// ─── Equipment Rental Types ──────────────────────────────────────
interface RentalPayment {
  id: number;
  date: string;
  amount: number;
  note: string;
}

interface EquipmentRental {
  id: number;
  equipmentName: string;
  vendor: string;
  rentalType: "monthly" | "daily" | "lumpsum";
  rateAmount: number;
  advancePaid: number;
  startDate: string;
  endDate: string;
  payments: RentalPayment[];
  totalPaid: number;
  status: "Active" | "Completed";
}

const fmt = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

// ─── Mock Data ───────────────────────────────────────────────────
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
  {
    date: "2025-06-02", description: "Foundation excavation completed for block C. Soil testing done.", status: "Approved", 
    images: [
      "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1590479773265-7464e5d48118?w=400&h=300&fit=crop",
    ]
  },
  {
    date: "2025-06-01", description: "Concrete pouring for pillars P1-P4. Curing started.", status: "Approved",
    images: [
      "https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1517089596392-fb9a9033e05b?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=400&h=300&fit=crop",
    ]
  },
  {
    date: "2025-05-31", description: "Reinforcement binding for second floor slab.", status: "Pending",
    images: [
      "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1590479773265-7464e5d48118?w=400&h=300&fit=crop",
    ]
  },
];

const mockRentals: EquipmentRental[] = [
  {
    id: 1, equipmentName: "JCB Excavator", vendor: "Kumar Equipment Rentals",
    rentalType: "monthly", rateAmount: 85000, advancePaid: 50000,
    startDate: "2025-02-01", endDate: "2025-08-01",
    payments: [
      { id: 1, date: "2025-03-01", amount: 85000, note: "March rent" },
      { id: 2, date: "2025-04-01", amount: 85000, note: "April rent" },
      { id: 3, date: "2025-05-01", amount: 85000, note: "May rent" },
    ],
    totalPaid: 305000, status: "Active",
  },
  {
    id: 2, equipmentName: "Tower Crane", vendor: "Skyline Cranes Pvt Ltd",
    rentalType: "monthly", rateAmount: 150000, advancePaid: 200000,
    startDate: "2025-01-15", endDate: "2026-01-15",
    payments: [
      { id: 1, date: "2025-02-15", amount: 150000, note: "Feb rent" },
      { id: 2, date: "2025-03-15", amount: 150000, note: "Mar rent" },
      { id: 3, date: "2025-04-15", amount: 150000, note: "Apr rent" },
      { id: 4, date: "2025-05-15", amount: 150000, note: "May rent" },
    ],
    totalPaid: 800000, status: "Active",
  },
  {
    id: 3, equipmentName: "Concrete Mixer (Small)", vendor: "Local Hire",
    rentalType: "daily", rateAmount: 2500, advancePaid: 0,
    startDate: "2025-05-20", endDate: "2025-06-05",
    payments: [
      { id: 1, date: "2025-06-05", amount: 40000, note: "16 days usage" },
    ],
    totalPaid: 40000, status: "Completed",
  },
];

export default function ProjectDetailPage() {
  const { id } = useParams();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedRental, setSelectedRental] = useState<EquipmentRental | null>(null);

  const totalRentalAdvance = mockRentals.reduce((s, r) => s + r.advancePaid, 0);
  const totalRentalPaid = mockRentals.reduce((s, r) => s + r.totalPaid, 0);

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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard title="Total Expenses" value="₹6,83,000" icon={Receipt} variant="warning" />
        <StatCard title="Borrowed" value="₹10,00,000" icon={Landmark} variant="accent" />
        <StatCard title="Payments Received" value="₹22,50,000" icon={CreditCard} variant="success" />
        <StatCard title="Equipment Rentals" value={fmt(totalRentalPaid)} icon={Truck} variant="default" subtitle={`Advance: ${fmt(totalRentalAdvance)}`} />
        <StatCard title="Net Profit" value="₹15,67,000" icon={TrendingUp} variant="primary" trend={{ value: "Profitable", positive: true }} />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="expenses">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="expenses">Expenses</TabsTrigger>
          <TabsTrigger value="billing">Client Bills</TabsTrigger>
          <TabsTrigger value="worklogs">Work Logs</TabsTrigger>
          <TabsTrigger value="equipment">Equipment Rentals</TabsTrigger>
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
          <div className="space-y-4">
            {workLogs.map((log, i) => (
              <Card key={i} className="animate-fade-in">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">{log.date}</span>
                        <StatusBadge status={log.status} />
                      </div>
                      <p className="text-sm">{log.description}</p>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      <ImageIcon className="w-3 h-3 mr-1" /> {log.images.length} photos
                    </Badge>
                  </div>
                  {/* Image Grid */}
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {log.images.map((img, idx) => (
                      <div
                        key={idx}
                        className="aspect-square rounded-lg overflow-hidden cursor-pointer border border-border hover:border-primary/50 transition-colors"
                        onClick={() => setSelectedImage(img)}
                      >
                        <img
                          src={img}
                          alt={`Work log ${log.date} - Photo ${idx + 1}`}
                          className="w-full h-full object-cover hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Equipment Rentals Tab */}
        <TabsContent value="equipment" className="mt-4 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold">Rented Machines & Equipment</h3>
            <Button size="sm"><Plus className="w-4 h-4 mr-1" /> Add Rental</Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <p className="text-xs text-muted-foreground">Total Advance Paid</p>
              <p className="text-lg font-bold">{fmt(totalRentalAdvance)}</p>
            </div>
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <p className="text-xs text-muted-foreground">Total Rental Paid</p>
              <p className="text-lg font-bold">{fmt(totalRentalPaid)}</p>
            </div>
            <div className="p-3 rounded-lg bg-primary/5 text-center">
              <p className="text-xs text-muted-foreground">Total Cost (Advance + Rental)</p>
              <p className="text-lg font-bold text-primary">{fmt(totalRentalAdvance + totalRentalPaid)}</p>
            </div>
          </div>

          <div className="space-y-3">
            {mockRentals.map((rental) => (
              <Card
                key={rental.id}
                className="cursor-pointer hover:border-primary/30 transition-colors"
                onClick={() => setSelectedRental(rental)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Wrench className="w-4 h-4 text-primary" />
                        <span className="font-semibold text-sm">{rental.equipmentName}</span>
                        <StatusBadge status={rental.status === "Active" ? "In Progress" : "Completed"} />
                      </div>
                      <p className="text-xs text-muted-foreground">Vendor: {rental.vendor}</p>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                        <span>{rental.startDate} → {rental.endDate}</span>
                        <span>
                          {rental.rentalType === "monthly" ? `${fmt(rental.rateAmount)}/month` :
                           rental.rentalType === "daily" ? `${fmt(rental.rateAmount)}/day` :
                           `Lumpsum: ${fmt(rental.rateAmount)}`}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">Total Paid</p>
                      <p className="font-bold text-sm">{fmt(rental.totalPaid)}</p>
                      {rental.advancePaid > 0 && (
                        <p className="text-xs text-muted-foreground">Adv: {fmt(rental.advancePaid)}</p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Image Preview Dialog */}
      <Dialog open={!!selectedImage} onOpenChange={(o) => !o && setSelectedImage(null)}>
        <DialogContent className="max-w-3xl p-2">
          {selectedImage && (
            <img
              src={selectedImage}
              alt="Work log photo preview"
              className="w-full h-auto rounded-lg"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Equipment Rental Detail Dialog */}
      <Dialog open={!!selectedRental} onOpenChange={(o) => !o && setSelectedRental(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          {selectedRental && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Wrench className="w-5 h-5" /> {selectedRental.equipmentName}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="text-sm space-y-2">
                  <div className="flex justify-between"><span className="text-muted-foreground">Vendor</span><span className="font-medium">{selectedRental.vendor}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Rental Type</span><span className="font-medium capitalize">{selectedRental.rentalType}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Rate</span><span className="font-medium">{fmt(selectedRental.rateAmount)}/{selectedRental.rentalType === "monthly" ? "month" : selectedRental.rentalType === "daily" ? "day" : "total"}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Period</span><span className="font-medium">{selectedRental.startDate} → {selectedRental.endDate}</span></div>
                </div>

                <Separator />

                <div className="grid grid-cols-3 gap-3 text-sm text-center">
                  <div className="p-2 rounded-lg bg-accent/5">
                    <p className="text-xs text-muted-foreground">Advance</p>
                    <p className="font-bold">{fmt(selectedRental.advancePaid)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-primary/5">
                    <p className="text-xs text-muted-foreground">Rent Paid</p>
                    <p className="font-bold text-primary">{fmt(selectedRental.totalPaid)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-warning/5">
                    <p className="text-xs text-muted-foreground">Grand Total</p>
                    <p className="font-bold text-warning">{fmt(selectedRental.advancePaid + selectedRental.totalPaid)}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Payment History ({selectedRental.payments.length})</h4>
                  {selectedRental.payments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No payments recorded</p>
                  ) : (
                    <div className="text-sm space-y-1">
                      {selectedRental.payments.map((p) => (
                        <div key={p.id} className="flex justify-between px-3 py-2 rounded bg-muted/50">
                          <div>
                            <span className="text-muted-foreground">{p.date}</span>
                            <span className="text-xs text-muted-foreground ml-2">— {p.note}</span>
                          </div>
                          <span className="font-medium">{fmt(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Button className="w-full" variant="outline">
                  <Plus className="w-4 h-4 mr-1" /> Add Payment
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
