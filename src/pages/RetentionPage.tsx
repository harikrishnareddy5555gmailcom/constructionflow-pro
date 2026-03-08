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
      const [{ data: ledger }, { data: proj }] = await Promise.all([
        supabase.from("ledger_entries").select("*").in("transaction_type", ["Retention Deduction", "Retention Release"]).order("date", { ascending: false }),
        supabase.from("projects").select("id, name"),
      ]);

      // Group by reference_id (bill id) for deductions
      const deductions: Record<string, { amount: number; date: string; project_id: string | null; ref_id: string }> = {};
      const releases: Record<string, number> = {};

      (ledger || []).forEach(e => {
        const refId = e.reference_id || e.id;
        if (e.transaction_type === "Retention Deduction") {
          deductions[refId] = { amount: e.amount, date: e.date, project_id: e.project_id, ref_id: refId };
        } else if (e.transaction_type === "Retention Release") {
          releases[refId] = (releases[refId] || 0) + e.amount;
        }
      });

      const rows = Object.entries(deductions).map(([refId, d]) => {
        const released = releases[refId] || 0;
        const held = d.amount - released;
        return {
          id: refId,
          project: (proj || []).find(p => p.id === d.project_id)?.name || "—",
          amount: fmt(d.amount),
          released: fmt(released),
          held: fmt(held),
          status: held <= 0 ? "Released" : "Held",
          date: d.date,
        };
      });

      setRetention(rows);
      setLoading(false);
    };
    fetch();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title="Retention" description="Track retention money held by clients – from ledger" />
      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : retention.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No retention data. Create bills with retention to see data here.</p>
      ) : (
        <DataTable
          columns={[
            { key: "date", label: "Date" },
            { key: "project", label: "Project" },
            { key: "amount", label: "Retention Amount" },
            { key: "released", label: "Released" },
            { key: "held", label: "Still Held" },
            { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status === "Released" ? "Approved" : "Pending"} /> },
          ]}
          data={retention}
        />
      )}
    </div>
  );
}
