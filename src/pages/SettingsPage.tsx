import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { Loader2, User, Building2 } from "lucide-react";

const SETTINGS_KEYS = ["company_name", "email", "phone", "gst", "address"] as const;

export default function SettingsPage() {
  const { user, role } = useAuth();

  // Profile state
  const [fullName, setFullName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);

  // Company state (admin only)
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gst, setGst] = useState("");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    const loadProfile = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, email, phone")
        .eq("id", user.id)
        .single();
      if (data) {
        setFullName(data.full_name || "");
        setProfileEmail(data.email || user.email || "");
        setProfilePhone(data.phone || "");
      } else {
        setProfileEmail(user.email || "");
        setFullName(user.user_metadata?.full_name || "");
      }
      setProfileLoading(false);
    };
    loadProfile();
  }, [user]);

  useEffect(() => {
    if (role !== "admin") { setLoading(false); return; }
    const load = async () => {
      const { data } = await supabase
        .from("company_settings")
        .select("key, value")
        .in("key", [...SETTINGS_KEYS]);
      if (data) {
        const map = Object.fromEntries(data.map((r: any) => [r.key, r.value || ""]));
        setCompanyName(map.company_name || "");
        setEmail(map.email || "");
        setPhone(map.phone || "");
        setGst(map.gst || "");
        setAddress(map.address || "");
      }
      setLoading(false);
    };
    load();
  }, [role]);

  const handleProfileSave = async () => {
    if (!user) return;
    if (!fullName.trim()) { toast.error("Name is required"); return; }
    setProfileSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName.trim(), email: profileEmail.trim(), phone: profilePhone.trim(), updated_at: new Date().toISOString() })
      .eq("id", user.id);
    if (error) toast.error("Failed to save profile: " + error.message);
    else toast.success("Profile updated");
    setProfileSaving(false);
  };

  const handleCompanySave = async () => {
    setSaving(true);
    const entries = [
      { key: "company_name", value: companyName },
      { key: "email", value: email },
      { key: "phone", value: phone },
      { key: "gst", value: gst },
      { key: "address", value: address },
    ];
    for (const entry of entries) {
      const { error } = await supabase
        .from("company_settings")
        .upsert({ key: entry.key, value: entry.value, updated_at: new Date().toISOString() }, { onConflict: "key" });
      if (error) { toast.error(`Failed: ${error.message}`); setSaving(false); return; }
    }
    toast.success("Company settings saved");
    setSaving(false);
  };

  if (profileLoading || loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Profile & system configuration" />

      {/* User Profile */}
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <User className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">My Profile</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Full Name</Label><Input placeholder="Your name" value={fullName} onChange={e => setFullName(e.target.value)} /></div>
            <div className="space-y-2"><Label>Email</Label><Input placeholder="you@example.com" value={profileEmail} onChange={e => setProfileEmail(e.target.value)} /></div>
            <div className="space-y-2"><Label>Phone</Label><Input placeholder="+91 9876543210" value={profilePhone} onChange={e => setProfilePhone(e.target.value)} /></div>
          </div>
          <Button className="mt-2" onClick={handleProfileSave} disabled={profileSaving}>
            {profileSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Update Profile
          </Button>
        </CardContent>
      </Card>

      {/* Company Settings - admin only */}
      {role === "admin" && (
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Building2 className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">Company Details</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Company Name</Label><Input placeholder="Your company name" value={companyName} onChange={e => setCompanyName(e.target.value)} /></div>
              <div className="space-y-2"><Label>Email</Label><Input placeholder="info@company.com" value={email} onChange={e => setEmail(e.target.value)} /></div>
              <div className="space-y-2"><Label>Phone</Label><Input placeholder="+91 9876543210" value={phone} onChange={e => setPhone(e.target.value)} /></div>
              <div className="space-y-2"><Label>GST Number</Label><Input placeholder="27AABCU9603R1ZM" value={gst} onChange={e => setGst(e.target.value)} /></div>
            </div>
            <div className="space-y-2"><Label>Address</Label><Input placeholder="Office address" value={address} onChange={e => setAddress(e.target.value)} /></div>
            <Button className="mt-2" onClick={handleCompanySave} disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Company Settings
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
