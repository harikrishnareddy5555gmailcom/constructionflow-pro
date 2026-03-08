import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, CheckCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { postLedger, clientPaymentLedger, deleteLedgerByRef } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function PaymentsPage() {
  const { canAdmin, canEdit } = useAuth();
  const [payments, setPayments] = useState<any[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [pProjectId, setPProjectId] = useState("");
  const [pBill, setPBill] = useState("");
  const [pAmount, setPAmount] = useState("");
  const [pDate, setPDate] = useState(new Date().toISOString().split("T")[0]);
  const [pStatus, setPStatus] = useState("Received");

  // Edit dialog
  const [editPayment, setEditPayment] = useState<any | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editNote, setEditNote] = useState("");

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

  const openEdit = (payment: any) => {
    setEditPayment(payment);
    setEditAmount(String(payment.amount));
    setEditDate(payment.date || new Date().toISOString().split("T")[0]);
    setEditNote("");
  };

  const handleApprove = async () => {
    if (!editPayment) return;
    const actualAmount = Number(editAmount);
    if (!actualAmount || actualAmount <= 0) { toast.error("Enter actual received amount"); return; }

    // Update payment with actual received amount and mark as Received
    const { error } = await supabase.from("payments")
      .update({ amount: actualAmount, date: editDate, status: "Received" })
      .eq("id", editPayment.id);
    if (error) { toast.error("Failed to update"); return; }

    // Delete old ledger entries if any, then post new
    await deleteLedgerByRef("payments", editPayment.id);
    await postLedger(clientPaymentLedger({
      id: editPayment.id,
      date: editDate,
      project_id: editPayment.project_id,
      amount: actualAmount,
      bill_number: editPayment.bill_number,
    }));

    toast.success(`Payment approved — ${fmt(actualAmount)} received`);
    setEditPayment(null);
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" description="Track client payments received — approve pending payments from billing">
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
            { key: "status", label: "Status", render: (item: any) => (
              <div className="flex items-center gap-2">
                <StatusBadge status={item.status === "Received" ? "Approved" : "Pending"} />
                {item.status === "Pending" && (
                  <Badge variant="outline" className="text-[10px] bg-warning/10 text-warning border-warning/20 animate-pulse">
                    Awaiting Approval
                  </Badge>
                )}
              </div>
            )},
            ...(canAdmin ? [{
              key: "actions" as const, label: "Action", render: (item: any) => (
                item.status === "Pending" ? (
                  <Button size="sm" variant="outline" className="text-xs h-7" onClick={() => openEdit(item)}>
                    <Pencil className="w-3 h-3 mr-1" /> Edit & Approve
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <CheckCircle className="w-3 h-3 text-success" /> Approved
                  </span>
                )
              )
            }] : []),
          ]}
          data={payments}
        />
      )}

      {/* Edit & Approve Dialog */}
      <Dialog open={!!editPayment} onOpenChange={(o) => { if (!o) setEditPayment(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit & Approve Payment</DialogTitle></DialogHeader>
          {editPayment && (
            <div className="space-y-4 py-4">
              <div className="p-3 rounded-lg bg-muted/50 space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Bill #</span><span className="font-medium">{editPayment.bill_number || "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Project</span><span className="font-medium">{editPayment.projectName}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Expected Amount</span><span className="font-medium">{fmt(editPayment.amount)}</span></div>
              </div>
              <div className="space-y-1.5">
                <Label>Actual Amount Received (₹)</Label>
                <Input type="number" value={editAmount} onChange={e => setEditAmount(e.target.value)} className="text-lg font-semibold" />
                {Number(editAmount) !== editPayment.amount && Number(editAmount) > 0 && (
                  <p className="text-xs text-warning">
                    Difference: {fmt(Math.abs(Number(editAmount) - editPayment.amount))}
                    {Number(editAmount) < editPayment.amount ? " less" : " more"} than expected
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Received Date</Label>
                <Input type="date" value={editDate} onChange={e => setEditDate(e.target.value)} />
              </div>
              <Button className="w-full" onClick={handleApprove}>
                <CheckCircle className="w-4 h-4 mr-1" /> Approve Payment — {fmt(Number(editAmount) || 0)}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
