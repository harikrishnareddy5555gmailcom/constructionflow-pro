import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { StatCard } from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, ArrowUpRight, ArrowDownLeft, RotateCcw, Wallet, TrendingUp, Users, Landmark } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { createLedgerEntry } from "@/lib/ledger";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const SOURCES = ["Cash", "Bank Transfer", "Credit Card Withdrawal", "Borrowed From Someone", "Personal Funds"];

export default function PartnerCapitalPage() {
  const { canAdmin } = useAuth();
  const [partners, setPartners] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [contributions, setContributions] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [profitShares, setProfitShares] = useState<any[]>([]);
  const [interestEntries, setInterestEntries] = useState<any[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Contribution form
  const [contribOpen, setContribOpen] = useState(false);
  const [cPartnerId, setCPartnerId] = useState("");
  const [cProjectId, setCProjectId] = useState("");
  const [cAmount, setCAmount] = useState("");
  const [cSource, setCSource] = useState("Cash");
  const [cInterestRate, setCInterestRate] = useState("");
  const [cDate, setCDate] = useState(new Date().toISOString().split("T")[0]);
  const [cNotes, setCNotes] = useState("");

  // Withdrawal form
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [wPartnerId, setWPartnerId] = useState("");
  const [wProjectId, setWProjectId] = useState("");
  const [wAmount, setWAmount] = useState("");
  const [wDate, setWDate] = useState(new Date().toISOString().split("T")[0]);
  const [wNotes, setWNotes] = useState("");

  // Return form
  const [returnOpen, setReturnOpen] = useState(false);
  const [rPartnerId, setRPartnerId] = useState("");
  const [rProjectId, setRProjectId] = useState("");
  const [rAmount, setRAmount] = useState("");
  const [rDate, setRDate] = useState(new Date().toISOString().split("T")[0]);
  const [rNotes, setRNotes] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: p }, { data: proj }, { data: cont }, { data: wd }, { data: ret }, { data: ps }, { data: ie }, { data: le }] = await Promise.all([
      supabase.from("partners").select("*").order("name"),
      supabase.from("projects").select("*"),
      supabase.from("capital_contributions" as any).select("*").order("date", { ascending: false }),
      supabase.from("capital_withdrawals" as any).select("*").order("date", { ascending: false }),
      supabase.from("capital_returns" as any).select("*").order("date", { ascending: false }),
      supabase.from("profit_shares").select("*"),
      supabase.from("interest_entries").select("*"),
      supabase.from("ledger_entries").select("*"),
    ]);
    setPartners(p || []);
    setProjects(proj || []);
    setContributions(cont || []);
    setWithdrawals(wd || []);
    setReturns(ret || []);
    setProfitShares(ps || []);
    setInterestEntries(ie || []);
    setLedgerEntries(le || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  // Calculate partner summaries dynamically
  const partnerSummaries = useMemo(() => {
    return partners.map(partner => {
      const totalInvested = contributions
        .filter((c: any) => c.partner_id === partner.id)
        .reduce((sum: number, c: any) => sum + Number(c.amount || 0), 0);

      const totalWithdrawn = withdrawals
        .filter((w: any) => w.partner_id === partner.id)
        .reduce((sum: number, w: any) => sum + Number(w.amount || 0), 0);

      const totalReturned = returns
        .filter((r: any) => r.partner_id === partner.id)
        .reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0);

      // Interest cost: from contributions with interest rates
      const partnerContribs = contributions.filter((c: any) => c.partner_id === partner.id && Number(c.interest_rate) > 0);
      let totalInterestCost = 0;
      partnerContribs.forEach((c: any) => {
        const rate = Number(c.interest_rate) / 100;
        const amount = Number(c.amount);
        const startDate = new Date(c.date);
        const now = new Date();
        const days = Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
        const monthlyInterest = amount * rate;
        const dailyInterest = monthlyInterest / 30;
        totalInterestCost += dailyInterest * days;
      });
      totalInterestCost = Math.round(totalInterestCost);

      // Profit earned: calculate from ledger per project, then apply partner share %
      const partnerShares = profitShares.filter((s: any) => s.partner_id === partner.id);
      let totalProfitEarned = 0;
      partnerShares.forEach((share: any) => {
        const pid = share.project_id;
        // Revenue for this project
        const revenue = ledgerEntries
          .filter((e: any) => e.project_id === pid && (e.transaction_type === "Client Payment" || e.transaction_type === "Retention Release"))
          .reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
        // Costs for this project
        const costs = ledgerEntries
          .filter((e: any) => e.project_id === pid && ["Expense", "Vendor Payment", "Borrowing Interest"].includes(e.transaction_type))
          .reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
        const projectProfit = revenue - costs;
        if (projectProfit > 0) {
          totalProfitEarned += Math.round(projectProfit * (Number(share.share_percent) / 100));
        }
      });

      const currentBalance = totalInvested - totalWithdrawn - totalReturned;

      return {
        id: partner.id,
        name: partner.name,
        phone: partner.phone || "—",
        email: partner.email || "—",
        totalInvested,
        totalWithdrawn,
        totalReturned,
        totalInterestCost,
        totalProfitEarned,
        currentBalance,
      };
    });
  }, [partners, contributions, withdrawals, returns, profitShares, interestEntries, ledgerEntries]);

  const totalCapital = partnerSummaries.reduce((s, p) => s + p.totalInvested, 0);
  const totalWithdrawnAll = partnerSummaries.reduce((s, p) => s + p.totalWithdrawn, 0);
  const totalBalance = partnerSummaries.reduce((s, p) => s + p.currentBalance, 0);
  const totalInterest = partnerSummaries.reduce((s, p) => s + p.totalInterestCost, 0);

  const getName = (id: string, list: any[]) => list.find(i => i.id === id)?.name || "—";

  const handleContribution = async () => {
    if (!cPartnerId || !cAmount || !cDate) { toast.error("Fill required fields"); return; }
    const amount = Number(cAmount);
    const partnerName = getName(cPartnerId, partners);

    const { data: inserted, error } = await supabase.from("capital_contributions" as any).insert({
      partner_id: cPartnerId,
      project_id: cProjectId || null,
      amount,
      source: cSource,
      interest_rate: Number(cInterestRate) || 0,
      date: cDate,
      notes: cNotes || null,
    }).select().single();
    if (error) { toast.error("Failed to record contribution"); return; }

    // Create ledger entry with reference_id
    await createLedgerEntry({
      date: cDate,
      transaction_type: "Capital Contribution",
      debit_account: "Project Cash Account",
      credit_account: `${partnerName} Capital Account`,
      amount,
      description: `Capital contribution by ${partnerName} via ${cSource}`,
      reference_module: "capital_contributions",
      reference_id: (inserted as any)?.id,
      project_id: cProjectId || null,
    });

    toast.success("Capital contribution recorded");
    setContribOpen(false);
    setCPartnerId(""); setCProjectId(""); setCAmount(""); setCSource("Cash"); setCInterestRate(""); setCNotes("");
    setCDate(new Date().toISOString().split("T")[0]);
    fetchData();
  };

  const handleWithdrawal = async () => {
    if (!wPartnerId || !wAmount || !wDate) { toast.error("Fill required fields"); return; }
    const amount = Number(wAmount);
    const partnerName = getName(wPartnerId, partners);

    const { data: inserted, error } = await supabase.from("capital_withdrawals" as any).insert({
      partner_id: wPartnerId,
      project_id: wProjectId || null,
      amount,
      date: wDate,
      notes: wNotes || null,
    }).select().single();
    if (error) { toast.error("Failed to record withdrawal"); return; }

    await createLedgerEntry({
      date: wDate,
      transaction_type: "Capital Withdrawal",
      debit_account: `${partnerName} Capital Account`,
      credit_account: "Cash Account",
      amount,
      description: `Capital withdrawal by ${partnerName}`,
      reference_module: "capital_withdrawals",
      reference_id: (inserted as any)?.id,
      project_id: wProjectId || null,
    });

    toast.success("Withdrawal recorded");
    setWithdrawOpen(false);
    setWPartnerId(""); setWProjectId(""); setWAmount(""); setWNotes("");
    setWDate(new Date().toISOString().split("T")[0]);
    fetchData();
  };

  const handleReturn = async () => {
    if (!rPartnerId || !rAmount || !rDate) { toast.error("Fill required fields"); return; }
    const amount = Number(rAmount);
    const partnerName = getName(rPartnerId, partners);

    const { data: inserted, error } = await supabase.from("capital_returns" as any).insert({
      partner_id: rPartnerId,
      project_id: rProjectId || null,
      amount,
      date: rDate,
      notes: rNotes || null,
    }).select().single();
    if (error) { toast.error("Failed to record capital return"); return; }

    await createLedgerEntry({
      date: rDate,
      transaction_type: "Capital Return",
      debit_account: `${partnerName} Capital Account`,
      credit_account: "Cash Account",
      amount,
      description: `Capital returned to ${partnerName}`,
      reference_module: "capital_returns",
      reference_id: (inserted as any)?.id,
      project_id: rProjectId || null,
    });

    toast.success("Capital return recorded");
    setReturnOpen(false);
    setRPartnerId(""); setRProjectId(""); setRAmount(""); setRNotes("");
    setRDate(new Date().toISOString().split("T")[0]);
    fetchData();
  };

  const contribRows = contributions.map((c: any) => ({
    ...c,
    partnerName: getName(c.partner_id, partners),
    projectName: getName(c.project_id, projects),
    amountDisplay: fmt(Number(c.amount)),
    interestDisplay: Number(c.interest_rate) > 0 ? `${c.interest_rate}%/mo` : "—",
  }));

  const withdrawalRows = withdrawals.map((w: any) => ({
    ...w,
    partnerName: getName(w.partner_id, partners),
    projectName: getName(w.project_id, projects),
    amountDisplay: fmt(Number(w.amount)),
  }));

  const returnRows = returns.map((r: any) => ({
    ...r,
    partnerName: getName(r.partner_id, partners),
    projectName: getName(r.project_id, projects),
    amountDisplay: fmt(Number(r.amount)),
  }));

  const summaryRows = partnerSummaries.map(p => ({
    ...p,
    investedDisplay: fmt(p.totalInvested),
    withdrawnDisplay: fmt(p.totalWithdrawn),
    returnedDisplay: fmt(p.totalReturned),
    interestDisplay: fmt(p.totalInterestCost),
    profitDisplay: fmt(p.totalProfitEarned),
    balanceDisplay: fmt(p.currentBalance),
  }));

  if (loading) return <p className="text-center text-muted-foreground py-8">Loading...</p>;

  return (
    <div className="space-y-6">
      <PageHeader title="Partner Capital" description="Track partner investments, withdrawals, interest & returns">
        {canAdmin && (
          <div className="flex flex-wrap gap-2">
            <Dialog open={contribOpen} onOpenChange={setContribOpen}>
              <DialogTrigger asChild>
                <Button><ArrowDownLeft className="w-4 h-4 mr-1" /> Add Contribution</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader><DialogTitle>Record Capital Contribution</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label>Partner *</Label>
                    <Select value={cPartnerId} onValueChange={setCPartnerId}>
                      <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                      <SelectContent>{partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Project</Label>
                    <Select value={cProjectId} onValueChange={setCProjectId}>
                      <SelectTrigger><SelectValue placeholder="Select project (optional)" /></SelectTrigger>
                      <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Amount *</Label>
                      <Input type="number" placeholder="500000" value={cAmount} onChange={e => setCAmount(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date *</Label>
                      <Input type="date" value={cDate} onChange={e => setCDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Source of Money</Label>
                      <Select value={cSource} onValueChange={setCSource}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{SOURCES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Interest Rate (%/mo)</Label>
                      <Input type="number" placeholder="2" value={cInterestRate} onChange={e => setCInterestRate(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Notes</Label>
                    <Textarea placeholder="Additional details..." value={cNotes} onChange={e => setCNotes(e.target.value)} />
                  </div>
                  <Button className="w-full" onClick={handleContribution}>Record Contribution</Button>
                </div>
              </DialogContent>
            </Dialog>

            <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
              <DialogTrigger asChild>
                <Button variant="outline"><ArrowUpRight className="w-4 h-4 mr-1" /> Withdraw</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader><DialogTitle>Record Capital Withdrawal</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label>Partner *</Label>
                    <Select value={wPartnerId} onValueChange={setWPartnerId}>
                      <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                      <SelectContent>{partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Project</Label>
                    <Select value={wProjectId} onValueChange={setWProjectId}>
                      <SelectTrigger><SelectValue placeholder="Select project (optional)" /></SelectTrigger>
                      <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Amount *</Label>
                      <Input type="number" placeholder="100000" value={wAmount} onChange={e => setWAmount(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date *</Label>
                      <Input type="date" value={wDate} onChange={e => setWDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Notes</Label>
                    <Textarea placeholder="Reason for withdrawal..." value={wNotes} onChange={e => setWNotes(e.target.value)} />
                  </div>
                  <Button className="w-full" onClick={handleWithdrawal}>Record Withdrawal</Button>
                </div>
              </DialogContent>
            </Dialog>

            <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
              <DialogTrigger asChild>
                <Button variant="outline"><RotateCcw className="w-4 h-4 mr-1" /> Return Capital</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader><DialogTitle>Return Capital to Partner</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label>Partner *</Label>
                    <Select value={rPartnerId} onValueChange={setRPartnerId}>
                      <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                      <SelectContent>{partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Project</Label>
                    <Select value={rProjectId} onValueChange={setRProjectId}>
                      <SelectTrigger><SelectValue placeholder="Select project (optional)" /></SelectTrigger>
                      <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Amount *</Label>
                      <Input type="number" placeholder="200000" value={rAmount} onChange={e => setRAmount(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date *</Label>
                      <Input type="date" value={rDate} onChange={e => setRDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Notes</Label>
                    <Textarea placeholder="Details..." value={rNotes} onChange={e => setRNotes(e.target.value)} />
                  </div>
                  <Button className="w-full" onClick={handleReturn}>Return Capital</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </PageHeader>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Capital" value={fmt(totalCapital)} icon={Wallet} />
        <StatCard title="Total Withdrawn" value={fmt(totalWithdrawnAll)} icon={ArrowUpRight} />
        <StatCard title="Current Balance" value={fmt(totalBalance)} icon={Landmark} />
        <StatCard title="Interest Cost" value={fmt(totalInterest)} icon={TrendingUp} />
      </div>

      {/* Partner Capital Summary Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4" /> Partner Capital Summary</CardTitle>
        </CardHeader>
        <CardContent>
          {summaryRows.length === 0 ? (
            <p className="text-center text-muted-foreground py-4">No partners found. Add partners in Profit Sharing first.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="py-2 pr-4 font-medium text-muted-foreground">Partner</th>
                    <th className="py-2 pr-4 font-medium text-muted-foreground text-right">Invested</th>
                    <th className="py-2 pr-4 font-medium text-muted-foreground text-right">Withdrawn</th>
                    <th className="py-2 pr-4 font-medium text-muted-foreground text-right">Returned</th>
                    <th className="py-2 pr-4 font-medium text-muted-foreground text-right">Interest Cost</th>
                    <th className="py-2 pr-4 font-medium text-muted-foreground text-right">Profit Earned</th>
                    <th className="py-2 font-medium text-muted-foreground text-right">Current Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.map(row => (
                    <tr key={row.id} className="border-b border-border/50">
                      <td className="py-2.5 pr-4 font-medium">{row.name}</td>
                      <td className="py-2.5 pr-4 text-right text-primary">{row.investedDisplay}</td>
                      <td className="py-2.5 pr-4 text-right text-destructive">{row.withdrawnDisplay}</td>
                      <td className="py-2.5 pr-4 text-right text-muted-foreground">{row.returnedDisplay}</td>
                      <td className="py-2.5 pr-4 text-right text-destructive">{row.interestDisplay}</td>
                      <td className="py-2.5 pr-4 text-right text-primary">{row.profitDisplay}</td>
                      <td className="py-2.5 text-right font-semibold">{row.balanceDisplay}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Transaction Details */}
      <Tabs defaultValue="contributions">
        <TabsList>
          <TabsTrigger value="contributions">Contributions ({contributions.length})</TabsTrigger>
          <TabsTrigger value="withdrawals">Withdrawals ({withdrawals.length})</TabsTrigger>
          <TabsTrigger value="returns">Returns ({returns.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="contributions" className="mt-4">
          <DataTable
            title="Capital Contributions"
            columns={[
              { key: "date", label: "Date" },
              { key: "partnerName", label: "Partner" },
              { key: "projectName", label: "Project" },
              { key: "amountDisplay", label: "Amount" },
              { key: "source", label: "Source" },
              { key: "interestDisplay", label: "Interest Rate" },
              { key: "notes", label: "Notes" },
            ]}
            data={contribRows}
          />
        </TabsContent>

        <TabsContent value="withdrawals" className="mt-4">
          <DataTable
            title="Capital Withdrawals"
            columns={[
              { key: "date", label: "Date" },
              { key: "partnerName", label: "Partner" },
              { key: "projectName", label: "Project" },
              { key: "amountDisplay", label: "Amount" },
              { key: "notes", label: "Notes" },
            ]}
            data={withdrawalRows}
          />
        </TabsContent>

        <TabsContent value="returns" className="mt-4">
          <DataTable
            title="Capital Returns"
            columns={[
              { key: "date", label: "Date" },
              { key: "partnerName", label: "Partner" },
              { key: "projectName", label: "Project" },
              { key: "amountDisplay", label: "Amount" },
              { key: "notes", label: "Notes" },
            ]}
            data={returnRows}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
