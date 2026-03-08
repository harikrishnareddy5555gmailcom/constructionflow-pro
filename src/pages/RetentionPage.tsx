import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";

const mockRetention = [
  { bill: "BILL-001", project: "Highway Bridge Section A", amount: "₹2,50,000", releaseDate: "—", released: "₹0", status: "Held" },
  { bill: "BILL-002", project: "Highway Bridge Section A", amount: "₹1,80,000", releaseDate: "—", released: "₹0", status: "Held" },
  { bill: "BILL-003", project: "Commercial Complex Phase 2", amount: "₹3,20,000", releaseDate: "—", released: "₹0", status: "Held" },
  { bill: "BILL-004", project: "Flyover Construction", amount: "₹4,50,000", releaseDate: "—", released: "₹0", status: "Held" },
];

export default function RetentionPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Retention" description="Track retention money held by clients" />
      <DataTable
        columns={[
          { key: "bill", label: "Bill #" },
          { key: "project", label: "Project" },
          { key: "amount", label: "Retention Amount" },
          { key: "released", label: "Released" },
          { key: "releaseDate", label: "Release Date" },
          { key: "status", label: "Status", render: () => <StatusBadge status="Pending" /> },
        ]}
        data={mockRetention}
      />
    </div>
  );
}
