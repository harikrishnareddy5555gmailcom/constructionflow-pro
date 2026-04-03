import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { postLedger, clientBillLedger, clientPaymentLedger, deleteLedgerByRef } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";
import { getBillCollectionStatus, getBillPaymentKey } from "@/lib/finance";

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
  const [bRetentionMode, setBRetentionMode] = useState<"percent" | "manual">("percent");
  const [bRetentionManual, setBRetentionManual] = useState("");
  const [bStatus, setBStatus] = useState("Pending");
  const [bNotes, setBNotes] = useState("");

  // Edit state
  const [editOpen, setEditOpen] = useState(false);
  const [editBill, setEditBill] = useState<any>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editRetention, setEditRetention] = useState("");
  const [editRetentionMode, setEditRetentionMode] = useState<"percent" | "manual">("percent");
  const [editRetentionManual, setEditRetentionManual] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: b }, { data: proj }, { data: pay }] = await Promise.all([
      supabase.from("bills").select("*").order("date", { ascending: false }),
      supabase.from("projects").select("id, name"),
      supabase.from("payments").select("bill_number, project_id, status"),
    ]);
    const paymentsByBill = (pay || []).reduce<Record<string, { status: string | null }[]>>((acc, payment) => {
      const key = getBillPaymentKey(payment.bill_number, payment.project_id);
      (acc[key] = acc[key] || []).push(payment);
      return acc;
    }, {});
    setProjects(proj || []);
    setBills((b || []).map(bill => ({
      ...bill,
      collectionStatus: getBillCollectionStatus(
        bill.status,
        paymentsByBill[getBillPaymentKey(bill.bill_number, bill.project_id)] || []
      ),
      projectName: (proj || []).find(p => p.id === bill.project_id)?.name || "—",
      amountDisplay: fmt(bill.amount),
      retentionDisplay: `${fmt(bill.retention_amount)} (${bill.retention_percent}%)`,
      payableDisplay: fmt(bill.payable_amount),
    })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const applyBillPaymentFilters = (query: any, billNumber: string, projectId: string | null) => {
    const scopedQuery = query.eq("bill_number", billNumber);
    return projectId ? scopedQuery.eq("project_id", projectId) : scopedQuery.is("project_id", null);
  };

  const computedRetention = () => {
    const amount = Number(bAmount) || 0;
    if (bRetentionMode === "manual") {
      const manual = Number(bRetentionManual) || 0;
      const pct = amount > 0 ? ((manual / amount) * 100) : 0;
      return { retentionAmount: manual, retPercent: Math.round(pct * 100) / 100, payableAmount: amount - manual };
    }
    const retPercent = Number(bRetention) || 0;
    const retentionAmount = Math.round(amount * retPercent / 100);
    return { retentionAmount, retPercent, payableAmount: amount - retentionAmount };
  };

  const computedEditRetention = () => {
    const amount = Number(editAmount) || 0;
    if (editRetentionMode === "manual") {
      const manual = Number(editRetentionManual) || 0;
      const pct = amount > 0 ? ((manual / amount) * 100) : 0;
      return { retentionAmount: manual, retPercent: Math.round(pct * 100) / 100, payableAmount: amount - manual };
    }
    const retPercent = Number(editRetention) || 0;
    const retentionAmount = Math.round(amount * retPercent / 100);
    return { retentionAmount, retPercent, payableAmount: amount - retentionAmount };
  };

  const handleAdd = async () => {
    if (!bBillNo || !bAmount || Number(bAmount) <= 0) { toast.error("Enter bill number and amount"); return; }
    const amount = Number(bAmount);
    const billShouldBeReceived = bStatus === "Received";
    const { retentionAmount, retPercent, payableAmount } = computedRetention();

    if (retentionAmount < 0 || retentionAmount > amount) {
      toast.error("Retention amount cannot exceed bill amount"); return;
    }

    const { data, error } = await supabase.from("bills").insert({
      bill_number: bBillNo,
      project_id: bProjectId || null,
      date: bDate,
      amount,
      retention_percent: retPercent,
      retention_amount: retentionAmount,
      payable_amount: payableAmount,
      status: billShouldBeReceived ? "Received" : "Pending",
      notes: bNotes || null,
    }).select().single();
    if (error || !data) { toast.error("Failed to add bill"); return; }

    await postLedger(clientBillLedger({
      id: data.id,
      date: data.date,
      project_id: data.project_id,
      amount: data.amount,
      retention_amount: data.retention_amount ?? 0,
      payable_amount: data.payable_amount ?? 0,
      bill_number: data.bill_number,
    }));

    if (billShouldBeReceived) {
      const { data: paymentData, error: paymentError } = await supabase.from("payments").insert({
        project_id: data.project_id || null,
        bill_number: data.bill_number,
        amount: data.payable_amount ?? data.amount,
        date: data.date,
        status: "Received",
      } as any).select().single();

      if (paymentError || !paymentData) {
        toast.error("Bill saved, but payment entry could not be created");
        fetchData();
        return;
      }

      await postLedger(clientPaymentLedger({
        id: paymentData.id,
        date: paymentData.date || data.date,
        project_id: paymentData.project_id,
        amount: paymentData.amount,
        bill_number: paymentData.bill_number,
      }));
    }

    toast.success(billShouldBeReceived ? "Bill created and marked as received" : "Bill created");
    setAddOpen(false);
    setBBillNo(""); setBAmount(""); setBProjectId(""); setBRetentionManual(""); setBNotes("");
    setBRetentionMode("percent"); setBRetention("10");
    setBStatus("Pending");
    fetchData();
  };

  const openEditDialog = (bill: any) => {
    setEditBill(bill);
    setEditAmount(String(bill.amount));
    setEditRetention(String(bill.retention_percent || 10));
    setEditRetentionMode("percent");
    setEditRetentionManual("");
    setEditNotes(bill.notes || "");
    setEditOpen(true);
  };

  const handleEdit = async () => {
    if (!editBill || !editAmount || Number(editAmount) <= 0) { toast.error("Enter valid amount"); return; }
    const amount = Number(editAmount);
    const { retentionAmount, retPercent, payableAmount } = computedEditRetention();

    if (retentionAmount < 0 || retentionAmount > amount) {
      toast.error("Retention amount cannot exceed bill amount"); return;
    }

    const { error } = await supabase.from("bills").update({
      amount,
      retention_percent: retPercent,
      retention_amount: retentionAmount,
      payable_amount: payableAmount,
      notes: editNotes || null,
    }).eq("id", editBill.id);

    if (error) { toast.error("Failed to update bill"); return; }

    // Update ledger entries: delete old ones and re-create
    await deleteLedgerByRef("bills", editBill.id);
    await postLedger(clientBillLedger({
      id: editBill.id,
      date: editBill.date,
      project_id: editBill.project_id,
      amount,
      retention_amount: retentionAmount,
      payable_amount: payableAmount,
      bill_number: editBill.bill_number,
    }));

    toast.success("Bill updated");
    setEditOpen(false);
    setEditBill(null);
    fetchData();
  };

  const handleStatusToggle = async (bill: any) => {
    const { data: relatedPayments } = await applyBillPaymentFilters(
      supabase.from("payments").select("id, status"),
      bill.bill_number,
      bill.project_id
    );
    const collectionStatus = getBillCollectionStatus(bill.status, relatedPayments || []);

    if (collectionStatus === "Received") {
      toast.info("This bill is already received. Manage it from Payments.");
      return;
    }

    if (collectionStatus === "Payment Pending") {
      const { error: deleteError } = await applyBillPaymentFilters(
        supabase.from("payments").delete().eq("status", "Pending"),
        bill.bill_number,
        bill.project_id
      );
      if (deleteError) { toast.error("Failed to remove pending payment request"); return; }

      const { error: billError } = await supabase.from("bills").update({ status: "Pending" }).eq("id", bill.id);
      if (billError) { toast.error("Failed to update bill"); return; }

      toast.success("Pending payment request removed");
      fetchData();
      return;
    }

    const { data: createdPayment, error: paymentError } = await supabase.from("payments").insert({
      project_id: bill.project_id || null,
      bill_number: bill.bill_number,
      amount: bill.payable_amount ?? bill.amount,
      date: new Date().toISOString().split("T")[0],
      status: "Pending",
    } as any).select("id").single();

    if (paymentError || !createdPayment) { toast.error("Failed to create payment request"); return; }

    const { error: billError } = await supabase.from("bills").update({ status: "Payment Pending" }).eq("id", bill.id);
    if (billError) { toast.error("Failed to update bill"); return; }

    toast.success("Payment request created for approval");
    fetchData();
  };

  const { retentionAmount: previewRetention, payableAmount: previewPayable } = computedRetention();
  const editPreview = computedEditRetention();

  return (
    <div className="space-y-6">
      <PageHeader title="Client Billing" description="Manage client bills and invoices">
        {canEdit && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> New Bill</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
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
              <div className="space-y-1.5">
                <Label>Bill Amount (₹)</Label>
                <Input type="number" placeholder="2500000" value={bAmount} onChange={e => setBAmount(e.target.value)} />
              </div>

              <div className="space-y-2">
                <Label>Retention Deduction</Label>
                <Tabs value={bRetentionMode} onValueChange={(v) => setBRetentionMode(v as "percent" | "manual")}>
                  <TabsList className="w-full">
                    <TabsTrigger value="percent" className="flex-1">By Percentage (%)</TabsTrigger>
                    <TabsTrigger value="manual" className="flex-1">Manual Amount (₹)</TabsTrigger>
                  </TabsList>
                </Tabs>
                {bRetentionMode === "percent" ? (
                  <Input type="number" placeholder="10" value={bRetention} onChange={e => setBRetention(e.target.value)} />
                ) : (
                  <Input type="number" placeholder="Enter retention amount" value={bRetentionManual} onChange={e => setBRetentionManual(e.target.value)} />
                )}
                {Number(bAmount) > 0 && (
                  <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded-lg space-y-0.5">
                    <div className="flex justify-between"><span>Bill Amount</span><span className="font-medium">{fmt(Number(bAmount))}</span></div>
                    <div className="flex justify-between"><span>Retention</span><span className="font-medium text-warning">− {fmt(previewRetention)}</span></div>
                    <div className="flex justify-between border-t border-border pt-1 mt-1"><span className="font-semibold">Payable</span><span className="font-bold text-primary">{fmt(previewPayable)}</span></div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Input placeholder="Optional notes" value={bNotes} onChange={e => setBNotes(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={bStatus} onValueChange={setBStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Received">Received Now</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button className="w-full" onClick={handleAdd}>Create Bill</Button>
            </div>
          </DialogContent>
        </Dialog>
        )}
      </PageHeader>

      {/* Edit Bill Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit Bill — {editBill?.bill_number}</DialogTitle></DialogHeader>
          {editBill && (
            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label>Bill Amount (₹)</Label>
                <Input type="number" value={editAmount} onChange={e => setEditAmount(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Retention Deduction</Label>
                <Tabs value={editRetentionMode} onValueChange={(v) => setEditRetentionMode(v as "percent" | "manual")}>
                  <TabsList className="w-full">
                    <TabsTrigger value="percent" className="flex-1">By Percentage (%)</TabsTrigger>
                    <TabsTrigger value="manual" className="flex-1">Manual Amount (₹)</TabsTrigger>
                  </TabsList>
                </Tabs>
                {editRetentionMode === "percent" ? (
                  <Input type="number" placeholder="10" value={editRetention} onChange={e => setEditRetention(e.target.value)} />
                ) : (
                  <Input type="number" placeholder="Enter retention amount" value={editRetentionManual} onChange={e => setEditRetentionManual(e.target.value)} />
                )}
                {Number(editAmount) > 0 && (
                  <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded-lg space-y-0.5">
                    <div className="flex justify-between"><span>Bill Amount</span><span className="font-medium">{fmt(Number(editAmount))}</span></div>
                    <div className="flex justify-between"><span>Retention</span><span className="font-medium text-warning">− {fmt(editPreview.retentionAmount)}</span></div>
                    <div className="flex justify-between border-t border-border pt-1 mt-1"><span className="font-semibold">Payable</span><span className="font-bold text-primary">{fmt(editPreview.payableAmount)}</span></div>
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Input placeholder="Optional notes" value={editNotes} onChange={e => setEditNotes(e.target.value)} />
              </div>
              <Button className="w-full" onClick={handleEdit}>Update Bill</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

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
                <button onClick={() => handleStatusToggle(item)}>
                  <StatusBadge status={item.collectionStatus} />
                </button>
              ) : (
                <StatusBadge status={item.collectionStatus} />
              )
            )},
            { key: "actions", label: "", render: (item: any) => canEdit ? (
              <Button variant="ghost" size="sm" onClick={() => openEditDialog(item)}>
                <Pencil className="w-3.5 h-3.5" />
              </Button>
            ) : null },
          ]}
          data={bills}
        />
      )}
    </div>
  );
}
