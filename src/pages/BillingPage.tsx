import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { postLedger, clientBillLedger, deleteLedgerByRef } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function BillingPage() {
  const { canEdit } = useAuth();
  const [bills, setBills] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [bBillNo, setBBillNo] = useState("");
  const [bProjectId, setBProjectId] = useState("");
  const [bDate, setBDate] = useState(new Date().toISOString().split("T")[0]);
  const [bAmount, setBAmount] = useState("");
  const [bRetention, setBRetention] = useState("10");
  const [bStatus, setBStatus] = useState("Pending");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: b }, { data: proj }] = await Promise.all([
      supabase.from("bills").select("*").order("date", { ascending: false }),
      supabase.from("projects").select("id, name"),
    ]);
    setProjects(proj || []);
    setBills((b || []).map(bill => ({
      ...bill,
      projectName: (proj || []).find(p => p.id === bill.project_id)?.name || "—",
      amountDisplay: fmt(bill.amount),
      retentionDisplay: fmt(bill.retention_amount),
      payableDisplay: fmt(bill.payable_amount),
    })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleAdd = async () => {
    if (!bBillNo || !bAmount || Number(bAmount) <= 0) { toast.error("Enter bill number and amount"); return; }
    const amount = Number(bAmount);
    const retPercent = Number(bRetention) || 10;
    const retentionAmount = Math.round(amount * retPercent / 100);
    const payableAmount = amount - retentionAmount;

    const { data, error } = await supabase.from("bills").insert({
      bill_number: bBillNo,
      project_id: bProjectId || null,
      date: bDate,
      amount,
      retention_percent: retPercent,
      retention_amount: retentionAmount,
      payable_amount: payableAmount,
      status: bStatus,
    }).select().single();
    if (error || !data) { toast.error("Failed to add bill"); return; }

    // Post ledger entries (revenue + retention)
    await postLedger(clientBillLedger({
      id: data.id,
      date: data.date,
      project_id: data.project_id,
      amount: data.amount,
      retention_amount: data.retention_amount ?? 0,
      payable_amount: data.payable_amount ?? 0,
      bill_number: data.bill_number,
    }));

    toast.success("Bill created");
    setAddOpen(false);
    setBBillNo(""); setBAmount(""); setBProjectId("");
    fetchData();
  };

  const handleStatusToggle = async (billId: string, currentStatus: string) => {
    const newStatus = currentStatus === "Paid" ? "Pending" : "Paid";
    const { error } = await supabase.from("bills").update({ status: newStatus }).eq("id", billId);
    if (error) { toast.error("Failed to update"); return; }
    toast.success(`Bill marked as ${newStatus}`);
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Client Billing" description="Manage client bills and invoices">
        {canEdit && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> New Bill</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Create New Bill</DialogTitle></DialogHeader>
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Bill Number</Label><Input placeholder="BILL-001" value={bBillNo} onChange={e => setBBillNo(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={bDate} onChange={e => setBDate(e.target.value)} /></div>
              </div>
              <div className="space-y-1.5">
                <Label>Project</Label>
                <Select value={bProjectId} onValueChange={setBProjectId}>
                  <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                  <SelectContent>
                    {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Amount (₹)</Label><Input type="number" placeholder="2500000" value={bAmount} onChange={e => setBAmount(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Retention %</Label><Input type="number" placeholder="10" value={bRetention} onChange={e => setBRetention(e.target.value)} /></div>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={bStatus} onValueChange={setBStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Paid">Paid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button className="w-full" onClick={handleAdd}>Create Bill</Button>
            </div>
          </DialogContent>
        </Dialog>
        )}
      </PageHeader>

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : bills.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No bills yet. Create your first bill above.</p>
      ) : (
        <DataTable
          columns={[
            { key: "bill_number", label: "Bill #" },
            { key: "projectName", label: "Project" },
            { key: "date", label: "Date" },
            { key: "amountDisplay", label: "Amount" },
            { key: "retentionDisplay", label: "Retention" },
            { key: "payableDisplay", label: "Payable" },
            { key: "status", label: "Status", render: (item: any) => (
              canEdit ? (
                <button onClick={() => handleStatusToggle(item.id, item.status)}>
                  <StatusBadge status={item.status === "Paid" ? "Approved" : "Pending"} />
                </button>
              ) : (
                <StatusBadge status={item.status === "Paid" ? "Approved" : "Pending"} />
              )
            )},
          ]}
          data={bills}
        />
      )}
    </div>
  );
}
