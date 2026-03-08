import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Search, Phone, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function VendorsPage() {
  const { canEdit } = useAuth();
  const [vendors, setVendors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [vName, setVName] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vWorkType, setVWorkType] = useState("");
  const [vAddress, setVAddress] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from("vendors").select("*").order("name");
    setVendors(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const filtered = vendors.filter(v => v.name.toLowerCase().includes(search.toLowerCase()));

  const handleAdd = async () => {
    if (!vName) { toast.error("Enter vendor name"); return; }
    const { error } = await supabase.from("vendors").insert({
      name: vName,
      phone: vPhone || null,
      work_type: vWorkType || null,
      address: vAddress || null,
    });
    if (error) { toast.error("Failed to add vendor"); return; }
    toast.success("Vendor added");
    setAddOpen(false);
    setVName(""); setVPhone(""); setVWorkType(""); setVAddress("");
    fetchData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Vendors" description="Manage contractors and suppliers">
        {canEdit && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Vendor</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add Vendor</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2"><Label>Vendor Name</Label><Input placeholder="Enter vendor name" value={vName} onChange={e => setVName(e.target.value)} /></div>
              <div className="space-y-2"><Label>Phone</Label><Input placeholder="Enter phone number" value={vPhone} onChange={e => setVPhone(e.target.value)} /></div>
              <div className="space-y-2"><Label>Work Type</Label><Input placeholder="e.g. Steel Supply" value={vWorkType} onChange={e => setVWorkType(e.target.value)} /></div>
              <div className="space-y-2"><Label>Address</Label><Input placeholder="Enter address" value={vAddress} onChange={e => setVAddress(e.target.value)} /></div>
              <Button className="w-full mt-2" onClick={handleAdd}>Add Vendor</Button>
            </div>
          </DialogContent>
        </Dialog>
        )}
      </PageHeader>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Search vendors..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : filtered.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No vendors yet. Add your first vendor above.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((vendor) => (
            <Card key={vendor.id} className="animate-fade-in">
              <CardContent className="p-5">
                <h3 className="font-semibold text-sm mb-1">{vendor.name}</h3>
                <p className="text-xs text-muted-foreground mb-3">{vendor.work_type || "—"}</p>
                <div className="space-y-1.5 text-xs text-muted-foreground">
                  {vendor.phone && <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" />{vendor.phone}</div>}
                  {vendor.address && <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" />{vendor.address}</div>}
                </div>
                <div className="mt-3 pt-3 border-t">
                  <p className="text-xs text-muted-foreground">Outstanding Balance</p>
                  <p className="text-sm font-bold text-primary">{fmt(vendor.balance || 0)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
