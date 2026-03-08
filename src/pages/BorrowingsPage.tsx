import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Plus, Landmark, TrendingDown, CreditCard as CreditCardIcon,
  HandCoins, Wallet, IndianRupee, ArrowDownRight, ArrowUpRight,
  Calculator, Banknote, AlertTriangle, Receipt
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { postLedger, borrowingLedger, repaymentLedger } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

// ─── Types ───────────────────────────────────────────────────────
type BorrowingRow = Tables<"borrowings">;
type RepaymentRow = Tables<"repayments">;

interface BorrowingWithRepayments extends BorrowingRow {
  repayments: RepaymentRow[];
  totalCharges: number;
  netReceived: number;
  totalRepaid: number;
  interestAccrued: number;
  outstandingBalance: number;
}

// ─── Helpers ─────────────────────────────────────────────────────
const fmt = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const daysBetween = (from: string, to: string) => {
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
};

const calcInterest = (principal: number, monthlyRate: number, days: number) =>
  Math.round((principal * monthlyRate) / 100 / 30 * days);

const TODAY = new Date().toISOString().split("T")[0];

const enrichBorrowing = (b: BorrowingRow, repayments: RepaymentRow[]): BorrowingWithRepayments => {
  const totalCharges = (b.processing_fee || 0) + (b.bank_charges || 0) + (b.penalty_charges || 0);
  const netReceived = b.borrowed_amount - totalCharges;
  const totalRepaid = repayments.reduce((s, r) => s + r.amount, 0);
  const days = daysBetween(b.borrow_date, TODAY);
  const interestAccrued = calcInterest(b.borrowed_amount - totalRepaid, b.monthly_rate || 0, days);
  const outstandingBalance = b.borrowed_amount + interestAccrued - totalRepaid;
  return { ...b, repayments, totalCharges, netReceived, totalRepaid, interestAccrued, outstandingBalance };
};

