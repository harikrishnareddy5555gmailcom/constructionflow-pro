import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useState } from "react";

export default function SettingsPage() {
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gst, setGst] = useState("");
  const [address, setAddress] = useState("");

  const handleSave = () => {
    // Settings would be persisted once auth is set up
    toast.success("Settings saved locally");
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="System configuration" />
      <Card>
        <CardContent className="p-6 space-y-4">
          <h3 className="font-semibold text-sm mb-2">Company Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Company Name</Label><Input placeholder="Your company name" value={companyName} onChange={e => setCompanyName(e.target.value)} /></div>
            <div className="space-y-2"><Label>Email</Label><Input placeholder="info@company.com" value={email} onChange={e => setEmail(e.target.value)} /></div>
            <div className="space-y-2"><Label>Phone</Label><Input placeholder="+91 9876543210" value={phone} onChange={e => setPhone(e.target.value)} /></div>
            <div className="space-y-2"><Label>GST Number</Label><Input placeholder="27AABCU9603R1ZM" value={gst} onChange={e => setGst(e.target.value)} /></div>
          </div>
          <div className="space-y-2"><Label>Address</Label><Input placeholder="Office address" value={address} onChange={e => setAddress(e.target.value)} /></div>
          <Button className="mt-2" onClick={handleSave}>Save Settings</Button>
        </CardContent>
      </Card>
    </div>
  );
}
