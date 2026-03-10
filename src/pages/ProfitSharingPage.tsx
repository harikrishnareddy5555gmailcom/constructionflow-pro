import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Users, UserPlus, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function ProfitSharingPage() {
  const { canAdmin } = useAuth();
  const [partners, setPartners] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [shares, setShares] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [addPartnerOpen, setAddPartnerOpen] = useState(false);
  const [pName, setPName] = useState("");
  const [pPhone, setPPhone] = useState("");
  const [pEmail, setPEmail] = useState("");

  const [addShareOpen, setAddShareOpen] = useState(false);
  const [sProjectId, setSProjectId] = useState("");
  const [sPartnerId, setSPartnerId] = useState("");
  const [sPercent, setSPercent] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: p }, { data: proj }, { data: sh }, { data: ledger }] = await Promise.all([
      supabase.from("partners").select("*").order("name"),
      supabase.from("projects").select("*"),
      supabase.from("profit_shares").select("*"),
      supabase.from("ledger_entries").select("project_id, transaction_type, debit_account, amount"),
    ]);
    setPartners(p || []);
    setProjects(proj || []);

    const investedByProject: Record<string, number> = {};
    const receivedByProject: Record<string, number> = {};

    (ledger || []).forEach(e => {
      const pid = e.project_id || "";
      const amt = e.amount || 0;
      switch (e.transaction_type) {
        case "Expense": case "Vendor Payment":
          investedByProject[pid] = (investedByProject[pid] || 0) + amt; break;
        case "Borrowing": case "Credit Card Withdrawal":
          if (e.debit_account !== "Cash Account")
            investedByProject[pid] = (investedByProject[pid] || 0) + amt; break;
        case "Borrowing Interest":
          investedByProject[pid] = (investedByProject[pid] || 0) + amt; break;
        case "Client Payment":
          receivedByProject[pid] = (receivedByProject[pid] || 0) + amt; break;
        case "Retention Release":
          receivedByProject[pid] = (receivedByProject[pid] || 0) + amt; break;
      }
    });

    const enriched = (sh || []).map(s => {
      const project = (proj || []).find(pr => pr.id === s.project_id);
      const partner = (p || []).find(pa => pa.id === s.partner_id);
      const invested = investedByProject[s.project_id] || 0;
      const received = receivedByProject[s.project_id] || 0;
      const profit = received - invested;
      const shareAmount = Math.round(profit * (s.share_percent / 100));
      return {
        ...s,
        projectName: project?.name || "—",
        partnerName: partner?.name || "—",
        shareDisplay: `${s.share_percent}%`,
        investedDisplay: fmt(invested),
        receivedDisplay: fmt(received),
        profitDisplay: fmt(shareAmount),
        projectProfit: fmt(profit),
      };
    });
    setShares(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  // Calculate total share per project for validation
  const projectShareTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    shares.forEach(s => {
      totals[s.project_id] = (totals[s.project_id] || 0) + Number(s.share_percent);
    });
    return totals;
  }, [shares]);

  const selectedProjectTotal = sProjectId ? (projectShareTotals[sProjectId] || 0) : 0;
  const remainingShare = 100 - selectedProjectTotal;
  const canAddShare = sPercent && Number(sPercent) > 0 && Number(sPercent) <= remainingShare;

  const handleAddPartner = async () => {
    if (!pName) { toast.error("Enter partner name"); return; }
    const { error } = await supabase.from("partners").insert({ name: pName, phone: pPhone || null, email: pEmail || null });
    if (error) { toast.error("Failed to add partner"); return; }
    toast.success("Partner added");
    setAddPartnerOpen(false);
    setPName(""); setPPhone(""); setPEmail("");
    fetchData();
  };

  const handleAddShare = async () => {
    if (!sProjectId || !sPartnerId || !sPercent) { toast.error("Fill all fields"); return; }
    const percent = Number(sPercent);
    if (percent <= 0) { toast.error("Share must be greater than 0%"); return; }
    if (percent > remainingShare) {
      toast.error(`Cannot add ${percent}%. Only ${remainingShare}% remaining for this project. Total must equal 100%.`);
      return;
    }
    // Check if this partner already has a share for this project
    const existing = shares.find(s => s.project_id === sProjectId && s.partner_id === sPartnerId);
    if (existing) { toast.error("This partner already has a share for this project. Edit the existing share instead."); return; }

    const { error } = await supabase.from("profit_shares").insert({
      project_id: sProjectId,
      partner_id: sPartnerId,
      share_percent: percent,
    });
    if (error) { toast.error("Failed to add profit share"); return; }
    toast.success("Profit share added");
    setAddShareOpen(false);
    setSProjectId(""); setSPartnerId(""); setSPercent("");
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Profit Sharing" description="Partner profit distribution — shares must total 100% per project">
        {canAdmin && (
        <div className="flex gap-2">
          <Dialog open={addPartnerOpen} onOpenChange={setAddPartnerOpen}>
            <DialogTrigger asChild>
              <Button variant="outline"><UserPlus className="w-4 h-4 mr-1" /> Add Partner</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add Partner</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-1.5"><Label>Name</Label><Input placeholder="Partner name" value={pName} onChange={e => setPName(e.target.value)} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Phone</Label><Input placeholder="Phone" value={pPhone} onChange={e => setPPhone(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Email</Label><Input placeholder="Email" value={pEmail} onChange={e => setPEmail(e.target.value)} /></div>
                </div>
                <Button className="w-full" onClick={handleAddPartner}>Add Partner</Button>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={addShareOpen} onOpenChange={setAddShareOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 mr-1" /> Add Profit Share</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add Profit Share</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-1.5">
                  <Label>Project</Label>
                  <Select value={sProjectId} onValueChange={setSProjectId}>
                    <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                    <SelectContent>
                      {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {sProjectId && (
                  <div className={`p-3 rounded-lg text-sm ${remainingShare <= 0 ? "bg-destructive/10 border border-destructive/20" : "bg-muted/50"}`}>
                    <div className="flex justify-between mb-1">
                      <span className="text-muted-foreground">Current Total:</span>
                      <span className="font-bold">{selectedProjectTotal}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Remaining:</span>
                      <span className={`font-bold ${remainingShare <= 0 ? "text-destructive" : "text-success"}`}>{remainingShare}%</span>
                    </div>
                    {remainingShare <= 0 && (
                      <div className="flex items-center gap-1 mt-2 text-destructive text-xs">
                        <AlertTriangle className="w-3 h-3" /> 100% allocated. Reduce existing shares first.
                      </div>
                    )}
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label>Partner</Label>
                  <Select value={sPartnerId} onValueChange={setSPartnerId}>
                    <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                    <SelectContent>
                      {partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Share % (max {remainingShare}%)</Label>
                  <Input type="number" placeholder={String(remainingShare)} value={sPercent}
                    onChange={e => setSPercent(e.target.value)} max={remainingShare} />
                </div>
                <Button className="w-full" onClick={handleAddShare} disabled={!canAddShare && remainingShare <= 0}>
                  Add Profit Share
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        )}
      </PageHeader>

      {partners.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4" /> Partners</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {partners.map(p => (
                <div key={p.id} className="p-3 rounded-lg bg-muted/50 text-sm">
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.phone || "—"} • {p.email || "—"}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Project Share Totals */}
      {Object.keys(projectShareTotals).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(projectShareTotals).map(([pid, total]) => {
            const project = projects.find(p => p.id === pid);
            return (
              <Badge key={pid} variant={total === 100 ? "default" : "outline"}
                className={`text-xs ${total === 100 ? "bg-success/10 text-success border-success/20" : total > 100 ? "bg-destructive/10 text-destructive border-destructive/20" : "bg-warning/10 text-warning border-warning/20"}`}>
                {project?.name || "—"}: {total}%
                {total === 100 ? " ✓" : total > 100 ? " ⚠ Over!" : ` (${100 - total}% left)`}
              </Badge>
            );
          })}
        </div>
      )}

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : shares.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No profit shares configured. Add partners and assign shares above.</p>
      ) : (
        <DataTable
          title="Partner Profit Distribution"
          columns={[
            { key: "projectName", label: "Project" },
            { key: "partnerName", label: "Partner" },
            { key: "shareDisplay", label: "Share %" },
            { key: "investedDisplay", label: "Invested" },
            { key: "receivedDisplay", label: "Received" },
            { key: "projectProfit", label: "Project Profit" },
            { key: "profitDisplay", label: "Partner's Share" },
          ]}
          data={shares}
        />
      )}
    </div>
  );
}
