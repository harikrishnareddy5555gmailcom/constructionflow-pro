import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Users, UserPlus } from "lucide-react";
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

    // Calculate profit per project: Received - Invested
    const investedByProject: Record<string, number> = {};
    const receivedByProject: Record<string, number> = {};

    (ledger || []).forEach(e => {
      const pid = e.project_id || "";
      const amt = e.amount || 0;
      switch (e.transaction_type) {
        // INVESTED (money going out)
        case "Expense":
        case "Vendor Payment":
          investedByProject[pid] = (investedByProject[pid] || 0) + amt; break;
        case "Borrowing":
        case "Credit Card Withdrawal":
          if (e.debit_account !== "Cash Account") // charges only
            investedByProject[pid] = (investedByProject[pid] || 0) + amt;
          break;
        case "Borrowing Interest":
          investedByProject[pid] = (investedByProject[pid] || 0) + amt; break;
        // RECEIVED (money coming in from clients)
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
    const { error } = await supabase.from("profit_shares").insert({
      project_id: sProjectId,
      partner_id: sPartnerId,
      share_percent: Number(sPercent),
    });
    if (error) { toast.error("Failed to add profit share"); return; }
    toast.success("Profit share added");
    setAddShareOpen(false);
    setSProjectId(""); setSPartnerId(""); setSPercent("");
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Profit Sharing" description="Partner profit distribution – calculated from ledger">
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
                <div className="space-y-1.5">
                  <Label>Partner</Label>
                  <Select value={sPartnerId} onValueChange={setSPartnerId}>
                    <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                    <SelectContent>
                      {partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Share %</Label><Input type="number" placeholder="50" value={sPercent} onChange={e => setSPercent(e.target.value)} /></div>
                <Button className="w-full" onClick={handleAddShare}>Add Profit Share</Button>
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
