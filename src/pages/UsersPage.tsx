import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Users } from "lucide-react";

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Manage system users and roles" />
      <Card>
        <CardContent className="p-8 text-center">
          <Users className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="font-semibold text-sm mb-2">User Management</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            User management will be available once authentication is set up. Enable login to manage users, roles, and permissions.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
