import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

const mockBills = [
  { billNo: "BILL-001", project: "Highway Bridge Section A", date: "2025-04-15", amount: "₹25,00,000", retention: "₹2,50,000", payable: "₹22,50,000", status: "Paid" },
  { billNo: "BILL-002", project: "Highway Bridge Section A", date: "2025-05-20", amount: "₹18,00,000", retention: "₹1,80,000", payable: "₹16,20,000", status: "Pending" },
  { billNo: "BILL-003", project: "Commercial Complex Phase 2", date: "2025-05-01", amount: "₹32,00,000", retention: "₹3,20,000", payable: "₹28,80,000", status: "Paid" },
  { billNo: "BILL-004", project: "Flyover Construction", date: "2025-06-01", amount: "₹45,00,000", retention: "₹4,50,000", payable: "₹40,50,000", status: "Pending" },
];

export default function BillingPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Client Billing" description="Manage client bills and invoices">
        <Button><Plus className="w-4 h-4 mr-1" /> New Bill</Button>
      </PageHeader>
      <DataTable
        columns={[
          { key: "billNo", label: "Bill #" },
          { key: "project", label: "Project" },
          { key: "date", label: "Date" },
          { key: "amount", label: "Amount" },
          { key: "retention", label: "Retention (10%)" },
          { key: "payable", label: "Payable" },
          { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status === "Paid" ? "Approved" : "Pending"} /> },
        ]}
        data={mockBills}
      />
    </div>
  );
}
