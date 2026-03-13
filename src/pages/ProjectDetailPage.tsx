import { useState, useEffect, useRef } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Receipt, CreditCard, Landmark, ArrowLeft,
  TrendingUp, Calendar, Wrench, Plus, Truck, Image as ImageIcon,
  Upload, Check, X, Trash2, Download
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { Tables } from "@/integrations/supabase/types";
import { postLedger, rentalPaymentLedger, rentalAdvanceLedger } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";
import jsPDF from "jspdf";
import "jspdf-autotable";

type Project = Tables<"projects">;
type Expense = Tables<"expenses">;
type Payment = Tables<"payments">;
type EquipmentRental = Tables<"equipment_rentals"> & { payments: Tables<"rental_payments">[]; totalPaid: number };
type WorkLog = Tables<"work_logs"> & { images: Tables<"work_log_images">[] };

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function ProjectDetailPage() {
  const { id } = useParams();
  const { canAdmin, role } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [rentals, setRentals] = useState<EquipmentRental[]>([]);
  const [workLogs, setWorkLogs] = useState<WorkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [ledgerSummary, setLedgerSummary] = useState({ totalBilled: 0, expenses: 0, vendorPayments: 0, borrowingCharges: 0, interest: 0, clientPayments: 0, retentionReleased: 0, retentionHeld: 0, fundAllocated: 0, processingCharges: 0, bankCharges: 0, penaltyCharges: 0, equipmentRental: 0 });
  const [fundAllocDetails, setFundAllocDetails] = useState<any[]>([]);
  const [interestDetails, setInterestDetails] = useState<any[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [selectedRental, setSelectedRental] = useState<EquipmentRental | null>(null);

  // Work log form
  const [addLogOpen, setAddLogOpen] = useState(false);
  const [logDate, setLogDate] = useState(new Date().toISOString().split("T")[0]);
  const [logDescription, setLogDescription] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadLogId, setUploadLogId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Add rental form
  const [addRentalOpen, setAddRentalOpen] = useState(false);
  const [rName, setRName] = useState("");
  const [rVendor, setRVendor] = useState("");
  const [rType, setRType] = useState("monthly");
  const [rRate, setRRate] = useState("");
  const [rAdvance, setRAdvance] = useState("");
  const [rStart, setRStart] = useState("");
  const [rEnd, setREnd] = useState("");

  // Add rental payment form
  const [rpAmount, setRpAmount] = useState("");
  const [rpDate, setRpDate] = useState(new Date().toISOString().split("T")[0]);
  const [rpNote, setRpNote] = useState("");
  const [showRpForm, setShowRpForm] = useState(false);

  const fetchData = async () => {
    if (!id) return;
    setLoading(true);
    const [{ data: proj }, { data: exp }, { data: pay }, { data: rentData }, { data: rpData }, { data: wl }, { data: wli }, { data: ledger }, { data: faData }, { data: intData }] = await Promise.all([
      supabase.from("projects").select("*").eq("id", id).single(),
      supabase.from("expenses").select("*").eq("project_id", id).order("date", { ascending: false }),
      supabase.from("payments").select("*").eq("project_id", id).order("date", { ascending: false }),
      supabase.from("equipment_rentals").select("*").eq("project_id", id).order("start_date"),
      supabase.from("rental_payments").select("*"),
      supabase.from("work_logs").select("*").eq("project_id", id).order("date", { ascending: false }),
      supabase.from("work_log_images").select("*"),
      supabase.from("ledger_entries").select("transaction_type, debit_account, credit_account, amount, description, date, reference_module").eq("project_id", id).order("date", { ascending: false }),
      supabase.from("fund_allocations").select("*, borrowings(lender, type, monthly_rate)").eq("project_id", id).order("date", { ascending: false }),
      supabase.from("interest_entries").select("*, borrowings(lender)").eq("project_id", id).order("period_end", { ascending: false }),
    ]);
    setProject(proj);
    setExpenses(exp || []);
    setPayments(pay || []);
    setFundAllocDetails(faData || []);
    setInterestDetails(intData || []);
    setLedgerEntries(ledger || []);

    const rpByRental = (rpData || []).reduce<Record<string, Tables<"rental_payments">[]>>((acc, rp) => {
      (acc[rp.rental_id] = acc[rp.rental_id] || []).push(rp);
      return acc;
    }, {});
    setRentals((rentData || []).map(r => ({
      ...r,
      payments: rpByRental[r.id] || [],
      totalPaid: (rpByRental[r.id] || []).reduce((s, p) => s + p.amount, 0),
    })));

    const imgByLog = (wli || []).reduce<Record<string, Tables<"work_log_images">[]>>((acc, img) => {
      (acc[img.work_log_id] = acc[img.work_log_id] || []).push(img);
      return acc;
    }, {});
    setWorkLogs((wl || []).map(l => ({ ...l, images: imgByLog[l.id] || [] })));

    const ls = { totalBilled: 0, expenses: 0, vendorPayments: 0, borrowingCharges: 0, interest: 0, clientPayments: 0, retentionReleased: 0, retentionHeld: 0, fundAllocated: 0, processingCharges: 0, bankCharges: 0, penaltyCharges: 0, equipmentRental: 0 };
    (ledger || []).forEach(e => {
      const amt = e.amount || 0;
      switch (e.transaction_type) {
        case "Client Bill": ls.totalBilled += amt; break;
        case "Retention Deduction": ls.totalBilled += amt; ls.retentionHeld += amt; break;
        case "Expense":
          ls.expenses += amt;
          if (e.debit_account === "Processing Charge Expense") ls.processingCharges += amt;
          else if (e.debit_account === "Bank Charges Expense") ls.bankCharges += amt;
          else if (e.debit_account === "Penalty Expense") ls.penaltyCharges += amt;
          break;
        case "Vendor Payment": ls.vendorPayments += amt; break;
        case "Borrowing": case "Credit Card Withdrawal":
          if (e.debit_account !== "Cash Account") ls.borrowingCharges += amt; break;
        case "Borrowing Interest": ls.interest += amt; break;
        case "Client Payment": ls.clientPayments += amt; break;
        case "Retention Release": ls.retentionReleased += amt; break;
        case "Fund Allocation": ls.fundAllocated += amt; break;
        case "Equipment Rental": ls.equipmentRental += amt; break;
      }
    });
    setLedgerSummary(ls);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [id]);

  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const totalRentalAdvance = rentals.reduce((s, r) => s + (r.advance_paid || 0), 0);
  const totalRentalPaid = rentals.reduce((s, r) => s + r.totalPaid, 0);
  const totalRentalCost = totalRentalPaid + totalRentalAdvance;
  // Use ledger rental if available, otherwise use direct rental data (for existing records without ledger entries)
  const rentalInLedger = ledgerSummary.equipmentRental;
  const effectiveRentalCost = rentalInLedger > 0 ? rentalInLedger : totalRentalCost;
  const totalInvested = ledgerSummary.expenses + ledgerSummary.vendorPayments + ledgerSummary.borrowingCharges + ledgerSummary.interest + effectiveRentalCost;
  const totalReceived = ledgerSummary.clientPayments + ledgerSummary.retentionReleased;
  const projectProfit = totalReceived - totalInvested;

  // Work log handlers
  const handleAddLog = async () => {
    if (!logDescription) { toast.error("Enter description"); return; }
    const { error } = await supabase.from("work_logs").insert({
      project_id: id,
      date: logDate,
      description: logDescription,
      status: "Pending",
    });
    if (error) { toast.error("Failed to add work log"); return; }
    toast.success("Work log added");
    setAddLogOpen(false);
    setLogDescription("");
    fetchData();
  };

  const handleStatusChange = async (logId: string, newStatus: string) => {
    const { error } = await supabase.from("work_logs").update({ status: newStatus }).eq("id", logId);
    if (error) { toast.error("Failed"); return; }
    toast.success(`Work log ${newStatus.toLowerCase()}`);
    fetchData();
  };

  const handleDeleteLog = async (logId: string) => {
    await supabase.from("work_log_images").delete().eq("work_log_id", logId);
    await supabase.from("work_logs").delete().eq("id", logId);
    toast.success("Work log deleted");
    fetchData();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !uploadLogId) return;
    setUploading(true);
    const files = Array.from(e.target.files);
    for (const file of files) {
      const ext = file.name.split(".").pop();
      const filePath = `${uploadLogId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadError } = await supabase.storage.from("work-log-images").upload(filePath, file);
      if (uploadError) { toast.error(`Failed to upload ${file.name}`); continue; }
      const { data: { publicUrl } } = supabase.storage.from("work-log-images").getPublicUrl(filePath);
      await supabase.from("work_log_images").insert({ work_log_id: uploadLogId, image_url: publicUrl, caption: file.name });
    }
    setUploading(false);
    setUploadLogId(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    toast.success(`${files.length} image(s) uploaded`);
    fetchData();
  };

  const triggerUpload = (logId: string) => {
    setUploadLogId(logId);
    setTimeout(() => fileInputRef.current?.click(), 100);
  };

  const handleAddRental = async () => {
    if (!rName) { toast.error("Enter equipment name"); return; }
    const { data, error } = await supabase.from("equipment_rentals").insert({
      project_id: id,
      equipment_name: rName,
      vendor: rVendor || null,
      rental_type: rType,
      rate_amount: Number(rRate) || 0,
      advance_paid: Number(rAdvance) || 0,
      start_date: rStart || null,
      end_date: rEnd || null,
    }).select().single();
    if (error || !data) { toast.error("Failed to add rental"); return; }
    // Post ledger entry for advance payment
    if (Number(rAdvance) > 0) {
      await postLedger(rentalAdvanceLedger({
        id: data.id, date: rStart || new Date().toISOString().split("T")[0],
        project_id: id, amount: Number(rAdvance), equipment_name: rName,
      }));
    }
    toast.success("Equipment rental added");
    setAddRentalOpen(false);
    setRName(""); setRVendor(""); setRRate(""); setRAdvance(""); setRStart(""); setREnd("");
    fetchData();
  };

  const handleAddRentalPayment = async () => {
    if (!selectedRental || !rpAmount || Number(rpAmount) <= 0) {
      toast.error("Enter valid amount"); return;
    }
    const { data, error } = await supabase.from("rental_payments").insert({
      rental_id: selectedRental.id,
      amount: Number(rpAmount),
      date: rpDate,
      note: rpNote || null,
    }).select().single();
    if (error || !data) { toast.error("Failed to add payment"); return; }
    // Post ledger entry for rental payment
    await postLedger(rentalPaymentLedger({
      id: data.id, date: rpDate, project_id: selectedRental.project_id,
      amount: Number(rpAmount), equipment_name: selectedRental.equipment_name,
      note: rpNote || null,
    }));
    toast.success("Payment recorded");
    setRpAmount(""); setRpNote(""); setShowRpForm(false);
    await fetchData();
  };

  const exportToPDF = () => {
    if (!project) return;
    const doc = new jsPDF();
    const fmtVal = (n: number) => "Rs " + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
    doc.setFontSize(16);
    doc.text(`Financial Summary: ${project.name}`, 14, 20);
    doc.setFontSize(10);
    doc.text(`Client: ${project.client || "—"} | Location: ${project.location || "—"}`, 14, 28);
    doc.text(`Generated: ${new Date().toLocaleDateString("en-IN")}`, 14, 34);

    const directExp = ledgerSummary.expenses - ledgerSummary.processingCharges - ledgerSummary.bankCharges - ledgerSummary.penaltyCharges;
    const borrowingChargesTotal = ledgerSummary.processingCharges + ledgerSummary.bankCharges + ledgerSummary.penaltyCharges;

    (doc as any).autoTable({
      startY: 42,
      head: [["Category", "Amount"]],
      body: [
        ["Direct Expenses", fmtVal(directExp)],
        ["Vendor Payments", fmtVal(ledgerSummary.vendorPayments)],
        ["Borrowing Charges", fmtVal(borrowingChargesTotal)],
        ["Interest", fmtVal(ledgerSummary.interest)],
        ["Total Invested", fmtVal(totalInvested)],
        ["", ""],
        ["Client Payments Received", fmtVal(ledgerSummary.clientPayments)],
        ["Retention Released", fmtVal(ledgerSummary.retentionReleased)],
        ["Total Received", fmtVal(totalReceived)],
        ["", ""],
        [projectProfit >= 0 ? "Net Profit" : "Net Loss", fmtVal(Math.abs(projectProfit))],
      ],
      theme: "grid",
      headStyles: { fillColor: [41, 128, 185] },
    });

    if (fundAllocDetails.length > 0) {
      const lastY = (doc as any).lastAutoTable.finalY + 10;
      doc.setFontSize(12);
      doc.text("Fund Allocations", 14, lastY);
      (doc as any).autoTable({
        startY: lastY + 4,
        head: [["Source", "Date", "Amount"]],
        body: fundAllocDetails.map((fa: any) => [fa.borrowings?.lender || "—", fa.date, fmtVal(fa.amount)]),
        theme: "grid",
        headStyles: { fillColor: [41, 128, 185] },
      });
    }

    doc.save(`${project.name}-financials.pdf`);
    toast.success("PDF exported");
  };

  const exportToCSV = () => {
    if (!project) return;
    const directExp = ledgerSummary.expenses - ledgerSummary.processingCharges - ledgerSummary.bankCharges - ledgerSummary.penaltyCharges;
    const borrowingChargesTotal = ledgerSummary.processingCharges + ledgerSummary.bankCharges + ledgerSummary.penaltyCharges;
    const rows = [
      ["Category", "Amount"],
      ["Direct Expenses", directExp],
      ["Vendor Payments", ledgerSummary.vendorPayments],
      ["Borrowing Charges", borrowingChargesTotal],
      ["Interest", ledgerSummary.interest],
      ["Total Invested", totalInvested],
      [""],
      ["Client Payments Received", ledgerSummary.clientPayments],
      ["Retention Released", ledgerSummary.retentionReleased],
      ["Total Received", totalReceived],
      [""],
      [projectProfit >= 0 ? "Net Profit" : "Net Loss", Math.abs(projectProfit)],
      [""],
      ["Fund Allocations"],
      ["Source", "Date", "Amount"],
      ...fundAllocDetails.map((fa: any) => [fa.borrowings?.lender || "—", fa.date, fa.amount]),
      [""],
      ["Interest Entries"],
      ["Source", "Period", "Rate", "Principal", "Amount"],
      ...interestDetails.map((ie: any) => [ie.borrowings?.lender || "—", `${ie.period_start} to ${ie.period_end}`, `${ie.rate_used}%`, ie.principal_used, ie.amount]),
    ];
    const csv = rows.map(r => (r as any[]).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name}-financials.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exported");
  };

  useEffect(() => {
    if (selectedRental) {
      const updated = rentals.find(r => r.id === selectedRental.id);
      if (updated) setSelectedRental(updated);
    }
  }, [rentals]);

  if (loading) return <div className="p-6 text-center text-muted-foreground">Loading...</div>;
  if (!project) return <div className="p-6 text-center text-muted-foreground">Project not found</div>;

  // Determine what tabs to show based on role
  const canApprove = role === "admin" || role === "manager";
  const showFinancials = canAdmin;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/projects">
          <Button variant="ghost" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
        </Link>
        <PageHeader title={project.name} description={`${project.client || ""} • ${project.location || ""}`} className="mb-0" />
      </div>

      {/* Project Info */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        {showFinancials && (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Contract Value</p>
            <p className="font-semibold">{fmt(project.contract_value || 0)}</p>
          </div>
        )}
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Status</p>
          <Select
            value={project.status || "Not Started"}
            onValueChange={async (val) => {
              const { error } = await supabase.from("projects").update({ status: val, updated_at: new Date().toISOString() }).eq("id", project.id);
              if (error) { toast.error("Failed to update status"); return; }
              setProject({ ...project, status: val, updated_at: new Date().toISOString() });
              toast.success(`Status updated to "${val}"`);
            }}
          >
            <SelectTrigger className="h-7 w-auto text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["Not Started", "Active", "On Hold", "Completed", "Cancelled"].map(s => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Start Date</p>
          <p className="font-medium">{project.start_date || "—"}</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Expected End</p>
          <p className="font-medium">{project.end_date || "—"}</p>
        </div>
      </div>

      {/* Financial Summary – Admin only */}
      {showFinancials && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard title="Total Invested" value={fmt(totalInvested)} icon={Receipt} variant="warning" subtitle={`Exp: ${fmt(ledgerSummary.expenses)} + Rental: ${fmt(effectiveRentalCost)} + Vendor: ${fmt(ledgerSummary.vendorPayments)}`} />
          <StatCard title="Total Received" value={fmt(totalReceived)} icon={CreditCard} variant="success" subtitle={`Payments: ${fmt(ledgerSummary.clientPayments)}`} />
          <StatCard title="Total Billed" value={fmt(ledgerSummary.totalBilled)} icon={Landmark} variant="accent" subtitle={`Retention held: ${fmt(ledgerSummary.retentionHeld - ledgerSummary.retentionReleased)}`} />
          <StatCard title="Equipment Rentals" value={fmt(totalRentalPaid + totalRentalAdvance)} icon={Truck} variant="default" subtitle={`Advance: ${fmt(totalRentalAdvance)}`} />
          <StatCard title={projectProfit >= 0 ? "Profit" : "Loss"} value={fmt(Math.abs(projectProfit))} icon={TrendingUp} variant={projectProfit >= 0 ? "success" : "warning"} />
        </div>
      )}

      {/* Hidden file input */}
      <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} />

      {/* Tabs */}
      <Tabs defaultValue="worklogs">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="worklogs">Work Logs</TabsTrigger>
          {showFinancials && <TabsTrigger value="financials">Financials</TabsTrigger>}
          {showFinancials && <TabsTrigger value="expenses">Expenses</TabsTrigger>}
          {showFinancials && <TabsTrigger value="payments">Payments</TabsTrigger>}
          {showFinancials && <TabsTrigger value="equipment">Equipment Rentals</TabsTrigger>}
        </TabsList>

        {/* Work Logs Tab – visible to all roles */}
        <TabsContent value="worklogs" className="mt-4 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold">Work Progress</h3>
            <Dialog open={addLogOpen} onOpenChange={setAddLogOpen}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="w-4 h-4 mr-1" /> Add Work Log</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Work Log</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label>Date</Label>
                    <Input type="date" value={logDate} onChange={e => setLogDate(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea placeholder="Work done today..." value={logDescription} onChange={e => setLogDescription(e.target.value)} />
                  </div>
                  <Button className="w-full" onClick={handleAddLog}>Add Work Log</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {workLogs.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No work logs for this project</p>
          ) : (
            <div className="space-y-4">
              {workLogs.map((log) => (
                <Card key={log.id} className="animate-fade-in">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">{log.date}</span>
                          <StatusBadge status={log.status || "Pending"} />
                        </div>
                        <p className="text-sm">{log.description}</p>
                        {log.images.length > 0 && (
                          <Badge variant="outline" className="text-xs">
                            <ImageIcon className="w-3 h-3 mr-1" /> {log.images.length} photos
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {/* All roles can upload images */}
                        <Button variant="ghost" size="icon" className="h-8 w-8" title="Upload images" disabled={uploading} onClick={() => triggerUpload(log.id)}>
                          <Upload className="w-4 h-4" />
                        </Button>
                        {/* Admin + Manager can approve */}
                        {canApprove && log.status === "Pending" && (
                          <>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-success hover:text-success hover:bg-success/10" title="Approve" onClick={() => handleStatusChange(log.id, "Approved")}>
                              <Check className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10" title="Reject" onClick={() => handleStatusChange(log.id, "Rejected")}>
                              <X className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                        {canAdmin && (
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10" title="Delete" onClick={() => handleDeleteLog(log.id)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                    {log.images.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {log.images.map((img, idx) => (
                          <div
                            key={img.id}
                            className="aspect-square rounded-lg overflow-hidden cursor-pointer border border-border hover:border-primary/50 transition-colors"
                            onClick={() => setSelectedImage(img.image_url)}
                          >
                            <img src={img.image_url} alt={img.caption || `Photo ${idx + 1}`} className="w-full h-full object-cover hover:scale-105 transition-transform" loading="lazy" />
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ─── Financials Tab ─── */}
        {showFinancials && (
          <TabsContent value="financials" className="mt-4 space-y-6">
            {/* Export buttons */}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={exportToPDF}>
                <Download className="w-4 h-4 mr-1" /> PDF
              </Button>
              <Button variant="outline" size="sm" onClick={exportToCSV}>
                <Download className="w-4 h-4 mr-1" /> CSV
              </Button>
            </div>
            {/* P&L Hero */}
            <Card className={projectProfit >= 0 ? "bg-success/5 border-success/20" : "bg-destructive/5 border-destructive/20"}>
              <CardContent className="p-5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className={`p-3 rounded-xl ${projectProfit >= 0 ? "bg-success/10" : "bg-destructive/10"}`}>
                      <TrendingUp className={`w-7 h-7 ${projectProfit >= 0 ? "text-success" : "text-destructive"}`} />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{projectProfit >= 0 ? "Net Profit" : "Net Loss"}</p>
                      <p className={`text-3xl font-bold ${projectProfit >= 0 ? "text-success" : "text-destructive"}`}>{fmt(Math.abs(projectProfit))}</p>
                      <p className="text-xs text-muted-foreground mt-1">Received {fmt(totalReceived)} − Invested {fmt(totalInvested)}</p>
                    </div>
                  </div>
                  <div className="flex gap-6 text-sm">
                    <div className="text-center"><p className="text-xs text-muted-foreground">Total Billed</p><p className="text-lg font-bold">{fmt(ledgerSummary.totalBilled)}</p></div>
                    <div className="text-center"><p className="text-xs text-muted-foreground">Contract Value</p><p className="text-lg font-bold">{fmt(project?.contract_value || 0)}</p></div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Fund Allocations */}
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Landmark className="w-4 h-4" /> Fund Allocations from Borrowings</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {fundAllocDetails.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No funds allocated from borrowings</p>
                ) : (
                  <>
                    {fundAllocDetails.map((fa: any) => (
                      <div key={fa.id} className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                        <div>
                          <p className="text-sm font-medium">{fa.borrowings?.lender || "Unknown"}</p>
                          <p className="text-xs text-muted-foreground">{fa.date}{fa.note ? ` — ${fa.note}` : ""}</p>
                        </div>
                        <span className="font-bold text-sm text-primary">{fmt(fa.amount)}</span>
                      </div>
                    ))}
                    <div className="flex justify-end font-bold text-sm px-3">Total: {fmt(fundAllocDetails.reduce((s: number, f: any) => s + f.amount, 0))}</div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Proportional Charges */}
            {(ledgerSummary.processingCharges > 0 || ledgerSummary.bankCharges > 0 || ledgerSummary.penaltyCharges > 0) && (
              <Card className="border-warning/20">
                <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2 text-warning"><Receipt className="w-4 h-4" /> Proportional Borrowing Charges</CardTitle></CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-3">
                    {ledgerSummary.processingCharges > 0 && <div className="p-3 rounded-lg bg-warning/5 text-center"><p className="text-xs text-muted-foreground">Processing Fee</p><p className="text-lg font-bold text-warning">{fmt(ledgerSummary.processingCharges)}</p></div>}
                    {ledgerSummary.bankCharges > 0 && <div className="p-3 rounded-lg bg-warning/5 text-center"><p className="text-xs text-muted-foreground">Bank Charges</p><p className="text-lg font-bold text-warning">{fmt(ledgerSummary.bankCharges)}</p></div>}
                    {ledgerSummary.penaltyCharges > 0 && <div className="p-3 rounded-lg bg-warning/5 text-center"><p className="text-xs text-muted-foreground">Penalty</p><p className="text-lg font-bold text-warning">{fmt(ledgerSummary.penaltyCharges)}</p></div>}
                  </div>
                  <div className="flex justify-end font-bold text-sm px-3 mt-3 text-warning">Total: {fmt(ledgerSummary.processingCharges + ledgerSummary.bankCharges + ledgerSummary.penaltyCharges)}</div>
                </CardContent>
              </Card>
            )}

            {/* Interest */}
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><CreditCard className="w-4 h-4" /> Interest Charged</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {interestDetails.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No interest recorded</p>
                ) : (
                  <>
                    {interestDetails.map((ie: any) => (
                      <div key={ie.id} className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50">
                        <div>
                          <p className="text-sm font-medium">{ie.borrowings?.lender || "Unknown"}</p>
                          <p className="text-xs text-muted-foreground">{ie.period_start} → {ie.period_end} • {ie.rate_used}% • Principal: {fmt(ie.principal_used)}</p>
                        </div>
                        <span className="font-bold text-sm text-destructive">{fmt(ie.amount)}</span>
                      </div>
                    ))}
                    <div className="flex justify-end font-bold text-sm px-3 text-destructive">Total: {fmt(ledgerSummary.interest)}</div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Complete Cost Breakdown */}
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Complete Cost Breakdown</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-destructive/5"><span className="text-sm font-medium">Direct Expenses</span><span className="font-bold text-destructive">{fmt(ledgerSummary.expenses - ledgerSummary.processingCharges - ledgerSummary.bankCharges - ledgerSummary.penaltyCharges)}</span></div>
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-destructive/5"><span className="text-sm font-medium">Equipment Rentals</span><span className="font-bold text-destructive">{fmt(effectiveRentalCost)}</span></div>
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-destructive/5"><span className="text-sm font-medium">Vendor/Contract Payments</span><span className="font-bold text-destructive">{fmt(ledgerSummary.vendorPayments)}</span></div>
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-warning/5"><span className="text-sm font-medium">Borrowing Charges</span><span className="font-bold text-warning">{fmt(ledgerSummary.processingCharges + ledgerSummary.bankCharges + ledgerSummary.penaltyCharges)}</span></div>
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-warning/5"><span className="text-sm font-medium">Interest</span><span className="font-bold text-warning">{fmt(ledgerSummary.interest)}</span></div>
                  <Separator />
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-destructive/10 font-bold"><span className="text-sm">Total Invested</span><span className="text-destructive">{fmt(totalInvested)}</span></div>
                  <div className="mt-4" />
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-success/5"><span className="text-sm font-medium">Client Payments Received</span><span className="font-bold text-success">{fmt(ledgerSummary.clientPayments)}</span></div>
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-success/5"><span className="text-sm font-medium">Retention Released</span><span className="font-bold text-success">{fmt(ledgerSummary.retentionReleased)}</span></div>
                  <Separator />
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-success/10 font-bold"><span className="text-sm">Total Received</span><span className="text-success">{fmt(totalReceived)}</span></div>
                  <div className="mt-4" />
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50"><span className="text-sm font-medium">Retention Still Held</span><span className="font-bold">{fmt(ledgerSummary.retentionHeld - ledgerSummary.retentionReleased)}</span></div>
                  <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-muted/50"><span className="text-sm font-medium">Receivable from Client</span><span className="font-bold">{fmt(ledgerSummary.totalBilled - ledgerSummary.clientPayments - ledgerSummary.retentionHeld)}</span></div>
                  <Separator />
                  <div className={`flex justify-between items-center py-3 px-4 rounded-lg font-bold text-lg ${projectProfit >= 0 ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                    <span>{projectProfit >= 0 ? "Net Profit" : "Net Loss"}</span>
                    <span>{fmt(Math.abs(projectProfit))}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {showFinancials && (
          <TabsContent value="expenses" className="mt-4">
            {expenses.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No expenses recorded for this project</p>
            ) : (
              <DataTable
                columns={[
                  { key: "date", label: "Date" },
                  { key: "category", label: "Category" },
                  { key: "description", label: "Description" },
                  { key: "amount", label: "Amount", render: (item: any) => fmt(item.amount) },
                ]}
                data={expenses}
              />
            )}
          </TabsContent>
        )}

        {showFinancials && (
          <TabsContent value="payments" className="mt-4">
            {payments.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No payments recorded for this project</p>
            ) : (
              <DataTable
                columns={[
                  { key: "bill_number", label: "Bill #" },
                  { key: "date", label: "Date" },
                  { key: "amount", label: "Amount", render: (item: any) => fmt(item.amount) },
                  { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status || "Pending"} /> },
                ]}
                data={payments}
              />
            )}
          </TabsContent>
        )}

        {/* Equipment Rentals Tab – Admin only */}
        {showFinancials && (
          <TabsContent value="equipment" className="mt-4 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold">Rented Machines & Equipment</h3>
              <Dialog open={addRentalOpen} onOpenChange={setAddRentalOpen}>
                <DialogTrigger asChild>
                  <Button size="sm"><Plus className="w-4 h-4 mr-1" /> Add Rental</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Add Equipment Rental</DialogTitle></DialogHeader>
                  <div className="space-y-3 py-4">
                    <div className="space-y-1.5"><Label>Equipment Name</Label><Input placeholder="e.g. JCB Excavator" value={rName} onChange={e => setRName(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>Vendor</Label><Input placeholder="e.g. Kumar Rentals" value={rVendor} onChange={e => setRVendor(e.target.value)} /></div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Rental Type</Label>
                        <Select value={rType} onValueChange={setRType}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="monthly">Monthly</SelectItem>
                            <SelectItem value="daily">Daily</SelectItem>
                            <SelectItem value="lumpsum">Lumpsum</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5"><Label>Rate (₹)</Label><Input type="number" placeholder="85000" value={rRate} onChange={e => setRRate(e.target.value)} /></div>
                    </div>
                    <div className="space-y-1.5"><Label>Advance Paid (₹)</Label><Input type="number" placeholder="0" value={rAdvance} onChange={e => setRAdvance(e.target.value)} /></div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label>Start Date</Label><Input type="date" value={rStart} onChange={e => setRStart(e.target.value)} /></div>
                      <div className="space-y-1.5"><Label>End Date</Label><Input type="date" value={rEnd} onChange={e => setREnd(e.target.value)} /></div>
                    </div>
                    <Button className="w-full" onClick={handleAddRental}>Add Rental</Button>
                  </div>
                </DialogContent>
              </Dialog>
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
                <p className="text-xs text-muted-foreground">Total Cost</p>
                <p className="text-lg font-bold text-primary">{fmt(totalRentalAdvance + totalRentalPaid)}</p>
              </div>
            </div>

            {rentals.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No equipment rentals for this project</p>
            ) : (
              <div className="space-y-3">
                {rentals.map((rental) => (
                  <Card
                    key={rental.id}
                    className="cursor-pointer hover:border-primary/30 transition-colors"
                    onClick={() => { setSelectedRental(rental); setShowRpForm(false); }}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Wrench className="w-4 h-4 text-primary flex-shrink-0" />
                            <span className="font-semibold text-sm">{rental.equipment_name}</span>
                            <StatusBadge status={rental.status === "Active" ? "In Progress" : "Completed"} />
                          </div>
                          <p className="text-xs text-muted-foreground">Vendor: {rental.vendor || "—"}</p>
                          <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                            <span>{rental.start_date || "—"} → {rental.end_date || "—"}</span>
                            <span>
                              {rental.rental_type === "monthly" ? `${fmt(rental.rate_amount || 0)}/month` :
                               rental.rental_type === "daily" ? `${fmt(rental.rate_amount || 0)}/day` :
                               `Lumpsum: ${fmt(rental.rate_amount || 0)}`}
                            </span>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-xs text-muted-foreground">Total Paid</p>
                          <p className="font-bold text-sm">{fmt(rental.totalPaid)}</p>
                          {(rental.advance_paid || 0) > 0 && (
                            <p className="text-xs text-muted-foreground">Adv: {fmt(rental.advance_paid || 0)}</p>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>

      {/* Image Preview */}
      <Dialog open={!!selectedImage} onOpenChange={(o) => !o && setSelectedImage(null)}>
        <DialogContent className="max-w-3xl p-2">
          {selectedImage && (
            <img src={selectedImage} alt="Work log photo" className="w-full h-auto rounded-lg" />
          )}
        </DialogContent>
      </Dialog>

      {/* Equipment Rental Detail */}
      <Dialog open={!!selectedRental} onOpenChange={(o) => { if (!o) { setSelectedRental(null); setShowRpForm(false); } }}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          {selectedRental && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Wrench className="w-5 h-5" /> {selectedRental.equipment_name}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="text-sm space-y-2">
                  <div className="flex justify-between"><span className="text-muted-foreground">Vendor</span><span className="font-medium">{selectedRental.vendor || "—"}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Rental Type</span><span className="font-medium capitalize">{selectedRental.rental_type}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Rate</span><span className="font-medium">{fmt(selectedRental.rate_amount || 0)}/{selectedRental.rental_type === "monthly" ? "month" : selectedRental.rental_type === "daily" ? "day" : "total"}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Period</span><span className="font-medium">{selectedRental.start_date || "—"} → {selectedRental.end_date || "—"}</span></div>
                </div>

                <Separator />

                <div className="grid grid-cols-3 gap-3 text-sm text-center">
                  <div className="p-2 rounded-lg bg-accent/5">
                    <p className="text-xs text-muted-foreground">Advance</p>
                    <p className="font-bold">{fmt(selectedRental.advance_paid || 0)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-primary/5">
                    <p className="text-xs text-muted-foreground">Rent Paid</p>
                    <p className="font-bold text-primary">{fmt(selectedRental.totalPaid)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-warning/5">
                    <p className="text-xs text-muted-foreground">Grand Total</p>
                    <p className="font-bold text-warning">{fmt((selectedRental.advance_paid || 0) + selectedRental.totalPaid)}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Payment History ({selectedRental.payments.length})</h4>
                  {selectedRental.payments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No payments recorded</p>
                  ) : (
                    <div className="text-sm space-y-1 max-h-40 overflow-y-auto">
                      {selectedRental.payments.map((p) => (
                        <div key={p.id} className="flex justify-between px-3 py-2 rounded bg-muted/50">
                          <div>
                            <span className="text-muted-foreground">{p.date}</span>
                            {p.note && <span className="text-xs text-muted-foreground ml-2">— {p.note}</span>}
                          </div>
                          <span className="font-medium">{fmt(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {showRpForm ? (
                  <div className="space-y-3 p-4 rounded-lg border border-primary/20 bg-primary/5">
                    <h4 className="text-sm font-semibold">Add Payment</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Amount (₹)</Label>
                        <Input type="number" value={rpAmount} onChange={e => setRpAmount(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Date</Label>
                        <Input type="date" value={rpDate} onChange={e => setRpDate(e.target.value)} />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Note</Label>
                      <Input placeholder="e.g. June rent" value={rpNote} onChange={e => setRpNote(e.target.value)} />
                    </div>
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={handleAddRentalPayment}>Record Payment</Button>
                      <Button variant="outline" onClick={() => setShowRpForm(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <Button className="w-full" variant="outline" onClick={() => setShowRpForm(true)}>
                    <Plus className="w-4 h-4 mr-1" /> Add Payment
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
