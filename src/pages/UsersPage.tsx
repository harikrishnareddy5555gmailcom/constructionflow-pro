import { PageHeader } from "@/components/PageHeader";
import { DataTable, StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus } from "lucide-react";

const mockUsers = [
  { name: "Admin User", username: "admin", email: "admin@contractflow.com", mobile: "9876543210", role: "Admin", status: "Active" },
  { name: "Rajesh Kumar", username: "rajesh.k", email: "rajesh@contractflow.com", mobile: "9988776655", role: "Manager", status: "Active" },
  { name: "Suresh Patil", username: "suresh.p", email: "suresh@contractflow.com", mobile: "9112233445", role: "Supervisor", status: "Active" },
  { name: "Amit Shah", username: "amit.s", email: "amit@contractflow.com", mobile: "9556677889", role: "Manager", status: "Inactive" },
];

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Manage system users and roles">
        <Button><Plus className="w-4 h-4 mr-1" /> Add User</Button>
      </PageHeader>
      <DataTable
        columns={[
          { key: "name", label: "Name" },
          { key: "username", label: "Username" },
          { key: "email", label: "Email" },
          { key: "mobile", label: "Mobile" },
          { key: "role", label: "Role", render: (item: any) => <Badge variant="outline" className="text-[11px]">{item.role}</Badge> },
          { key: "status", label: "Status", render: (item: any) => <StatusBadge status={item.status === "Active" ? "Approved" : "Rejected"} /> },
        ]}
        data={mockUsers}
      />
    </div>
  );
}
