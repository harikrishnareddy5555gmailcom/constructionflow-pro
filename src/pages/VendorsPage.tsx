import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Search, Phone, MapPin } from "lucide-react";

const mockVendors = [
  { id: 1, name: "Krishna Steel Traders", phone: "9876543210", workType: "Steel Supply", address: "Andheri, Mumbai", balance: "₹3,50,000" },
  { id: 2, name: "Raj Construction Co.", phone: "9988776655", workType: "Mason Work", address: "Thane, Mumbai", balance: "₹1,20,000" },
  { id: 3, name: "Metro Electricals", phone: "9112233445", workType: "Electrical", address: "Pune", balance: "₹85,000" },
  { id: 4, name: "Ganesh Transport", phone: "9556677889", workType: "Transport", address: "Nashik", balance: "₹2,10,000" },
];

export default function VendorsPage() {
  const [search, setSearch] = useState("");
  const filtered = mockVendors.filter((v) => v.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader title="Vendors" description="Manage contractors and suppliers">
        <Dialog>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Vendor</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add Vendor</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2"><Label>Vendor Name</Label><Input placeholder="Enter vendor name" /></div>
              <div className="space-y-2"><Label>Phone</Label><Input placeholder="Enter phone number" /></div>
              <div className="space-y-2"><Label>Work Type</Label><Input placeholder="e.g. Steel Supply" /></div>
              <div className="space-y-2"><Label>Address</Label><Input placeholder="Enter address" /></div>
              <Button className="w-full mt-2">Add Vendor</Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Search vendors..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((vendor) => (
          <Card key={vendor.id} className="animate-fade-in">
            <CardContent className="p-5">
              <h3 className="font-semibold text-sm mb-1">{vendor.name}</h3>
              <p className="text-xs text-muted-foreground mb-3">{vendor.workType}</p>
              <div className="space-y-1.5 text-xs text-muted-foreground">
                <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" />{vendor.phone}</div>
                <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" />{vendor.address}</div>
              </div>
              <div className="mt-3 pt-3 border-t">
                <p className="text-xs text-muted-foreground">Outstanding Balance</p>
                <p className="text-sm font-bold text-primary">{vendor.balance}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
