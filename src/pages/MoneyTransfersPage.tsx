import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Plus, ArrowRight, Wallet, Send, Users, Trash2, User,
  ShoppingBag, Home, Utensils, Car, Banknote
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { postLedger, deleteLedgerByRef } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";
import type { LedgerEntry } from "@/lib/ledger";
import { normalizeSelectValue } from "@/lib/finance";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const TODAY = new Date().toISOString().split("T")[0];

interface Transfer {
  id: string;
  from_person: string;
  to_person: string;
  amount: number;
  date: string;
  purpose: string;
  transfer_type: string;
  project_id: string | null;
  notes: string | null;
  created_at: string;
  added_by: string | null;
  projectName?: string;
}

interface PersonBalance {
  name: string;
  received: number;
  sent: number;
  balance: number;
  personalSpend: number;
  transactions: Transfer[];
}

function transferLedger(t: { id: string; date: string; project_id?: string | null; amount: number; from_person: string; to_person: string; purpose: string }): LedgerEntry[] {
  return [{
    date: t.date,
    project_id: t.project_id,
    transaction_type: "Money Transfer" as const,
    reference_module: "money_transfers",
    reference_id: t.id,
    debit_account: `Cash – ${t.to_person}`,
    credit_account: `Cash – ${t.from_person}`,
    amount: t.amount,
    description: `${t.purpose}: ${t.from_person} → ${t.to_person}`,
  }];
}

const purposeIcons: Record<string, React.ElementType> = {
  "Personal Use": Home,
  "Food/Refreshments": Utensils,
  "Material Purchase": ShoppingBag,
  "Labour Payment": Users,
  "Vehicle/Transport": Car,
  "Repayment to Person": Banknote,
};

