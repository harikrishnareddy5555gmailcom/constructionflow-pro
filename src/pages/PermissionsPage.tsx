import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Shield } from "lucide-react";

export default function PermissionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Permissions" description="Control access to system modules" />
      <Card>
        <CardContent className="p-8 text-center">
          <Shield className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="font-semibold text-sm mb-2">Permissions & Roles</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Permission controls will be available once authentication and user roles are set up.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
