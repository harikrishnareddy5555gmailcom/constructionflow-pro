import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Calendar, Image } from "lucide-react";

const mockWorkLogs = [
  { id: 1, project: "Highway Bridge Section A", date: "2025-06-02", description: "Foundation excavation completed for block C. Soil testing done.", status: "Approved", images: 3 },
  { id: 2, project: "Highway Bridge Section A", date: "2025-06-01", description: "Concrete pouring for pillars P1-P4. Curing started.", status: "Approved", images: 5 },
  { id: 3, project: "Commercial Complex Phase 2", date: "2025-06-02", description: "Second floor slab reinforcement binding completed.", status: "Pending", images: 2 },
  { id: 4, project: "Flyover Construction", date: "2025-06-01", description: "Pier cap construction started on pier P12.", status: "Pending", images: 4 },
  { id: 5, project: "Commercial Complex Phase 2", date: "2025-05-31", description: "Plumbing rough-in for floors 1-2 completed.", status: "Rejected", images: 1 },
];

export default function WorkLogsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Work Logs" description="Daily work progress entries">
        <Button><Plus className="w-4 h-4 mr-1" /> Add Work Log</Button>
      </PageHeader>

      <div className="space-y-3">
        {mockWorkLogs.map((log) => (
          <Card key={log.id} className="animate-fade-in">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium text-primary">{log.project}</span>
                    <StatusBadge status={log.status} />
                  </div>
                  <p className="text-sm">{log.description}</p>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{log.date}</span>
                    <span className="flex items-center gap-1"><Image className="w-3 h-3" />{log.images} images</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
