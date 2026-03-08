import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

const mockPayments = [
  { id: 1, bill: "BILL-001", project: "Highway Bridge Section A", amount: "₹22,50,000", date: "2025-04-25", status: "Received" },
  { id: 2, bill: "BILL-003", project: "Commercial Complex Phase 2", amount: "₹28,80,000", date: "2025-05-15", status: "Received" },
  { id: 3, bill: "BILL-002", project: "Highway Bridge Section A", amount: "₹16,20,000", date: "—", status: "Pending" },
  { id: 4, bill: "BILL-004", project: "Flyover Construction", amount: "₹40,50,000", date: "—", status: "Pending" },
];

export default function PaymentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Payments" description="Track client payments received">
        <Button><Plus className="w-4 h-4 mr-1" /> Record Payment</Button>
      </PageHeader>
      <DataTable
        columns={[
          { key: "bill", label: "Bill #" },
          { key: "project", label: "Project" },
          { key: "amount", label: "Amount" },
          { key: "date", label: "Date" },
          { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status === "Received" ? "Approved" : "Pending"} /> },
        ]}
        data={mockPayments}
      />
    </div>
  );
}
