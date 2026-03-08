import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { DataTable, StatusBadge } from "@/components/DataTable";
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

// ─── Types ───────────────────────────────────────────────────────
interface Repayment {
  id: number;
  date: string;
  amount: number;
  note: string;
}

interface Borrowing {
  id: number;
  type: "loan" | "credit-card";
  lender: string;
  borrowedAmount: number;
  processingFee: number;
  bankCharges: number;
  penaltyCharges: number;
  totalCharges: number;
  netReceived: number;
  monthlyRate: number;
  borrowDate: string;
  repayments: Repayment[];
  totalRepaid: number;
  interestAccrued: number;
  outstandingBalance: number;
  status: "Active" | "Closed";
  notes: string;
}

// ─── Helper ──────────────────────────────────────────────────────
const fmt = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const daysBetween = (from: string, to: string) => {
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
};

const calcInterest = (principal: number, monthlyRate: number, days: number) =>
  Math.round((principal * monthlyRate) / 100 / 30 * days);

const TODAY = "2026-03-08";

const buildBorrowing = (
  b: Omit<Borrowing, "totalCharges" | "netReceived" | "totalRepaid" | "interestAccrued" | "outstandingBalance">
  & { repayments: Repayment[] }
): Borrowing => {
  const totalCharges = b.processingFee + b.bankCharges + b.penaltyCharges;
  const netReceived = b.borrowedAmount - totalCharges;
  const totalRepaid = b.repayments.reduce((s, r) => s + r.amount, 0);
  const days = daysBetween(b.borrowDate, TODAY);
  const interestAccrued = calcInterest(b.borrowedAmount - totalRepaid, b.monthlyRate, days);
  const outstandingBalance = b.borrowedAmount + interestAccrued - totalRepaid;
  const status: "Active" | "Closed" = outstandingBalance <= 0 ? "Closed" : "Active";
  return { ...b, totalCharges, netReceived, totalRepaid, interestAccrued, outstandingBalance, status };
};

const initialBorrowings: Borrowing[] = [
  buildBorrowing({
    id: 1, type: "loan", lender: "SBI Bank", borrowedAmount: 1000000,
    processingFee: 15000, bankCharges: 2500, penaltyCharges: 0,
    monthlyRate: 1.5, borrowDate: "2025-01-10", notes: "Term loan for Project Alpha",
    repayments: [
      { id: 1, date: "2025-04-10", amount: 100000, note: "Q1 repayment" },
      { id: 2, date: "2025-07-10", amount: 100000, note: "Q2 repayment" },
      { id: 3, date: "2025-10-10", amount: 100000, note: "Q3 repayment" },
    ],
    status: "Active",
  }),
  buildBorrowing({
    id: 2, type: "loan", lender: "Ramesh Shah (Private)", borrowedAmount: 500000,
    processingFee: 0, bankCharges: 0, penaltyCharges: 0,
    monthlyRate: 2, borrowDate: "2025-03-05", notes: "Personal loan for material purchase",
    repayments: [],
    status: "Active",
  }),
  buildBorrowing({
    id: 3, type: "credit-card", lender: "HDFC Regalia Credit Card", borrowedAmount: 250000,
    processingFee: 7500, bankCharges: 1500, penaltyCharges: 3000,
    monthlyRate: 3, borrowDate: "2025-04-20", notes: "Cash withdrawal for urgent site payment",
    repayments: [
      { id: 1, date: "2025-06-20", amount: 50000, note: "Partial repayment" },
    ],
    status: "Active",
  }),
  buildBorrowing({
    id: 4, type: "loan", lender: "ICICI Bank", borrowedAmount: 800000,
    processingFee: 12000, bankCharges: 3000, penaltyCharges: 0,
    monthlyRate: 1.2, borrowDate: "2025-06-01", notes: "Working capital loan",
    repayments: [
      { id: 1, date: "2025-09-01", amount: 200000, note: "EMI payment" },
      { id: 2, date: "2025-12-01", amount: 200000, note: "EMI payment" },
    ],
    status: "Active",
  }),
  buildBorrowing({
    id: 5, type: "credit-card", lender: "Axis Magnus Credit Card", borrowedAmount: 150000,
    processingFee: 4500, bankCharges: 1000, penaltyCharges: 2000,
    monthlyRate: 3.5, borrowDate: "2025-08-15", notes: "Emergency material purchase",
    repayments: [
      { id: 1, date: "2025-10-15", amount: 50000, note: "Monthly payment" },
      { id: 2, date: "2025-12-15", amount: 50000, note: "Monthly payment" },
      { id: 3, date: "2026-02-15", amount: 50000, note: "Monthly payment" },
    ],
    status: "Active",
  }),
];