export default function BorrowingsPage() {
  const { canAdmin } = useAuth();
  const [borrowings, setBorrowings] = useState<BorrowingWithRepayments[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBorrowing, setSelectedBorrowing] = useState<BorrowingWithRepayments | null>(null);
  const [repayAmount, setRepayAmount] = useState("");
  const [repayDate, setRepayDate] = useState(TODAY);
  const [repayNote, setRepayNote] = useState("");
  const [showRepayForm, setShowRepayForm] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  // Add form state
  const [newType, setNewType] = useState<"loan" | "credit-card">("loan");
  const [newLender, setNewLender] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newRate, setNewRate] = useState("");
  const [newProcessing, setNewProcessing] = useState("");
  const [newBankCharges, setNewBankCharges] = useState("");
  const [newPenalty, setNewPenalty] = useState("");
  const [newDate, setNewDate] = useState(TODAY);
  const [newNotes, setNewNotes] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: bRows }, { data: rRows }] = await Promise.all([
      supabase.from("borrowings").select("*").order("borrow_date", { ascending: false }),
      supabase.from("repayments").select("*").order("date", { ascending: true }),
    ]);
    const repaymentsByBorrowing = (rRows || []).reduce<Record<string, RepaymentRow[]>>((acc, r) => {
      (acc[r.borrowing_id] = acc[r.borrowing_id] || []).push(r);
      return acc;
    }, {});
    const enriched = (bRows || []).map(b => enrichBorrowing(b, repaymentsByBorrowing[b.id] || []));
    setBorrowings(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const totals = useMemo(() => borrowings.reduce(
    (acc, b) => ({
      borrowed: acc.borrowed + b.borrowed_amount,
      charges: acc.charges + b.totalCharges,
      netReceived: acc.netReceived + b.netReceived,
      interest: acc.interest + b.interestAccrued,
      repaid: acc.repaid + b.totalRepaid,
      outstanding: acc.outstanding + b.outstandingBalance,
    }),
    { borrowed: 0, charges: 0, netReceived: 0, interest: 0, repaid: 0, outstanding: 0 }
  ), [borrowings]);

  const cashInHand = totals.netReceived - totals.repaid;

  const handleAddBorrowing = async () => {
    if (!newLender || !newAmount || Number(newAmount) <= 0) {
      toast.error("Enter lender name and amount");
      return;
    }
    const { data, error } = await supabase.from("borrowings").insert({
      type: newType,
      lender: newLender,
      borrowed_amount: Number(newAmount),
      processing_fee: Number(newProcessing) || 0,
      bank_charges: Number(newBankCharges) || 0,
      penalty_charges: Number(newPenalty) || 0,
      monthly_rate: Number(newRate) || 0,
      borrow_date: newDate,
      notes: newNotes || null,
    }).select().single();
    if (error || !data) { toast.error("Failed to add borrowing"); return; }
    await postLedger(borrowingLedger(data));
    toast.success("Borrowing added successfully");
    setAddOpen(false);
    setNewLender(""); setNewAmount(""); setNewRate(""); setNewProcessing("");
    setNewBankCharges(""); setNewPenalty(""); setNewNotes("");
    fetchData();
  };

  const handleAddRepayment = async () => {
    if (!selectedBorrowing || !repayAmount || Number(repayAmount) <= 0) {
      toast.error("Enter a valid repayment amount");
      return;
    }
    const { data, error } = await supabase.from("repayments").insert({
      borrowing_id: selectedBorrowing.id,
      amount: Number(repayAmount),
      date: repayDate,
      note: repayNote || "Repayment",
    }).select().single();
    if (error || !data) { toast.error("Failed to record repayment"); return; }
    await postLedger(repaymentLedger(data, selectedBorrowing.type));
    toast.success(`Repayment of ${fmt(Number(repayAmount))} recorded`);
    setRepayAmount(""); setRepayNote(""); setShowRepayForm(false);
    await fetchData();
    // Re-select updated borrowing
    setBorrowings(prev => {
      const updated = prev.find(b => b.id === selectedBorrowing.id);
      if (updated) setSelectedBorrowing(updated);
      return prev;
    });
  };

  // After fetchData, update selectedBorrowing
  useEffect(() => {
    if (selectedBorrowing) {
      const updated = borrowings.find(b => b.id === selectedBorrowing.id);
      if (updated) setSelectedBorrowing(updated);
    }
  }, [borrowings]);

  return (
    <div className="space-y-6">
      <PageHeader title="Borrowings" description="Track borrowed money, charges, interest & repayments">
        {canAdmin && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Borrowing</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Add Borrowing</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <Tabs value={newType} onValueChange={(v) => setNewType(v as "loan" | "credit-card")}>
                <TabsList className="w-full">
                  <TabsTrigger value="loan" className="flex-1">Bank / Personal Loan</TabsTrigger>
                  <TabsTrigger value="credit-card" className="flex-1">Credit Card</TabsTrigger>
                </TabsList>
              </Tabs>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>{newType === "credit-card" ? "Credit Card Name" : "Lender Name"}</Label>
                  <Input placeholder={newType === "credit-card" ? "e.g. HDFC Regalia" : "e.g. SBI Bank"} value={newLender} onChange={e => setNewLender(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Amount (₹)</Label><Input type="number" placeholder="10,00,000" value={newAmount} onChange={e => setNewAmount(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Monthly Interest (%)</Label><Input type="number" step="0.1" placeholder="1.5" value={newRate} onChange={e => setNewRate(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5"><Label>Processing Fee</Label><Input type="number" placeholder="0" value={newProcessing} onChange={e => setNewProcessing(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Bank Charges</Label><Input type="number" placeholder="0" value={newBankCharges} onChange={e => setNewBankCharges(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Penalty</Label><Input type="number" placeholder="0" value={newPenalty} onChange={e => setNewPenalty(e.target.value)} /></div>
                </div>
                <div className="space-y-1.5"><Label>Borrow Date</Label><Input type="date" value={newDate} onChange={e => setNewDate(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Notes</Label><Input placeholder="Optional notes" value={newNotes} onChange={e => setNewNotes(e.target.value)} /></div>
              </div>
              <Button className="w-full mt-2" onClick={handleAddBorrowing}>Add Borrowing</Button>
            </div>
          </DialogContent>
        </Dialog>
        )}
      </PageHeader>

      {/* Cash-in-Hand Hero */}
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-primary/10">
                <Wallet className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">Cash In Hand (from Borrowings)</p>
                <p className="text-2xl sm:text-3xl font-bold">{fmt(cashInHand)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Net received {fmt(totals.netReceived)} − Repaid {fmt(totals.repaid)}
                </p>
              </div>
            </div>
            <Badge variant="outline" className="bg-warning/10 text-warning border-warning/20 text-xs py-1 px-3">
              <AlertTriangle className="w-3 h-3 mr-1" />
              Outstanding: {fmt(totals.outstanding)}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Stat Cards - responsive grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard title="Total Borrowed" value={fmt(totals.borrowed)} icon={Landmark} variant="accent" />
        <StatCard title="Total Charges" value={fmt(totals.charges)} icon={Calculator} variant="warning" />
        <StatCard title="Net Received" value={fmt(totals.netReceived)} icon={ArrowDownRight} variant="primary" />
        <StatCard title="Interest" value={fmt(totals.interest)} icon={TrendingDown} variant="warning" />
        <StatCard title="Total Repaid" value={fmt(totals.repaid)} icon={ArrowUpRight} variant="success" />
        <StatCard title="Outstanding" value={fmt(totals.outstanding)} icon={Banknote} variant="default" />
      </div>

      {/* Money Flow Breakdown */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <IndianRupee className="w-4 h-4" /> Money Flow Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-success flex items-center gap-1.5">
                <ArrowDownRight className="w-4 h-4" /> Money Received (Inflow)
              </h4>
              <div className="space-y-2 text-sm">
                {borrowings.map((b) => (
                  <div key={b.id} className="flex justify-between items-center py-1.5 px-3 rounded-md bg-muted/50">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{b.lender}</p>
                      <p className="text-xs text-muted-foreground">
                        Borrowed {fmt(b.borrowed_amount)} − Charges {fmt(b.totalCharges)}
                      </p>
                    </div>
                    <span className="font-semibold text-success ml-2 whitespace-nowrap">{fmt(b.netReceived)}</span>
                  </div>
                ))}
                <Separator />
                <div className="flex justify-between font-bold px-3">
                  <span>Total Net Received</span>
                  <span className="text-success">{fmt(totals.netReceived)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-destructive flex items-center gap-1.5">
                <ArrowUpRight className="w-4 h-4" /> Money Paid Back (Outflow)
              </h4>
              <div className="space-y-2 text-sm">
                {borrowings.filter(b => b.totalRepaid > 0).map((b) => (
                  <div key={b.id} className="flex justify-between items-center py-1.5 px-3 rounded-md bg-muted/50">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{b.lender}</p>
                      <p className="text-xs text-muted-foreground">{b.repayments.length} repayment(s)</p>
                    </div>
                    <span className="font-semibold text-destructive ml-2 whitespace-nowrap">{fmt(b.totalRepaid)}</span>
                  </div>
                ))}
                {borrowings.filter(b => b.totalRepaid > 0).length === 0 && (
                  <p className="text-muted-foreground px-3">No repayments yet</p>
                )}
                <Separator />
                <div className="flex justify-between font-bold px-3">
                  <span>Total Repaid</span>
                  <span className="text-destructive">{fmt(totals.repaid)}</span>
                </div>
              </div>
            </div>
          </div>

          <Separator className="my-4" />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Gross Borrowed</p>
              <p className="text-lg font-bold">{fmt(totals.borrowed)}</p>
            </div>
            <div className="p-3 rounded-lg bg-warning/5">
              <p className="text-xs text-muted-foreground">Lost to Charges</p>
              <p className="text-lg font-bold text-warning">{fmt(totals.charges)}</p>
            </div>
            <div className="p-3 rounded-lg bg-warning/5">
              <p className="text-xs text-muted-foreground">Interest Burden</p>
              <p className="text-lg font-bold text-warning">{fmt(totals.interest)}</p>
            </div>
            <div className="p-3 rounded-lg bg-primary/5">
              <p className="text-xs text-muted-foreground">Cash In Hand</p>
              <p className="text-lg font-bold text-primary">{fmt(cashInHand)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Borrowings Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">All Borrowings</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center text-muted-foreground py-8">Loading...</p>
          ) : borrowings.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No borrowings yet. Add your first borrowing above.</p>
          ) : (
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <table className="w-full text-sm min-w-[800px]">
                <thead>
                  <tr className="border-b">
                    {["Type", "Lender", "Borrowed", "Charges", "Net Received", "Rate/M", "Interest", "Repaid", "Balance", "Status"].map(h => (
                      <th key={h} className="text-left py-3 px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {borrowings.map((b) => (
                    <tr
                      key={b.id}
                      className="border-b last:border-0 hover:bg-muted/50 transition-colors cursor-pointer"
                      onClick={() => { setSelectedBorrowing(b); setShowRepayForm(false); }}
                    >
                      <td className="py-3 px-2">
                        <Badge variant="outline" className={cn("text-[11px]",
                          b.type === "credit-card" ? "bg-accent/10 text-accent border-accent/20" : "bg-primary/10 text-primary border-primary/20"
                        )}>
                          {b.type === "credit-card" ? "Credit Card" : "Loan"}
                        </Badge>
                      </td>
                      <td className="py-3 px-2 font-medium max-w-[150px] truncate">{b.lender}</td>
                      <td className="py-3 px-2">{fmt(b.borrowed_amount)}</td>
                      <td className="py-3 px-2 text-warning">{fmt(b.totalCharges)}</td>
                      <td className="py-3 px-2 text-primary font-medium">{fmt(b.netReceived)}</td>
                      <td className="py-3 px-2">{b.monthly_rate}%</td>
                      <td className="py-3 px-2 text-warning">{fmt(b.interestAccrued)}</td>
                      <td className="py-3 px-2 text-success">{fmt(b.totalRepaid)}</td>
                      <td className="py-3 px-2 font-semibold">{fmt(b.outstandingBalance)}</td>
                      <td className="py-3 px-2"><StatusBadge status={b.outstandingBalance <= 0 ? "Completed" : "In Progress"} /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 font-bold">
                    <td className="py-3 px-2" colSpan={2}>TOTALS</td>
                    <td className="py-3 px-2">{fmt(totals.borrowed)}</td>
                    <td className="py-3 px-2 text-warning">{fmt(totals.charges)}</td>
                    <td className="py-3 px-2 text-primary">{fmt(totals.netReceived)}</td>
                    <td className="py-3 px-2">—</td>
                    <td className="py-3 px-2 text-warning">{fmt(totals.interest)}</td>
                    <td className="py-3 px-2 text-success">{fmt(totals.repaid)}</td>
                    <td className="py-3 px-2">{fmt(totals.outstanding)}</td>
                    <td className="py-3 px-2"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Repayments Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Receipt className="w-4 h-4" /> All Repayments
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="w-full text-sm min-w-[500px]">
              <thead>
                <tr className="border-b">
                  {["Date", "Lender", "Amount", "Note"].map(h => (
                    <th key={h} className="text-left py-3 px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {borrowings
                  .flatMap((b) => b.repayments.map((r) => ({ ...r, lender: b.lender, borrowingId: b.id })))
                  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                  .map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="py-3 px-2 text-muted-foreground">{r.date}</td>
                      <td className="py-3 px-2 font-medium">{r.lender}</td>
                      <td className="py-3 px-2 text-success font-semibold">{fmt(r.amount)}</td>
                      <td className="py-3 px-2 text-muted-foreground">{r.note}</td>
                    </tr>
                  ))}
                {borrowings.flatMap(b => b.repayments).length === 0 && (
                  <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">No repayments recorded yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={!!selectedBorrowing} onOpenChange={(o) => { if (!o) { setSelectedBorrowing(null); setShowRepayForm(false); } }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {selectedBorrowing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {selectedBorrowing.type === "credit-card" ? <CreditCardIcon className="w-5 h-5" /> : <Landmark className="w-5 h-5" />}
                  {selectedBorrowing.lender}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">Borrowed Amount</p>
                    <p className="font-bold text-lg">{fmt(selectedBorrowing.borrowed_amount)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">Net Received</p>
                    <p className="font-bold text-lg text-primary">{fmt(selectedBorrowing.netReceived)}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Charges Deducted</h4>
                  <div className="text-sm space-y-1.5">
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Processing Fee</span><span>{fmt(selectedBorrowing.processing_fee || 0)}</span></div>
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Bank Charges</span><span>{fmt(selectedBorrowing.bank_charges || 0)}</span></div>
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Penalty Charges</span><span>{fmt(selectedBorrowing.penalty_charges || 0)}</span></div>
                    <Separator />
                    <div className="flex justify-between px-2 font-semibold"><span>Total Charges</span><span className="text-warning">{fmt(selectedBorrowing.totalCharges)}</span></div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-sm text-center">
                  <div className="p-2 rounded-lg bg-warning/5">
                    <p className="text-xs text-muted-foreground">Interest ({selectedBorrowing.monthly_rate}%/m)</p>
                    <p className="font-bold text-warning">{fmt(selectedBorrowing.interestAccrued)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-success/5">
                    <p className="text-xs text-muted-foreground">Total Repaid</p>
                    <p className="font-bold text-success">{fmt(selectedBorrowing.totalRepaid)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-destructive/5">
                    <p className="text-xs text-muted-foreground">Outstanding</p>
                    <p className="font-bold text-destructive">{fmt(selectedBorrowing.outstandingBalance)}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Repayment History ({selectedBorrowing.repayments.length})</h4>
                  {selectedBorrowing.repayments.length === 0 ? (
                    <p className="text-sm text-muted-foreground px-2">No repayments recorded</p>
                  ) : (
                    <div className="text-sm space-y-1 max-h-40 overflow-y-auto">
                      {selectedBorrowing.repayments.map((r) => (
                        <div key={r.id} className="flex justify-between items-center px-3 py-2 rounded bg-muted/50">
                          <div>
                            <span className="text-muted-foreground">{r.date}</span>
                            {r.note && <span className="text-xs text-muted-foreground ml-2">— {r.note}</span>}
                          </div>
                          <span className="font-medium text-success">{fmt(r.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {selectedBorrowing.notes && (
                  <p className="text-xs text-muted-foreground bg-muted/50 p-2 rounded">
                    📝 {selectedBorrowing.notes}
                  </p>
                )}

                {showRepayForm ? (
                  <div className="space-y-3 p-4 rounded-lg border border-primary/20 bg-primary/5">
                    <h4 className="text-sm font-semibold">Record Repayment</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Amount (₹)</Label>
                        <Input type="number" placeholder="Enter amount" value={repayAmount} onChange={(e) => setRepayAmount(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Date</Label>
                        <Input type="date" value={repayDate} onChange={(e) => setRepayDate(e.target.value)} />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Note (optional)</Label>
                      <Input placeholder="e.g. EMI payment" value={repayNote} onChange={(e) => setRepayNote(e.target.value)} />
                    </div>
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={handleAddRepayment}>
                        <HandCoins className="w-4 h-4 mr-1" /> Record Repayment
                      </Button>
                      <Button variant="outline" onClick={() => setShowRepayForm(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <Button className="w-full" variant="outline" onClick={() => setShowRepayForm(true)}>
                    <Plus className="w-4 h-4 mr-1" /> Add Repayment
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
