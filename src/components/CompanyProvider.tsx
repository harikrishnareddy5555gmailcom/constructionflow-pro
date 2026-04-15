import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

interface CompanySettings {
  companyName: string;
  logoUrl: string | null;
}

const CompanyContext = createContext<CompanySettings>({ companyName: "SR CONSTRUCTIONS", logoUrl: null });

export const useCompany = () => useContext(CompanyContext);

export function CompanyProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<CompanySettings>({ companyName: "SR CONSTRUCTIONS", logoUrl: null });

  // Update browser tab title when company name changes
  useEffect(() => {
    document.title = `${settings.companyName} ERP`;
  }, [settings.companyName]);

  // Update favicon when logo changes
  useEffect(() => {
    if (settings.logoUrl) {
      let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = settings.logoUrl;
    }
  }, [settings.logoUrl]);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("company_settings")
        .select("key, value")
        .in("key", ["company_name", "company_logo"]);
      if (data) {
        const map = Object.fromEntries(data.map((r: any) => [r.key, r.value || ""]));
        setSettings({
          companyName: map.company_name || "SR CONSTRUCTIONS",
          logoUrl: map.company_logo || null,
        });
      }
    };
    load();

    const channel = supabase
      .channel("company-settings-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "company_settings" }, () => load())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  return <CompanyContext.Provider value={settings}>{children}</CompanyContext.Provider>;
}