// ─── Component ───────────────────────────────────────────────────
export default function BorrowingsPage() {
  const [borrowings, setBorrowings] = useState<Borrowing[]>(initialBorrowings);
  const [selectedBorrowing, setSelectedBorrowing] = useState<Borrowing | null>(null);
  const [repayAmount, setRepayAmount] = useState("");
  const [repayDate, setRepayDate] = useState(TODAY);
  const [repayNote, setRepayNote] = useState("");
  const [showRepayForm, setShowRepayForm] = useState(false);

  // Recalculate totals from state
  const totals = borrowings.reduce(
    (acc, b) => ({
      borrowed: acc.borrowed + b.borrowedAmount,
      charges: acc.charges + b.totalCharges,
      netReceived: acc.netReceived + b.netReceived,
      interest: acc.interest + b.interestAccrued,
      repaid: acc.repaid + b.totalRepaid,
      outstanding: acc.outstanding + b.outstandingBalance,
    }),
    { borrowed: 0, charges: 0, netReceived: 0, interest: 0, repaid: 0, outstanding: 0 }
  );
  const cashInHand = totals.netReceived - totals.repaid;

  const handleAddRepayment = () => {
    if (!selectedBorrowing || !repayAmount || Number(repayAmount) <= 0) {
      toast.error("Enter a valid repayment amount");
      return;
    }
    const amount = Number(repayAmount);
    const newRepayment: Repayment = {
      id: selectedBorrowing.repayments.length + 1,
      date: repayDate,
      amount,
      note: repayNote || "Repayment",
    };

    const updatedBorrowings = borrowings.map((b) => {
      if (b.id !== selectedBorrowing.id) return b;
      const newRepayments = [...b.repayments, newRepayment];
      return buildBorrowing({ ...b, repayments: newRepayments });
    });

    setBorrowings(updatedBorrowings);
    const updated = updatedBorrowings.find((b) => b.id === selectedBorrowing.id)!;
    setSelectedBorrowing(updated);
    setRepayAmount("");
    setRepayNote("");
    setShowRepayForm(false);
    toast.success(`Repayment of ${fmt(amount)} recorded for ${selectedBorrowing.lender}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Borrowings" description="Track borrowed money, charges, interest & repayments">
        <Dialog>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Borrowing</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Add Borrowing</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <Tabs defaultValue="loan">
                <TabsList className="w-full">
                  <TabsTrigger value="loan" className="flex-1">Bank / Personal Loan</TabsTrigger>
                  <TabsTrigger value="credit-card" className="flex-1">Credit Card</TabsTrigger>
                </TabsList>
                <TabsContent value="loan" className="space-y-3 mt-4">
                  <div className="space-y-1.5"><Label>Lender Name</Label><Input placeholder="e.g. SBI Bank / Ramesh Shah" /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Borrowed Amount (₹)</Label><Input type="number" placeholder="10,00,000" /></div>
                    <div className="space-y-1.5"><Label>Monthly Interest (%)</Label><Input type="number" step="0.1" placeholder="1.5" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Processing Fee (₹)</Label><Input type="number" placeholder="0" /></div>
                    <div className="space-y-1.5"><Label>Bank Charges (₹)</Label><Input type="number" placeholder="0" /></div>
                  </div>
                  <div className="space-y-1.5"><Label>Borrow Date</Label><Input type="date" /></div>
                  <div className="space-y-1.5"><Label>Notes</Label><Input placeholder="Optional notes" /></div>
                </TabsContent>
                <TabsContent value="credit-card" className="space-y-3 mt-4">
                  <div className="space-y-1.5"><Label>Credit Card Name</Label><Input placeholder="e.g. HDFC Regalia" /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Withdrawal Amount (₹)</Label><Input type="number" placeholder="2,50,000" /></div>
                    <div className="space-y-1.5"><Label>Monthly Interest (%)</Label><Input type="number" step="0.1" placeholder="3" /></div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5"><Label>Processing Fee (₹)</Label><Input type="number" placeholder="0" /></div>
                    <div className="space-y-1.5"><Label>Bank Charges (₹)</Label><Input type="number" placeholder="0" /></div>
                    <div className="space-y-1.5"><Label>Penalty (₹)</Label><Input type="number" placeholder="0" /></div>
                  </div>
                  <div className="space-y-1.5"><Label>Withdrawal Date</Label><Input type="date" /></div>
                  <div className="space-y-1.5"><Label>Notes</Label><Input placeholder="Optional notes" /></div>
                </TabsContent>
              </Tabs>
              <Button className="w-full mt-2">Add Borrowing</Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* ── Cash-in-Hand Hero ── */}
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-primary/10">
                <Wallet className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">Cash In Hand (from Borrowings)</p>
                <p className="text-3xl font-bold">{fmt(cashInHand)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Net received {fmt(totals.netReceived)} − Repaid {fmt(totals.repaid)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="bg-warning/10 text-warning border-warning/20 text-xs py-1 px-3">
                <AlertTriangle className="w-3 h-3 mr-1" />
                Outstanding: {fmt(totals.outstanding)}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Stat Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard title="Total Borrowed" value={fmt(totals.borrowed)} icon={Landmark} variant="accent" />
        <StatCard title="Total Charges" value={fmt(totals.charges)} icon={Calculator} variant="warning" subtitle="Processing + Bank + Penalty" />
        <StatCard title="Net Received" value={fmt(totals.netReceived)} icon={ArrowDownRight} variant="primary" subtitle="After deducting charges" />
        <StatCard title="Interest Accrued" value={fmt(totals.interest)} icon={TrendingDown} variant="warning" />
        <StatCard title="Total Repaid" value={fmt(totals.repaid)} icon={ArrowUpRight} variant="success" />
        <StatCard title="Outstanding" value={fmt(totals.outstanding)} icon={Banknote} variant="default" subtitle="Principal + Interest − Repaid" />
      </div>

      {/* ── Money Flow Breakdown ── */}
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
                    <div>
                      <p className="font-medium">{b.lender}</p>
                      <p className="text-xs text-muted-foreground">
                        Borrowed {fmt(b.borrowedAmount)} − Charges {fmt(b.totalCharges)}
                      </p>
                    </div>
                    <span className="font-semibold text-success">{fmt(b.netReceived)}</span>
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
                    <div>
                      <p className="font-medium">{b.lender}</p>
                      <p className="text-xs text-muted-foreground">
                        {b.repayments.length} repayment(s)
                      </p>
                    </div>
                    <span className="font-semibold text-destructive">{fmt(b.totalRepaid)}</span>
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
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

      {/* ── Borrowings Table ── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">All Borrowings</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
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
                    <td className="py-3 px-2 font-medium">{b.lender}</td>
                    <td className="py-3 px-2">{fmt(b.borrowedAmount)}</td>
                    <td className="py-3 px-2 text-warning">{fmt(b.totalCharges)}</td>
                    <td className="py-3 px-2 text-primary font-medium">{fmt(b.netReceived)}</td>
                    <td className="py-3 px-2">{b.monthlyRate}%</td>
                    <td className="py-3 px-2 text-warning">{fmt(b.interestAccrued)}</td>
                    <td className="py-3 px-2 text-success">{fmt(b.totalRepaid)}</td>
                    <td className="py-3 px-2 font-semibold">{fmt(b.outstandingBalance)}</td>
                    <td className="py-3 px-2"><StatusBadge status={b.status === "Active" ? "In Progress" : "Completed"} /></td>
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
        </CardContent>
      </Card>

      {/* ── Repayments Summary Table ── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Receipt className="w-4 h-4" /> All Repayments
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  {["Date", "Lender", "Amount", "Note", "Balance After"].map(h => (
                    <th key={h} className="text-left py-3 px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {borrowings
                  .flatMap((b) => b.repayments.map((r) => ({ ...r, lender: b.lender, borrowingId: b.id, outstanding: b.outstandingBalance })))
                  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                  .map((r, i) => (
                    <tr key={`${r.borrowingId}-${r.id}`} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="py-3 px-2 text-muted-foreground">{r.date}</td>
                      <td className="py-3 px-2 font-medium">{r.lender}</td>
                      <td className="py-3 px-2 text-success font-semibold">{fmt(r.amount)}</td>
                      <td className="py-3 px-2 text-muted-foreground">{r.note}</td>
                      <td className="py-3 px-2">{fmt(r.outstanding)}</td>
                    </tr>
                  ))}
                {borrowings.flatMap(b => b.repayments).length === 0 && (
                  <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No repayments recorded yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* ── Detail Dialog with Repay Form ── */}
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
                {/* Breakdown */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">Borrowed Amount</p>
                    <p className="font-bold text-lg">{fmt(selectedBorrowing.borrowedAmount)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">Net Received</p>
                    <p className="font-bold text-lg text-primary">{fmt(selectedBorrowing.netReceived)}</p>
                  </div>
                </div>

                {/* Charges */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Charges Deducted</h4>
                  <div className="text-sm space-y-1.5">
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Processing Fee</span><span>{fmt(selectedBorrowing.processingFee)}</span></div>
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Bank Charges</span><span>{fmt(selectedBorrowing.bankCharges)}</span></div>
                    <div className="flex justify-between px-2"><span className="text-muted-foreground">Penalty Charges</span><span>{fmt(selectedBorrowing.penaltyCharges)}</span></div>
                    <Separator />
                    <div className="flex justify-between px-2 font-semibold"><span>Total Charges</span><span className="text-warning">{fmt(selectedBorrowing.totalCharges)}</span></div>
                  </div>
                </div>

                {/* Interest & Balance */}
                <div className="grid grid-cols-3 gap-3 text-sm text-center">
                  <div className="p-2 rounded-lg bg-warning/5">
                    <p className="text-xs text-muted-foreground">Interest ({selectedBorrowing.monthlyRate}%/m)</p>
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

                {/* Repayment History */}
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

                {/* Add Repayment Form */}
                {showRepayForm ? (
                  <div className="space-y-3 p-4 rounded-lg border border-primary/20 bg-primary/5">
                    <h4 className="text-sm font-semibold">Record Repayment</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Amount (₹)</Label>
                        <Input
                          type="number"
                          placeholder="Enter amount"
                          value={repayAmount}
                          onChange={(e) => setRepayAmount(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Date</Label>
                        <Input
                          type="date"
                          value={repayDate}
                          onChange={(e) => setRepayDate(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Note (optional)</Label>
                      <Input
                        placeholder="e.g. EMI payment, partial repayment"
                        value={repayNote}
                        onChange={(e) => setRepayNote(e.target.value)}
                      />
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
