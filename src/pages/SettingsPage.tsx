import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="System configuration" />
      <Card>
        <CardContent className="p-6 space-y-4">
          <h3 className="font-semibold text-sm mb-2">Company Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Company Name</Label><Input defaultValue="ContractFlow Pvt. Ltd." /></div>
            <div className="space-y-2"><Label>Email</Label><Input defaultValue="info@contractflow.com" /></div>
            <div className="space-y-2"><Label>Phone</Label><Input defaultValue="+91 9876543210" /></div>
            <div className="space-y-2"><Label>GST Number</Label><Input defaultValue="27AABCU9603R1ZM" /></div>
          </div>
          <div className="space-y-2"><Label>Address</Label><Input defaultValue="Office 402, Trade Center, Andheri, Mumbai" /></div>
          <Button className="mt-2">Save Settings</Button>
        </CardContent>
      </Card>
    </div>
  );
}
