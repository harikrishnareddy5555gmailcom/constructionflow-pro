import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface DataTableColumn<T> {
  key: string;
  label: string;
  render?: (item: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  title?: string;
}

export function DataTable<T extends Record<string, any>>({ columns, data, title }: DataTableProps<T>) {
  return (
    <Card>
      {title && (
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className={cn(!title && "pt-6")}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                {columns.map((col) => (
                  <th key={col.key} className="text-left py-3 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((item, i) => (
                <tr key={i} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                  {columns.map((col) => (
                    <td key={col.key} className="py-3 px-3">
                      {col.render ? col.render(item) : item[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const variants: Record<string, string> = {
    "In Progress": "bg-accent/10 text-accent border-accent/20",
    "Completed": "bg-success/10 text-success border-success/20",
    "Not Started": "bg-muted text-muted-foreground",
    "On Hold": "bg-warning/10 text-warning border-warning/20",
    "Pending": "bg-warning/10 text-warning border-warning/20",
    "Payment Pending": "bg-warning/10 text-warning border-warning/20",
    "Approved": "bg-success/10 text-success border-success/20",
    "Received": "bg-success/10 text-success border-success/20",
    "Rejected": "bg-destructive/10 text-destructive border-destructive/20",
  };

  return (
    <Badge variant="outline" className={cn("text-[11px] font-medium", variants[status] || "")}>
      {status}
    </Badge>
  );
}
