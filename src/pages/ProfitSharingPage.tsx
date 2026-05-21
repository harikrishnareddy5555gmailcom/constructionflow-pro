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
import { Plus, Users, UserPlus, AlertTriangle, Pencil, Link2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function ProfitSharingPage() {
  const { canAdmin, user } = useAuth();
  const [partners, setPartners] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [shares, setShares] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Partner form
  const [addPartnerOpen, setAddPartnerOpen] = useState(false);
  const [pName, setPName] = useState("");
  const [pPhone, setPPhone] = useState("");
  const [pEmail, setPEmail] = useState("");

  // Add Share form
  const [addShareOpen, setAddShareOpen] = useState(false);
  const [sProjectId, setSProjectId] = useState("");
  const [sPartnerId, setSPartnerId] = useState("");
  const [sPercent, setSPercent] = useState("");

  // Edit Share form
  const [editShareOpen, setEditShareOpen] = useState(false);
  const [editingShare, setEditingShare] = useState<any>(null);
  const [ePartnerId, setEPartnerId] = useState("");
  const [ePercent, setEPercent] = useState("");

  // Link User to Partner
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkPartnerId, setLinkPartnerId] = useState("");
  const [linkUserId, setLinkUserId] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [
      { data: p }, { data: proj }, { data: sh }, { data: prof },
      { data: bills }, { data: pays }, { data: exps }, { data: rentPays }, { data: eqRent },
      { data: conPays }, { data: workContracts }, { data: borr }, { data: repays }, { data: interest }, { data: capital },
    ] = await Promise.all([
      supabase.from("partners").select("*").order("name"),
      supabase.from("projects").select("*"),
      supabase.from("profit_shares").select("*"),
      supabase.from("profiles").select("id, full_name, email"),
      supabase.from("bills").select("project_id, amount"),
      supabase.from("payments").select("project_id, amount, received_by, status"),
      supabase.from("expenses").select("project_id, amount, paid_by_partner_id"),
      supabase.from("rental_payments").select("amount, paid_by_partner_id, rental_id"),
      supabase.from("equipment_rentals").select("id, project_id, advance_paid, paid_by_partner_id"),
      supabase.from("contract_payments").select("amount, paid_by_partner_id, contract_id"),
      supabase.from("work_contracts").select("id, project_id"),
      supabase.from("borrowings").select("id, project_id, borrowed_amount, processing_fee, bank_charges, penalty_charges, borrowed_by"),
      supabase.from("repayments").select("amount, borrowing_id"),
      supabase.from("interest_entries").select("project_id, amount"),
      supabase.from("capital_contributions" as any).select("project_id, partner_id, amount"),
    ]);
    setPartners(p || []);
    setProjects(proj || []);
    setProfiles(prof || []);

    const rentalProjectMap = Object.fromEntries((eqRent || []).map((r: any) => [r.id, r.project_id]));
    const contractProjectMap = Object.fromEntries((workContracts || []).map((c: any) => [c.id, c.project_id]));
    const borrowingMap = Object.fromEntries((borr || []).map((b: any) => [b.id, b]));
    const revenueByProject: Record<string, number> = {};
    const costsByProject: Record<string, number> = {};
    const paidByPartnerProject: Record<string, number> = {};
    const receivedByPartnerProject: Record<string, number> = {};
    const cashInByProject: Record<string, number> = {};
    const cashOutByProject: Record<string, number> = {};
    const addPartnerProject = (map: Record<string, number>, projectId: string | null | undefined, partnerId: string | null | undefined, amount: number) => {
      if (!projectId || !partnerId) return;
      const key = `${projectId}::${partnerId}`;
      map[key] = (map[key] || 0) + Number(amount || 0);
    };
    const addProject = (map: Record<string, number>, projectId: string | null | undefined, amount: number) => {
      if (!projectId) return;
      map[projectId] = (map[projectId] || 0) + Number(amount || 0);
    };
    const findPartnerId = (value?: string | null) => {
      if (!value) return undefined;
      return (p || []).find((pa: any) => pa.id === value || pa.name.toLowerCase().trim() === value.toLowerCase().trim())?.id;
    };

    // Revenue = total bills raised (accrual)
    (bills || []).forEach(b => {
      const pid = b.project_id || "";
      revenueByProject[pid] = (revenueByProject[pid] || 0) + Number(b.amount || 0);
    });
    (pays || []).filter(p => p.status === "Received").forEach((payment: any) => {
      const amount = Number(payment.amount || 0);
      addProject(cashInByProject, payment.project_id, amount);
      addPartnerProject(receivedByPartnerProject, payment.project_id, findPartnerId(payment.received_by), amount);
    });
    // Costs = expenses + rental payments + rental advances + contract payments + interest + borrowing charges
    (exps || []).forEach(e => {
      const pid = e.project_id || "";
      const amount = Number(e.amount || 0);
      costsByProject[pid] = (costsByProject[pid] || 0) + amount;
      addProject(cashOutByProject, e.project_id, amount);
      addPartnerProject(paidByPartnerProject, e.project_id, e.paid_by_partner_id, amount);
    });
    (rentPays || []).forEach((r: any) => {
      const pid = rentalProjectMap[r.rental_id] || "";
      const amount = Number(r.amount || 0);
      costsByProject[pid] = (costsByProject[pid] || 0) + amount;
      addProject(cashOutByProject, pid, amount);
      addPartnerProject(paidByPartnerProject, pid, r.paid_by_partner_id, amount);
    });
    (eqRent || []).forEach((r: any) => {
      const pid = r.project_id || "";
      const amount = Number(r.advance_paid || 0);
      costsByProject[pid] = (costsByProject[pid] || 0) + amount;
      addProject(cashOutByProject, pid, amount);
      addPartnerProject(paidByPartnerProject, pid, r.paid_by_partner_id, amount);
    });
    (conPays || []).forEach((c: any) => {
      const pid = contractProjectMap[c.contract_id] || "";
      const amount = Number(c.amount || 0);
      costsByProject[pid] = (costsByProject[pid] || 0) + amount;
      addProject(cashOutByProject, pid, amount);
      addPartnerProject(paidByPartnerProject, pid, c.paid_by_partner_id, amount);
    });
    (interest || []).forEach((i: any) => {
      const pid = i.project_id || "";
      const amount = Number(i.amount || 0);
      costsByProject[pid] = (costsByProject[pid] || 0) + amount;
      addProject(cashOutByProject, pid, amount);
    });
    (borr || []).forEach((b: any) => {
      const pid = b.project_id || "";
      const charges = Number(b.processing_fee || 0) + Number(b.bank_charges || 0) + Number(b.penalty_charges || 0);
      const netBorrowed = Number(b.borrowed_amount || 0) - charges;
      costsByProject[pid] = (costsByProject[pid] || 0) + charges;
      addProject(cashInByProject, pid, netBorrowed);
      addProject(cashOutByProject, pid, charges);
      const partnerId = findPartnerId(b.borrowed_by);
      addPartnerProject(receivedByPartnerProject, pid, partnerId, netBorrowed);
      addPartnerProject(paidByPartnerProject, pid, partnerId, charges);
    });
    (repays || []).forEach((r: any) => {
      const amount = Number(r.amount || 0);
      const borrowing = borrowingMap[r.borrowing_id];
      addProject(cashOutByProject, borrowing?.project_id, amount);
      addPartnerProject(paidByPartnerProject, borrowing?.project_id, findPartnerId(borrowing?.borrowed_by), amount);
    });
    (capital || []).forEach((c: any) => {
      addPartnerProject(paidByPartnerProject, c.project_id, c.partner_id, Number(c.amount || 0));
    });

    const enriched = (sh || []).map(s => {
      const project = (proj || []).find(pr => pr.id === s.project_id);
      const partner = (p || []).find(pa => pa.id === s.partner_id);
      const revenue = revenueByProject[s.project_id] || 0;
      const costs = costsByProject[s.project_id] || 0;
      const profit = revenue - costs;
      const finalCashPool = (cashInByProject[s.project_id] || 0) - (cashOutByProject[s.project_id] || 0);
      const actualPaid = paidByPartnerProject[`${s.project_id}::${s.partner_id}`] || 0;
      const actualReceived = receivedByPartnerProject[`${s.project_id}::${s.partner_id}`] || 0;
      const currentNetCash = actualReceived - actualPaid;
      const shareAmount = Math.round(profit * (s.share_percent / 100));
      const finalSettlement = Math.round(finalCashPool * (s.share_percent / 100));
      const settlementDue = finalSettlement - currentNetCash;
      return {
        ...s,
        projectName: project?.name || "—",
        partnerName: partner?.name || "—",
        shareDisplay: `${s.share_percent}%`,
        investedDisplay: fmt(costs),
        receivedDisplay: fmt(revenue),
        actualPaidDisplay: fmt(actualPaid),
        actualReceivedDisplay: fmt(actualReceived),
        netCashDisplay: fmt(currentNetCash),
        finalSettlementDisplay: fmt(finalSettlement),
        settlementDueDisplay: settlementDue > 0 ? `Receive ${fmt(settlementDue)}` : settlementDue < 0 ? `Pay ${fmt(Math.abs(settlementDue))}` : fmt(0),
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

  // Edit share remaining calculation (exclude the current share being edited)
  const editProjectTotal = useMemo(() => {
    if (!editingShare) return 0;
    return shares
      .filter(s => s.project_id === editingShare.project_id && s.id !== editingShare.id)
      .reduce((sum, s) => sum + Number(s.share_percent), 0);
  }, [editingShare, shares]);
  const editRemaining = 100 - editProjectTotal;

  // Get unlinked profiles (profiles not yet linked to any partner)
  const unlinkedProfiles = useMemo(() => {
    const linkedUserIds = new Set(partners.filter(p => p.user_id).map(p => p.user_id));
    return profiles.filter(pr => !linkedUserIds.has(pr.id));
  }, [profiles, partners]);

  const handleAddPartner = async () => {
    if (!pName) { toast.error("Enter partner name"); return; }

    // Prevent duplicate: check if partner with same name exists
    const existingPartner = partners.find(p => p.name.toLowerCase().trim() === pName.toLowerCase().trim());
    if (existingPartner) {
      // Check if this is admin's name
      if (existingPartner.user_id === user?.id) {
        toast.error("Admin already exists as a partner");
      } else {
        toast.error("A partner with this name already exists");
      }
      return;
    }

    // Also check if admin profile name matches
    const { data: adminProfile } = await supabase.from("profiles").select("full_name").eq("id", user?.id || "").single();
    if (adminProfile && adminProfile.full_name.toLowerCase().trim() === pName.toLowerCase().trim()) {
      // Check if admin already has a partner record
      const adminPartner = partners.find(p => p.user_id === user?.id);
      if (adminPartner) {
        toast.error("Admin already exists as a partner");
        return;
      }
    }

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
    if (existing) { toast.error("This partner already has a share in this project"); return; }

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

  const openEditShare = (share: any) => {
    setEditingShare(share);
    setEPartnerId(share.partner_id);
    setEPercent(String(share.share_percent));
    setEditShareOpen(true);
  };

  const handleEditShare = async () => {
    if (!editingShare || !ePartnerId || !ePercent) { toast.error("Fill all fields"); return; }
    const percent = Number(ePercent);
    if (percent <= 0) { toast.error("Share must be greater than 0%"); return; }
    if (percent > editRemaining) {
      toast.error(`Cannot set ${percent}%. Only ${editRemaining}% available for this project.`);
      return;
    }
    // Check duplicate: if partner changed, ensure no existing share for that partner in same project
    if (ePartnerId !== editingShare.partner_id) {
      const existing = shares.find(s => s.project_id === editingShare.project_id && s.partner_id === ePartnerId && s.id !== editingShare.id);
      if (existing) { toast.error("This partner already has a share in this project"); return; }
    }

    const { error } = await supabase.from("profit_shares")
      .update({ partner_id: ePartnerId, share_percent: percent })
      .eq("id", editingShare.id);
    if (error) { toast.error("Failed to update profit share"); return; }
    toast.success("Profit share updated");
    setEditShareOpen(false);
    setEditingShare(null);
    fetchData();
  };

  const handleLinkUser = async () => {
    if (!linkPartnerId || !linkUserId) { toast.error("Select both partner and user"); return; }

    // Check if this user is already linked to another partner
    const alreadyLinked = partners.find(p => p.user_id === linkUserId);
    if (alreadyLinked) {
      toast.error(`This user is already linked to partner "${alreadyLinked.name}"`);
      return;
    }

    const { error } = await supabase.from("partners")
      .update({ user_id: linkUserId })
      .eq("id", linkPartnerId);
    if (error) { toast.error("Failed to link user to partner"); return; }
    toast.success("User account linked to partner successfully");
    setLinkOpen(false);
    setLinkPartnerId(""); setLinkUserId("");
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Profit Sharing" description="Partner profit distribution — shares must total 100% per project">
        {canAdmin && (
        <div className="flex flex-wrap gap-2">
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

          <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
            <DialogTrigger asChild>
              <Button variant="outline"><Link2 className="w-4 h-4 mr-1" /> Link User to Partner</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Link User Account to Partner</DialogTitle></DialogHeader>
              <p className="text-sm text-muted-foreground">Connect a system user account to an existing partner record. This allows the user to see their partner data when they log in.</p>
              <div className="space-y-4 py-4">
                <div className="space-y-1.5">
                  <Label>Partner</Label>
                  <Select value={linkPartnerId} onValueChange={setLinkPartnerId}>
                    <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                    <SelectContent>
                      {partners.filter(p => !p.user_id).map(p => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>User Account</Label>
                  <Select value={linkUserId} onValueChange={setLinkUserId}>
                    <SelectTrigger><SelectValue placeholder="Select user" /></SelectTrigger>
                    <SelectContent>
                      {unlinkedProfiles.map(pr => (
                        <SelectItem key={pr.id} value={pr.id}>{pr.full_name} ({pr.email})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button className="w-full" onClick={handleLinkUser}>Link User to Partner</Button>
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

      {/* Edit Share Dialog */}
      <Dialog open={editShareOpen} onOpenChange={setEditShareOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Profit Share</DialogTitle></DialogHeader>
          {editingShare && (
            <div className="space-y-4 py-4">
              <div className="p-3 rounded-lg bg-muted/50 text-sm">
                <p className="text-muted-foreground">Project: <span className="font-semibold text-foreground">{editingShare.projectName}</span></p>
                <div className="flex justify-between mt-1">
                  <span className="text-muted-foreground">Available:</span>
                  <span className="font-bold">{editRemaining}%</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Partner</Label>
                <Select value={ePartnerId} onValueChange={setEPartnerId}>
                  <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                  <SelectContent>
                    {partners.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Share % (max {editRemaining}%)</Label>
                <Input type="number" value={ePercent} onChange={e => setEPercent(e.target.value)} max={editRemaining} />
              </div>
              <Button className="w-full" onClick={handleEditShare}>Update Profit Share</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {partners.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4" /> Partners</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {partners.map(p => (
                <div key={p.id} className="p-3 rounded-lg bg-muted/50 text-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{p.name}</p>
                    {p.user_id && (
                      <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
                        <Link2 className="w-3 h-3 mr-1" /> Linked
                      </Badge>
                    )}
                  </div>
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
            { key: "investedDisplay", label: "Project Costs" },
            { key: "receivedDisplay", label: "Project Revenue" },
            { key: "projectProfit", label: "Project Profit" },
            { key: "actualPaidDisplay", label: "Actually Paid" },
            { key: "actualReceivedDisplay", label: "Actually Received" },
            { key: "netCashDisplay", label: "Net Cash" },
            { key: "profitDisplay", label: "Profit/Loss by %" },
            { key: "finalSettlementDisplay", label: "Final Cash by %" },
            { key: "settlementDueDisplay", label: "Final Settlement" },
            ...(canAdmin ? [{
              key: "actions" as const,
              label: "Actions",
              render: (row: any) => (
                <Button variant="ghost" size="icon" onClick={() => openEditShare(row)}>
                  <Pencil className="w-4 h-4" />
                </Button>
              ),
            }] : []),
          ]}
          data={shares}
        />
      )}
    </div>
  );
}
