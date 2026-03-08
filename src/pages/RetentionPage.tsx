import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/DataTable";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { ShieldCheck, ArrowUpRight, Banknote, Clock, CheckCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { postLedger } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

interface RetentionItem {
  id: string;
  billId: string;
  projectId: string | null;
  projectName: string;
  billNumber: string;
  date: string;
  totalRetention: number;
  released: number;
  held: number;
  releases: { id: string; date: string; amount: number }[];
}

export default function RetentionPage() {
  const { canAdmin } = useAuth();
  const [items, setItems] = useState<RetentionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState<RetentionItem | null>(null);
  const [releaseAmount, setReleaseAmount] = useState("");
  const [releaseDate, setReleaseDate] = useState(new Date().toISOString().split("T")[0]);
  const [showReleaseForm, setShowReleaseForm] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    const [{ data: ledger }, { data: proj }, { data: bills }] = await Promise.all([
      supabase.from("ledger_entries").select("*").in("transaction_type", ["Retention Deduction", "Retention Release"]).order("date", { ascending: false }),
      supabase.from("projects").select("id, name"),
      supabase.from("bills").select("id, bill_number, project_id"),
    ]);

    const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));
    const billMap = Object.fromEntries((bills || []).map(b => [b.id, { billNumber: b.bill_number, projectId: b.project_id }]));

    // Group by bill reference
    const deductions: Record<string, { amount: number; date: string; project_id: string | null; ledgerId: string }> = {};
    const releases: Record<string, { id: string; date: string; amount: number }[]> = {};

    (ledger || []).forEach(e => {
      const refId = e.reference_id || e.id;
      if (e.transaction_type === "Retention Deduction") {
        deductions[refId] = { amount: e.amount, date: e.date, project_id: e.project_id, ledgerId: e.id };
      } else if (e.transaction_type === "Retention Release") {
        if (!releases[refId]) releases[refId] = [];
        releases[refId].push({ id: e.id, date: e.date, amount: e.amount });
      }
    });

    const rows: RetentionItem[] = Object.entries(deductions).map(([refId, d]) => {
      const relList = releases[refId] || [];
      const releasedTotal = relList.reduce((s, r) => s + r.amount, 0);
      const held = d.amount - releasedTotal;
      const billInfo = billMap[refId] || { billNumber: "—", projectId: d.project_id };
      return {
        id: d.ledgerId,
        billId: refId,
        projectId: billInfo.projectId || d.project_id,
        projectName: projMap[billInfo.projectId || d.project_id || ""] || "—",
        billNumber: billInfo.billNumber,
        date: d.date,
        totalRetention: d.amount,
        released: releasedTotal,
        held: Math.max(0, held),
        releases: relList.sort((a, b) => a.date.localeCompare(b.date)),
      };
    });

    setItems(rows.sort((a, b) => b.date.localeCompare(a.date)));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    if (selectedItem) {
      const updated = items.find(i => i.billId === selectedItem.billId);
      if (updated) setSelectedItem(updated);
    }
  }, [items]);

  const totals = items.reduce((acc, i) => ({
    total: acc.total + i.totalRetention,
    released: acc.released + i.released,
    held: acc.held + i.held,
  }), { total: 0, released: 0, held: 0 });

  const handleRelease = async () => {
    if (!selectedItem || !releaseAmount || Number(releaseAmount) <= 0) {
      toast.error("Enter a valid amount"); return;
    }
    const amt = Number(releaseAmount);
    if (amt > selectedItem.held) {
      toast.error(`Maximum releasable is ${fmt(selectedItem.held)}`); return;
    }

    // Create ledger entry for release
    const { error } = await postLedger({
      date: releaseDate,
      project_id: selectedItem.projectId,
      transaction_type: "Retention Release",
      reference_module: "retention",
      reference_id: selectedItem.billId,
      debit_account: "Cash Account",
      credit_account: "Retention Receivable",
      amount: amt,
      description: `Retention release for ${selectedItem.billNumber}`,
    });

    if (error) { toast.error("Failed to record release"); return; }
    toast.success(`${fmt(amt)} retention released`);
    setReleaseAmount("");
    setShowReleaseForm(false);
    await fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Retention" description="Track retention money held by clients and release payments" />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="bg-muted/50">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-primary/10">
              <ShieldCheck className="w-6 h-6 text-primary" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase">Total Retention</p>
              <p className="text-2xl font-bold">{fmt(totals.total)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-success/5 border-success/20">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-success/10">
              <CheckCircle className="w-6 h-6 text-success" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase">Released</p>
              <p className="text-2xl font-bold text-success">{fmt(totals.released)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-warning/5 border-warning/20">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-warning/10">
              <Clock className="w-6 h-6 text-warning" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase">Still Held</p>
              <p className="text-2xl font-bold text-warning">{fmt(totals.held)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Retention List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Retention by Bill</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {loading ? (
            <p className="text-center text-muted-foreground py-8">Loading...</p>
          ) : items.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No retention data. Create bills with retention to see data here.</p>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const pct = item.totalRetention > 0 ? (item.released / item.totalRetention) * 100 : 0;
                return (
                  <div
                    key={item.billId}
                    onClick={() => { setSelectedItem(item); setShowReleaseForm(false); }}
                    className="p-4 rounded-xl border bg-card hover:bg-muted/40 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">{item.billNumber}</span>
                          <Badge variant="outline" className="text-xs">{item.projectName}</Badge>
                          <StatusBadge status={item.held <= 0 ? "Approved" : "Pending"} />
                        </div>
                        <p className="text-xs text-muted-foreground">{item.date}</p>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">Retention</p>
                          <p className="font-bold text-sm">{fmt(item.totalRetention)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">Released</p>
                          <p className="font-bold text-sm text-success">{fmt(item.released)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">Held</p>
                          <p className="font-bold text-sm text-warning">{fmt(item.held)}</p>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3">
                      <Progress value={pct} className="h-1.5" />
                      <p className="text-[10px] text-muted-foreground mt-1">{pct.toFixed(0)}% released</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={!!selectedItem} onOpenChange={(o) => { if (!o) { setSelectedItem(null); setShowReleaseForm(false); } }}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          {selectedItem && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5" /> {selectedItem.billNumber}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="text-sm space-y-2">
                  <div className="flex justify-between"><span className="text-muted-foreground">Project</span><span className="font-medium">{selectedItem.projectName}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Bill Date</span><span className="font-medium">{selectedItem.date}</span></div>
                </div>

                <Separator />

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">Total</p>
                    <p className="font-bold text-lg">{fmt(selectedItem.totalRetention)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-success/5">
                    <p className="text-xs text-muted-foreground">Released</p>
                    <p className="font-bold text-lg text-success">{fmt(selectedItem.released)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-warning/5">
                    <p className="text-xs text-muted-foreground">Pending</p>
                    <p className="font-bold text-lg text-warning">{fmt(selectedItem.held)}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Progress value={(selectedItem.released / selectedItem.totalRetention) * 100} className="h-2" />
                  <p className="text-xs text-center text-muted-foreground">
                    {((selectedItem.released / selectedItem.totalRetention) * 100).toFixed(0)}% of retention released
                  </p>
                </div>

                {/* Release History */}
                {selectedItem.releases.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold">Release History</h4>
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {selectedItem.releases.map((r) => (
                        <div key={r.id} className="flex justify-between px-3 py-2 rounded-lg bg-success/5 border border-success/10 text-sm">
                          <span className="text-muted-foreground">{r.date}</span>
                          <span className="font-medium text-success">{fmt(r.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Release Form */}
                {canAdmin && selectedItem.held > 0 && (
                  <>
                    {showReleaseForm ? (
                      <div className="space-y-3 p-4 rounded-xl border border-success/20 bg-success/5">
                        <h4 className="text-sm font-semibold">Record Release</h4>
                        <p className="text-xs text-muted-foreground">Available to release: {fmt(selectedItem.held)}</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-xs">Amount (₹)</Label>
                            <Input
                              type="number"
                              placeholder={selectedItem.held.toString()}
                              value={releaseAmount}
                              onChange={(e) => setReleaseAmount(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs">Date</Label>
                            <Input
                              type="date"
                              value={releaseDate}
                              onChange={(e) => setReleaseDate(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button className="flex-1" onClick={handleRelease}>
                            <ArrowUpRight className="w-4 h-4 mr-1" /> Release
                          </Button>
                          <Button variant="outline" onClick={() => setShowReleaseForm(false)}>Cancel</Button>
                        </div>
                      </div>
                    ) : (
                      <Button className="w-full" variant="outline" onClick={() => setShowReleaseForm(true)}>
                        <Banknote className="w-4 h-4 mr-1" /> Record Release Payment
                      </Button>
                    )}
                  </>
                )}

                {selectedItem.held <= 0 && (
                  <div className="p-3 rounded-lg bg-success/10 border border-success/20 text-center">
                    <CheckCircle className="w-5 h-5 text-success mx-auto mb-1" />
                    <p className="text-sm font-medium text-success">Fully Released</p>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}