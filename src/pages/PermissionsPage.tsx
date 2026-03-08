import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

const permissions = [
  { group: "Projects", items: ["Create project", "Edit project", "Delete project"] },
  { group: "Expenses", items: ["Add expense", "Edit expense", "Delete expense"] },
  { group: "Borrowings", items: ["Add borrowing", "Edit borrowing", "Delete borrowing"] },
  { group: "Work Logs", items: ["Add work logs", "Approve work logs", "Upload images", "Delete images"] },
  { group: "Reports", items: ["View reports"] },
];

export default function PermissionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Permissions" description="Control manager access to system modules" />
      <div className="space-y-4">
        {permissions.map((group) => (
          <Card key={group.group} className="animate-fade-in">
            <CardContent className="p-5">
              <h3 className="font-semibold text-sm mb-4">{group.group}</h3>
              <div className="space-y-3">
                {group.items.map((item) => (
                  <div key={item} className="flex items-center justify-between">
                    <Label className="text-sm font-normal">{item}</Label>
                    <Switch defaultChecked />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
