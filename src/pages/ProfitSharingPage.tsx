import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/DataTable";

const mockPartners = [
  { project: "Highway Bridge Section A", partner: "Partner A", share: "50%", profit: "₹7,83,500" },
  { project: "Highway Bridge Section A", partner: "Partner B", share: "50%", profit: "₹7,83,500" },
  { project: "Commercial Complex Phase 2", partner: "Partner A", share: "60%", profit: "₹12,48,000" },
  { project: "Commercial Complex Phase 2", partner: "Partner C", share: "40%", profit: "₹8,32,000" },
];

export default function ProfitSharingPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Profit Sharing" description="Partner profit distribution across projects" />
      <DataTable
        title="Partner Profit Distribution"
        columns={[
          { key: "project", label: "Project" },
          { key: "partner", label: "Partner" },
          { key: "share", label: "Share %" },
          { key: "profit", label: "Profit Share" },
        ]}
        data={mockPartners}
      />
    </div>
  );
}
