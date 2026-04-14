import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { useCompany } from "@/components/CompanyProvider";
import { Loader2, User, Building2, Upload, X } from "lucide-react";

const SETTINGS_KEYS = ["company_name", "email", "phone", "gst", "address", "company_logo"] as const;

export default function SettingsPage() {
  const { user, role } = useAuth();
  const { logoUrl: currentLogo } = useCompany();

  const [fullName, setFullName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);

  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gst, setGst] = useState("");
  const [address, setAddress] = useState("");
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        if (map.company_logo) setLogoPreview(map.company_logo);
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

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error("Logo must be under 2MB"); return; }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleRemoveLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCompanySave = async () => {
    setSaving(true);
    let logoUrl = logoPreview;

    // Upload logo if new file selected
    if (logoFile) {
      const ext = logoFile.name.split(".").pop();
      const path = `logo.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("company-assets")
        .upload(path, logoFile, { upsert: true });
      if (uploadError) {
        toast.error("Logo upload failed: " + uploadError.message);
        setSaving(false);
        return;
      }
      const { data: urlData } = supabase.storage.from("company-assets").getPublicUrl(path);
      logoUrl = urlData.publicUrl + "?t=" + Date.now();
    }

    const entries = [
      { key: "company_name", value: companyName },
      { key: "email", value: email },
      { key: "phone", value: phone },
      { key: "gst", value: gst },
      { key: "address", value: address },
      { key: "company_logo", value: logoUrl || "" },
    ];
    for (const entry of entries) {
      const { error } = await supabase
        .from("company_settings")
        .upsert({ key: entry.key, value: entry.value, updated_at: new Date().toISOString() }, { onConflict: "key" });
      if (error) { toast.error(`Failed: ${error.message}`); setSaving(false); return; }
    }
    setLogoFile(null);
    toast.success("Company settings saved");
    setSaving(false);
  };

  if (profileLoading || loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Profile & system configuration" />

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

      {role === "admin" && (
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Building2 className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">Company Details</h3>
            </div>

            {/* Logo upload */}
            <div className="space-y-2">
              <Label>Company Logo</Label>
              <div className="flex items-center gap-4">
                {logoPreview ? (
                  <div className="relative">
                    <img src={logoPreview} alt="Logo" className="w-16 h-16 rounded-lg object-cover border border-border" />
                    <button
                      onClick={handleRemoveLogo}
                      className="absolute -top-2 -right-2 w-5 h-5 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="w-16 h-16 rounded-lg border-2 border-dashed border-muted-foreground/30 flex items-center justify-center cursor-pointer hover:border-primary/50 transition-colors"
                  >
                    <Upload className="w-5 h-5 text-muted-foreground" />
                  </div>
                )}
                <div>
                  <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                    {logoPreview ? "Change Logo" : "Upload Logo"}
                  </Button>
                  <p className="text-[10px] text-muted-foreground mt-1">PNG, JPG. Max 2MB.</p>
                </div>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleLogoSelect} />
              </div>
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
