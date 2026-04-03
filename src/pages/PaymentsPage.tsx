import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Pencil, CheckCircle, User, Calendar, Clock, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { postLedger, clientPaymentLedger, deleteLedgerByRef } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function PaymentsPage() {
  const { canAdmin, canEdit, profileName } = useAuth();
  const [payments, setPayments] = useState<any[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [pProjectId, setPProjectId] = useState("");
  const [pBill, setPBill] = useState("");
  const [pAmount, setPAmount] = useState("");
  const [pDate, setPDate] = useState(new Date().toISOString().split("T")[0]);
  const [pStatus, setPStatus] = useState("Received");
  const [pReceivedBy, setPReceivedBy] = useState("");

  const [editPayment, setEditPayment] = useState<any | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editReceivedBy, setEditReceivedBy] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: pay }, { data: proj }, { data: part }] = await Promise.all([
      supabase.from("payments").select("*").order("created_at", { ascending: false }),
      supabase.from("projects").select("id, name"),
      supabase.from("partners").select("id, name").order("name"),
    ]);
    setProjects(proj || []);
    setPartners(part || []);
    const partMap = Object.fromEntries((part || []).map(pr => [pr.id, pr.name]));
    setPayments((pay || []).map(p => ({
      ...p,
      projectName: (proj || []).find(pr => pr.id === p.project_id)?.name || "—",
      receivedByName: p.received_by ? partMap[p.received_by] : null,
    })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const applyBillFilters = (query: any, billNumber: string, projectId: string | null) => {
    const scopedQuery = query.eq("bill_number", billNumber);
    return projectId ? scopedQuery.eq("project_id", projectId) : scopedQuery.is("project_id", null);
  };

  const handleAdd = async () => {
    if (!pAmount || Number(pAmount) <= 0) { toast.error("Enter valid amount"); return; }
    const { data, error } = await supabase.from("payments").insert({
      project_id: pProjectId || null,
      bill_number: pBill || null,
      amount: Number(pAmount),
      date: pDate,
      status: pStatus,
      added_by: profileName || "Unknown",
      received_by: pReceivedBy || null,
    } as any).select().single();
    if (error || !data) { toast.error("Failed to record payment"); return; }
    if (pStatus === "Received") {
      await postLedger(clientPaymentLedger({
        id: data.id, date: data.date || pDate,
        project_id: data.project_id, amount: data.amount,
        bill_number: data.bill_number,
      }));
    }

    if (data.bill_number) {
      await applyBillFilters(
        supabase.from("bills").update({ status: pStatus === "Received" ? "Received" : "Payment Pending" }),
        data.bill_number,
        data.project_id
      );
    }

    toast.success("Payment recorded");
    setAddOpen(false);
    setPBill(""); setPAmount(""); setPProjectId(""); setPReceivedBy("");
    fetchData();
  };

  const openEdit = (payment: any) => {
    setEditPayment(payment);
    setEditAmount(String(payment.amount));
    setEditDate(payment.date || new Date().toISOString().split("T")[0]);
    setEditReceivedBy(payment.received_by || "");
  };

  const handleApprove = async () => {
    if (!editPayment) return;
    const actualAmount = Number(editAmount);
    if (!actualAmount || actualAmount <= 0) { toast.error("Enter actual received amount"); return; }
    const { error } = await supabase.from("payments")
      .update({
        amount: actualAmount, date: editDate, status: "Received",
        received_by: editReceivedBy || null,
        edited_by: profileName || "Unknown",
        edited_at: new Date().toISOString(),
      } as any)
      .eq("id", editPayment.id);
    if (error) { toast.error("Failed to update"); return; }
    await deleteLedgerByRef("payments", editPayment.id);
    await postLedger(clientPaymentLedger({
      id: editPayment.id, date: editDate,
      project_id: editPayment.project_id, amount: actualAmount,
      bill_number: editPayment.bill_number,
    }));
    if (editPayment.bill_number) {
      await applyBillFilters(
        supabase.from("bills").update({ status: "Received" }),
        editPayment.bill_number,
        editPayment.project_id
      );
    }
    toast.success(`Payment approved — ${fmt(actualAmount)} received`);
    setEditPayment(null);
    fetchData();
  };

  const totalReceived = payments.filter(p => p.status === "Received").reduce((s, p) => s + (p.amount || 0), 0);
  const totalPending = payments.filter(p => p.status === "Pending").reduce((s, p) => s + (p.amount || 0), 0);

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
                <div className="flex items-center gap-2 p-2 rounded-lg bg-primary/5 border border-primary/20">
                  <User className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium">Adding as: <span className="text-primary">{profileName || "You"}</span></span>
                </div>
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
                <div className="space-y-1.5">
                  <Label>Credited To (Who received the money?)</Label>
                  <Select value={pReceivedBy} onValueChange={setPReceivedBy}>
                    <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                    <SelectContent>
                      {partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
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

      <div className="grid grid-cols-2 gap-3">
        <Card className="bg-success/5 border-success/20">
          <CardContent className="p-4">
            <p className="text-[10px] text-muted-foreground uppercase font-medium">Total Received</p>
            <p className="text-xl font-bold text-success">{fmt(totalReceived)}</p>
          </CardContent>
        </Card>
        <Card className="bg-warning/5 border-warning/20">
          <CardContent className="p-4">
            <p className="text-[10px] text-muted-foreground uppercase font-medium">Pending</p>
            <p className="text-xl font-bold text-warning">{fmt(totalPending)}</p>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : payments.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No payments recorded yet.</p>
      ) : (
        <div className="space-y-2">
          {payments.map(p => (
            <Card key={p.id} className={`hover:shadow-sm transition-shadow ${p.status === "Pending" ? "border-warning/30" : ""}`}>
              <CardContent className="p-3 sm:p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-medium text-sm">{p.bill_number || "No Bill #"}</span>
                      <Badge variant={p.status === "Received" ? "default" : "outline"}
                        className={`text-[10px] ${p.status === "Pending" ? "bg-warning/10 text-warning border-warning/30 animate-pulse" : "bg-success/10 text-success border-success/20"}`}>
                        {p.status === "Received" ? <CheckCircle className="w-2.5 h-2.5 mr-1" /> : null}
                        {p.status}
                      </Badge>
                      {p.projectName && p.projectName !== "—" && (
                        <Badge variant="secondary" className="text-[10px]">{p.projectName}</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />{p.date || "—"}
                      </span>
                      {p.received_by && (
                        <span className="flex items-center gap-1">
                          <Wallet className="w-3 h-3 text-accent-foreground" />
                          <span className="font-medium">Credited to {p.receivedByName || p.received_by}</span>
                        </span>
                      )}
                      {p.added_by && (
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3 text-primary" />
                          <span className="text-primary font-medium">{p.added_by}</span>
                        </span>
                      )}
                      {p.edited_by && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-warning" />
                          <span className="text-warning">Approved by {p.edited_by}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-sm text-success">{fmt(p.amount)}</span>
                    {canAdmin && p.status === "Pending" && (
                      <Button size="sm" variant="outline" className="text-xs h-7"
                        onClick={() => openEdit(p)}>
                        <Pencil className="w-3 h-3 mr-1" /> Approve
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!editPayment} onOpenChange={(o) => { if (!o) setEditPayment(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit & Approve Payment</DialogTitle></DialogHeader>
          {editPayment && (
            <div className="space-y-4 py-4">
              <div className="flex items-center gap-2 p-2 rounded-lg bg-warning/5 border border-warning/20">
                <Pencil className="w-4 h-4 text-warning" />
                <span className="text-sm">Approving as: <span className="text-warning font-medium">{profileName || "You"}</span></span>
              </div>
              <div className="p-3 rounded-lg bg-muted/50 space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Bill #</span><span className="font-medium">{editPayment.bill_number || "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Project</span><span className="font-medium">{editPayment.projectName}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Expected Amount</span><span className="font-medium">{fmt(editPayment.amount)}</span></div>
              </div>
              <div className="space-y-1.5">
                <Label>Actual Amount Received (₹)</Label>
                <Input type="number" value={editAmount} onChange={e => setEditAmount(e.target.value)} className="text-lg font-semibold" />
              </div>
              <div className="space-y-1.5">
                <Label>Credited To (Who received the money?)</Label>
                <Select value={editReceivedBy} onValueChange={setEditReceivedBy}>
                  <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                  <SelectContent>
                    {partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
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
