import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet, BookOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const downloadCSV = (filename: string, headers: string[], rows: string[][]) => {
  const csv = [headers.join(","), ...rows.map(r => r.map(c => `"${c}"`).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export default function ReportsPage() {
  const [generating, setGenerating] = useState<string | null>(null);

  const generateReport = async (type: string) => {
    setGenerating(type);
    try {
      if (type === "ledger") {
        const [{ data: ledger }, { data: proj }] = await Promise.all([
          supabase.from("ledger_entries").select("*").order("date", { ascending: false }),
          supabase.from("projects").select("id, name"),
        ]);
        const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));
        downloadCSV("ledger_report.csv",
          ["Date", "Project", "Transaction Type", "Debit Account", "Credit Account", "Amount", "Description", "Ref Module", "Ref ID"],
          (ledger || []).map(e => [
            e.date, projMap[e.project_id || ""] || "—", e.transaction_type,
            e.debit_account, e.credit_account, String(e.amount),
            e.description || "—", e.reference_module, e.reference_id || "—",
          ])
        );
      } else if (type === "expenses") {
        const [{ data: exp }, { data: proj }] = await Promise.all([
          supabase.from("expenses").select("*").order("date", { ascending: false }),
          supabase.from("projects").select("id, name"),
        ]);
        const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));
        downloadCSV("expense_report.csv",
          ["Date", "Project", "Category", "Description", "Amount"],
          (exp || []).map(e => [e.date, projMap[e.project_id || ""] || "—", e.category || "—", e.description || "—", String(e.amount)])
        );
      } else if (type === "borrowings") {
        const { data: borr } = await supabase.from("borrowings").select("*").order("borrow_date", { ascending: false });
        downloadCSV("borrowing_report.csv",
          ["Date", "Lender", "Type", "Amount", "Rate%", "Processing Fee", "Status"],
          (borr || []).map(b => [b.borrow_date, b.lender, b.type, String(b.borrowed_amount), String(b.monthly_rate || 0), String(b.processing_fee || 0), b.status || "Active"])
        );
      } else if (type === "payments") {
        const [{ data: pay }, { data: proj }] = await Promise.all([
          supabase.from("payments").select("*").order("date", { ascending: false }),
          supabase.from("projects").select("id, name"),
        ]);
        const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));
        downloadCSV("payment_report.csv",
          ["Date", "Project", "Bill #", "Amount", "Status"],
          (pay || []).map(p => [p.date || "—", projMap[p.project_id || ""] || "—", p.bill_number || "—", String(p.amount), p.status || "Pending"])
        );
      } else if (type === "vendors") {
        const { data: v } = await supabase.from("vendors").select("*").order("name");
        downloadCSV("vendor_report.csv",
          ["Name", "Phone", "Work Type", "Address", "Balance"],
          (v || []).map(x => [x.name, x.phone || "—", x.work_type || "—", x.address || "—", String(x.balance || 0)])
        );
      } else if (type === "projects") {
        const { data: proj } = await supabase.from("projects").select("*").order("name");
        downloadCSV("project_report.csv",
          ["Name", "Client", "Location", "Contract Value", "Status", "Start", "End"],
          (proj || []).map(p => [p.name, p.client || "—", p.location || "—", String(p.contract_value || 0), p.status || "—", p.start_date || "—", p.end_date || "—"])
        );
      } else if (type === "profit") {
        const [{ data: proj }, { data: ledger }] = await Promise.all([
          supabase.from("projects").select("id, name"),
          supabase.from("ledger_entries").select("project_id, transaction_type, amount"),
        ]);
        const projMap = Object.fromEntries((proj || []).map(p => [p.id, p.name]));
        // Aggregate per project
        const projectData: Record<string, { revenue: number; expenses: number; vendor: number; interest: number }> = {};
        (ledger || []).forEach(e => {
          const pid = e.project_id || "unassigned";
          if (!projectData[pid]) projectData[pid] = { revenue: 0, expenses: 0, vendor: 0, interest: 0 };
          switch (e.transaction_type) {
            case "Client Bill": case "Retention Deduction": projectData[pid].revenue += e.amount; break;
            case "Expense": projectData[pid].expenses += e.amount; break;
            case "Vendor Payment": projectData[pid].vendor += e.amount; break;
            case "Borrowing Interest": projectData[pid].interest += e.amount; break;
          }
        });
        downloadCSV("project_profit_report.csv",
          ["Project", "Revenue", "Expenses", "Vendor Payments", "Interest", "Profit"],
          Object.entries(projectData).map(([pid, d]) => [
            projMap[pid] || "Unassigned",
            String(d.revenue), String(d.expenses), String(d.vendor), String(d.interest),
            String(d.revenue - d.expenses - d.vendor - d.interest),
          ])
        );
      }
      toast.success("Report downloaded");
    } catch {
      toast.error("Failed to generate report");
    }
    setGenerating(null);
  };

  const reports = [
    { key: "ledger", title: "Full Ledger Report", description: "Complete double-entry ledger with all transactions – single source of truth", icon: BookOpen },
    { key: "profit", title: "Project Profit Report", description: "Revenue minus expenses, vendor payments, and interest per project" },
    { key: "projects", title: "Project Report", description: "All projects with status and contract values" },
    { key: "expenses", title: "Expense Report", description: "Detailed expense breakdown by category and project" },
    { key: "borrowings", title: "Borrowing Report", description: "All borrowings with interest and repayment status" },
    { key: "payments", title: "Payment Report", description: "All client payments received" },
    { key: "vendors", title: "Vendor Report", description: "All vendors with contact and balance info" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Reports" description="Generate and export reports – all financials from ledger" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reports.map((report) => (
          <Card key={report.key} className="animate-fade-in">
            <CardContent className="p-5">
              <h3 className="font-semibold text-sm mb-1">{report.title}</h3>
              <p className="text-xs text-muted-foreground mb-4">{report.description}</p>
              <Button
                variant="outline"
                size="sm"
                disabled={generating === report.key}
                onClick={() => generateReport(report.key)}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 mr-1" />
                {generating === report.key ? "Generating..." : "Download CSV"}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
