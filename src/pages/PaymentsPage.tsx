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
import { postLedger, clientPaymentLedger } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function PaymentsPage() {
  const { canEdit } = useAuth();
  const [payments, setPayments] = useState<any[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [pProjectId, setPProjectId] = useState("");
  const [pBill, setPBill] = useState("");
  const [pAmount, setPAmount] = useState("");
  const [pDate, setPDate] = useState(new Date().toISOString().split("T")[0]);
  const [pStatus, setPStatus] = useState("Received");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: pay }, { data: proj }] = await Promise.all([
      supabase.from("payments").select("*").order("created_at", { ascending: false }),
      supabase.from("projects").select("id, name"),
    ]);
    setProjects(proj || []);
    setPayments((pay || []).map(p => ({
      ...p,
      projectName: (proj || []).find(pr => pr.id === p.project_id)?.name || "—",
      amountDisplay: fmt(p.amount),
    })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleAdd = async () => {
    if (!pAmount || Number(pAmount) <= 0) { toast.error("Enter valid amount"); return; }
    const { data, error } = await supabase.from("payments").insert({
      project_id: pProjectId || null,
      bill_number: pBill || null,
      amount: Number(pAmount),
      date: pDate,
      status: pStatus,
    }).select().single();
    if (error || !data) { toast.error("Failed to record payment"); return; }

    // Post ledger entry for received payments
    if (pStatus === "Received") {
      await postLedger(clientPaymentLedger({
        id: data.id,
        date: data.date || pDate,
        project_id: data.project_id,
        amount: data.amount,
        bill_number: data.bill_number,
      }));
    }

    toast.success("Payment recorded");
    setAddOpen(false);
    setPBill(""); setPAmount(""); setPProjectId("");
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" description="Track client payments received">
        {canEdit && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Record Payment</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Record Payment</DialogTitle></DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label>Project</Label>
                <Select value={pProjectId} onValueChange={setPProjectId}>
                  <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                  <SelectContent>
                    {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Bill #</Label><Input placeholder="BILL-001" value={pBill} onChange={e => setPBill(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Amount (₹)</Label><Input type="number" value={pAmount} onChange={e => setPAmount(e.target.value)} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={pDate} onChange={e => setPDate(e.target.value)} /></div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={pStatus} onValueChange={setPStatus}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Received">Received</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button className="w-full" onClick={handleAdd}>Record Payment</Button>
            </div>
          </DialogContent>
        </Dialog>
        )}
      </PageHeader>
      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : (
        <DataTable
          columns={[
            { key: "bill_number", label: "Bill #" },
            { key: "projectName", label: "Project" },
            { key: "amountDisplay", label: "Amount" },
            { key: "date", label: "Date" },
            { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status === "Received" ? "Approved" : "Pending"} /> },
          ]}
          data={payments}
        />
      )}
    </div>
  );
}
