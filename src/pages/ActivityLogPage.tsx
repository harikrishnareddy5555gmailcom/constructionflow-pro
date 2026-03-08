import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Activity, FolderPlus, Receipt, CreditCard, FileText, UserPlus } from "lucide-react";

const mockActivities = [
  { icon: FolderPlus, action: "New project created", detail: "Highway Bridge Section A", user: "Admin User", time: "2 hours ago" },
  { icon: Receipt, action: "Expense added", detail: "Steel TMT Bars - ₹4,50,000", user: "Rajesh Kumar", time: "3 hours ago" },
  { icon: FileText, action: "Bill generated", detail: "BILL-004 - ₹45,00,000", user: "Rajesh Kumar", time: "5 hours ago" },
  { icon: CreditCard, action: "Payment received", detail: "BILL-003 - ₹28,80,000", user: "Admin User", time: "1 day ago" },
  { icon: UserPlus, action: "User created", detail: "Suresh Patil - Supervisor", user: "Admin User", time: "2 days ago" },
  { icon: Receipt, action: "Borrowing recorded", detail: "SBI Bank - ₹10,00,000", user: "Rajesh Kumar", time: "3 days ago" },
];

export default function ActivityLogPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Activity Log" description="System activity history" />
      <div className="space-y-2">
        {mockActivities.map((activity, i) => {
          const Icon = activity.icon;
          return (
            <Card key={i} className="animate-fade-in">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="p-2 rounded-lg bg-muted">
                  <Icon className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">{activity.action}</p>
                  <p className="text-xs text-muted-foreground">{activity.detail}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium">{activity.user}</p>
                  <p className="text-xs text-muted-foreground">{activity.time}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