export default function MoneyTransfersPage() {
  const { canAdmin, profileName } = useAuth();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const [fromPerson, setFromPerson] = useState("");
  const [toPerson, setToPerson] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(TODAY);
  const [purpose, setPurpose] = useState("Transfer");
  const [transferType, setTransferType] = useState("person_to_person");
  const [projectId, setProjectId] = useState("");
  const [notes, setNotes] = useState("");
  const [useCustomFrom, setUseCustomFrom] = useState(false);
  const [useCustomTo, setUseCustomTo] = useState(false);

  const [filterPerson, setFilterPerson] = useState("all");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: tRows }, { data: proj }, { data: partnerRows }] = await Promise.all([
      supabase.from("money_transfers").select("*").order("date", { ascending: false }),
      supabase.from("projects").select("id, name").order("name"),
      supabase.from("partners").select("id, name").order("name"),
    ]);
    setProjects(proj || []);
    setPartners(partnerRows || []);
    const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));
    setTransfers((tRows || []).map(t => ({
      ...t,
      projectName: t.project_id ? projMap[t.project_id] : undefined,
    })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const personBalances = useMemo(() => {
    const map: Record<string, PersonBalance> = {};
    const ensure = (name: string) => {
      if (!map[name]) map[name] = { name, received: 0, sent: 0, balance: 0, personalSpend: 0, transactions: [] };
    };
    transfers.forEach(t => {
      const isPersonalUse = t.purpose === "Personal Use" || t.transfer_type === "personal_use";
      ensure(t.from_person);
      map[t.from_person].sent += t.amount;
      map[t.from_person].balance -= t.amount;
      map[t.from_person].transactions.push(t);

      if (isPersonalUse) {
        map[t.from_person].personalSpend += t.amount;
        return;
      }

      ensure(t.to_person);
      map[t.to_person].received += t.amount;
      map[t.to_person].balance += t.amount;
      map[t.to_person].transactions.push(t);
    });
    return Object.values(map).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  }, [transfers]);

  const allPersons = useMemo(() => {
    const set = new Set<string>();
    transfers.forEach(t => { set.add(t.from_person); set.add(t.to_person); });
    return Array.from(set).sort();
  }, [transfers]);

  const filteredTransfers = useMemo(() => {
    if (filterPerson === "all") return transfers;
    return transfers.filter(t => t.from_person === filterPerson || t.to_person === filterPerson);
  }, [transfers, filterPerson]);

  const purposeOptions = [
    "Transfer",
    "Personal Use",
    "Site Payment",
    "Material Purchase",
    "Labour Payment",
    "Equipment Hire",
    "Vehicle/Transport",
    "Fuel",
    "Food/Refreshments",
    "Repayment to Person",
    "Other",
  ];

  const typeOptions = [
    { value: "person_to_person", label: "Person → Person" },
    { value: "to_site", label: "Direct Site Payment" },
    { value: "to_vendor", label: "Payment to Vendor/Worker" },
    { value: "personal_use", label: "Personal Use (Own expense)" },
    { value: "reimbursement", label: "Reimbursement" },
  ];

  const handleAdd = async () => {
    const isPersonalUse = transferType === "personal_use" || purpose === "Personal Use";
    if (!fromPerson.trim() || (!isPersonalUse && !toPerson.trim()) || !amount || Number(amount) <= 0) {
      toast.error("Fill sender, receiver and amount"); return;
    }
    const actualType = purpose === "Personal Use" ? "personal_use" : transferType;
    const normalizedToPerson = isPersonalUse ? (toPerson.trim() || "Personal") : toPerson.trim();
    const { data, error } = await supabase.from("money_transfers").insert({
      from_person: fromPerson.trim(),
      to_person: normalizedToPerson,
      amount: Number(amount),
      date,
      purpose,
      transfer_type: actualType,
      project_id: normalizeSelectValue(projectId),
      notes: notes || null,
      added_by: profileName || "Unknown",
    } as any).select().single();
    if (error || !data) { toast.error("Failed to record transfer"); return; }
    await postLedger(transferLedger(data));
    toast.success(`${fmt(Number(amount))} transfer recorded: ${fromPerson} → ${toPerson}`);
    setAddOpen(false);
    setFromPerson(""); setToPerson(""); setAmount(""); setNotes(""); setProjectId(""); setPurpose("Transfer");
    setUseCustomFrom(false); setUseCustomTo(false);
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteLedgerByRef("money_transfers", deleteTarget.id);
    const { error } = await supabase.from("money_transfers").delete().eq("id", deleteTarget.id);
    if (error) { toast.error("Failed to delete"); } else { toast.success("Deleted"); }
    setDeleteTarget(null);
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Money Transfers" description="Track person-to-person money flow, site payments, personal use & cash balances">
        {canAdmin && (
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 mr-1" /> Record Transfer</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Record Money Transfer</DialogTitle></DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="flex items-center gap-2 p-2 rounded-lg bg-primary/5 border border-primary/20">
                  <User className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium">Recording as: <span className="text-primary">{profileName || "You"}</span></span>
                </div>
                <div className="space-y-1.5">
                  <Label>Transfer Type</Label>
                  <Select value={transferType} onValueChange={setTransferType}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {typeOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label>From (Sender)</Label>
                      <button
                        type="button"
                        className="text-[10px] text-primary hover:underline"
                        onClick={() => { setUseCustomFrom(!useCustomFrom); if (!useCustomFrom) setFromPerson(""); }}
                      >
                        {useCustomFrom ? "Select partner" : "Type custom"}
                      </button>
                    </div>
                    {useCustomFrom ? (
                      <Input placeholder="e.g. Vendor name" value={fromPerson} onChange={e => setFromPerson(e.target.value)} />
                    ) : (
                      <Select value={fromPerson} onValueChange={setFromPerson}>
                        <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                        <SelectContent>
                          {partners.map(p => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label>To (Receiver)</Label>
                      <button
                        type="button"
                        className="text-[10px] text-primary hover:underline"
                        onClick={() => { setUseCustomTo(!useCustomTo); if (!useCustomTo) setToPerson(""); }}
                      >
                        {useCustomTo ? "Select partner" : "Type custom"}
                      </button>
                    </div>
                    {useCustomTo ? (
                      <Input placeholder="e.g. Worker name" value={toPerson} onChange={e => setToPerson(e.target.value)} />
                    ) : (
                      <Select value={toPerson} onValueChange={setToPerson}>
                        <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                        <SelectContent>
                          {partners.map(p => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </div>
                {transferType === "personal_use" && (
                  <div className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-700">
                    💡 Personal Use: Use "From" as the person spending, "To" as themselves or "Personal" to track personal expenses
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Amount (₹)</Label>
                    <Input type="number" placeholder="50000" value={amount} onChange={e => setAmount(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Date</Label>
                    <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Purpose</Label>
                  <Select value={purpose} onValueChange={p => {
                    setPurpose(p);
                    if (p === "Personal Use") setTransferType("personal_use");
                  }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {purposeOptions.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Project (optional)</Label>
                  <Select value={projectId} onValueChange={setProjectId}>
                    <SelectTrigger><SelectValue placeholder="General" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">General</SelectItem>
                      {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Notes</Label>
                  <Textarea placeholder="Details..." value={notes} onChange={e => setNotes(e.target.value)} rows={2} />
                </div>
                <Button className="w-full" onClick={handleAdd}>
                  <Send className="w-4 h-4 mr-1" /> Record Transfer
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </PageHeader>

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="p-4 text-sm text-muted-foreground space-y-1.5">
          <p className="font-medium text-foreground">Use money transfers only for cash movement, not project cost.</p>
          <p>• <span className="text-foreground">Person → Person</span>: one partner hands cash to another.</p>
          <p>• <span className="text-foreground">Personal Use</span>: cash leaves the project holder and is not counted as expense, rental, or contract cost.</p>
          <p>• Project profit comes from expenses, rentals, contracts, charges, and client receipts — transfers only change who holds the cash.</p>
        </CardContent>
      </Card>

      <Tabs defaultValue="balances">
        <TabsList>
          <TabsTrigger value="balances"><Wallet className="w-4 h-4 mr-1" /> Person Balances</TabsTrigger>
          <TabsTrigger value="transfers"><ArrowRight className="w-4 h-4 mr-1" /> All Transfers</TabsTrigger>
        </TabsList>

        {/* PERSON BALANCES TAB */}
        <TabsContent value="balances" className="space-y-4">
          {personBalances.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No transfers recorded yet</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {personBalances.map(p => (
                <Card key={p.name} className={cn(
                  "transition-all",
                  p.balance > 0 ? "border-success/30 bg-success/5" :
                  p.balance < 0 ? "border-destructive/20 bg-destructive/5" : ""
                )}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                          {p.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <span className="font-bold text-base">{p.name}</span>
                          <p className="text-[10px] text-muted-foreground">{p.transactions.length} transactions</p>
                        </div>
                      </div>
                      <Badge variant={p.balance > 0 ? "default" : p.balance < 0 ? "destructive" : "secondary"} className="text-xs">
                        {p.balance > 0 ? "Holding" : p.balance < 0 ? "Gave" : "Settled"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center mb-3">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase">Received</p>
                        <p className="text-sm font-bold text-success">{fmt(p.received)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase">Sent</p>
                        <p className="text-sm font-bold text-destructive">{fmt(p.sent)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase">Balance</p>
                        <p className={cn("text-sm font-bold", p.balance >= 0 ? "text-success" : "text-destructive")}>
                          {fmt(Math.abs(p.balance))}
                        </p>
                      </div>
                    </div>
                    {p.personalSpend > 0 && (
                      <div className="flex items-center justify-between p-2 rounded-lg bg-orange-50 border border-orange-200">
                        <span className="text-[10px] text-orange-700 font-medium">Personal Use</span>
                        <span className="text-xs font-bold text-orange-700">{fmt(p.personalSpend)}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ALL TRANSFERS TAB */}
        <TabsContent value="transfers" className="space-y-4">
          <div className="flex items-center gap-3">
            <Label className="text-xs text-muted-foreground">Filter by person:</Label>
            <Select value={filterPerson} onValueChange={setFilterPerson}>
              <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Persons</SelectItem>
                {allPersons.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {filteredTransfers.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No transfers found</p>
          ) : (
            <div className="space-y-2">
              {filteredTransfers.map(t => {
                const isPersonal = t.purpose === "Personal Use" || t.transfer_type === "personal_use";
                const PurposeIcon = purposeIcons[t.purpose] || Send;
                return (
                  <Card key={t.id} className={cn("hover:shadow-sm transition-shadow", isPersonal && "border-orange-200 bg-orange-50/30")}>
                    <CardContent className="p-3 sm:p-4">
                      <div className="flex items-center gap-3">
                        <div className={cn("p-2 rounded-lg shrink-0", isPersonal ? "bg-orange-100" : "bg-primary/10")}>
                          <PurposeIcon className={cn("w-4 h-4", isPersonal ? "text-orange-600" : "text-primary")} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm">{t.from_person}</span>
                            <ArrowRight className="w-3 h-3 text-muted-foreground shrink-0" />
                            <span className="font-medium text-sm">{t.to_person}</span>
                            <Badge variant={isPersonal ? "outline" : "outline"}
                              className={cn("text-[10px]", isPersonal && "bg-orange-100 text-orange-700 border-orange-300")}>
                              {t.purpose}
                            </Badge>
                            {t.projectName && (
                              <Badge variant="secondary" className="text-[10px]">{t.projectName}</Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
                            <span>{t.date}</span>
                            {t.added_by && <span>• by {t.added_by}</span>}
                            {t.notes && <span className="truncate">• {t.notes}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-sm">{fmt(t.amount)}</span>
                          {canAdmin && (
                            <button onClick={() => setDeleteTarget({ id: t.id, label: `${fmt(t.amount)} from ${t.from_person} to ${t.to_person}` })} className="text-destructive/40 hover:text-destructive transition-colors">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Transfer</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {deleteTarget?.label}? This will also remove related ledger entries.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
