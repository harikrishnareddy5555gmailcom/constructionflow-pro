import { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { supabase } from "@/integrations/supabase/client";

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function RetentionPage() {
  const [retention, setRetention] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      const [{ data: bills }, { data: proj }] = await Promise.all([
        supabase.from("bills").select("*").order("date", { ascending: false }),
        supabase.from("projects").select("id, name"),
      ]);
      const rows = (bills || [])
        .filter(b => (b.retention_amount || 0) > 0)
        .map(b => ({
          bill: b.bill_number,
          project: (proj || []).find(p => p.id === b.project_id)?.name || "—",
          amount: fmt(b.retention_amount),
          status: b.status === "Paid" ? "Held" : "Pending Bill",
          releaseDate: "—",
          released: fmt(0),
        }));
      setRetention(rows);
      setLoading(false);
    };
    fetch();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title="Retention" description="Track retention money held by clients" />
      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : retention.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No retention data. Create bills with retention to see data here.</p>
      ) : (
        <DataTable
          columns={[
            { key: "bill", label: "Bill #" },
            { key: "project", label: "Project" },
            { key: "amount", label: "Retention Amount" },
            { key: "released", label: "Released" },
            { key: "releaseDate", label: "Release Date" },
            { key: "status", label: "Status", render: () => <StatusBadge status="Pending" /> },
          ]}
          data={retention}
        />
      )}
    </div>
  );
}
