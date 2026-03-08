import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileDown, FileSpreadsheet } from "lucide-react";

const reports = [
  { title: "Project Profit Report", description: "Profit/loss breakdown for each project" },
  { title: "Expense Report", description: "Detailed expense breakdown by category and project" },
  { title: "Borrowing Report", description: "All borrowings with interest and repayment status" },
  { title: "Cash Flow Report", description: "Monthly income vs expenses overview" },
  { title: "Vendor Payment Report", description: "All vendor payments and outstanding balances" },
];

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Reports" description="Generate and export financial reports" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reports.map((report) => (
          <Card key={report.title} className="animate-fade-in">
            <CardContent className="p-5">
              <h3 className="font-semibold text-sm mb-1">{report.title}</h3>
              <p className="text-xs text-muted-foreground mb-4">{report.description}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm"><FileSpreadsheet className="w-3.5 h-3.5 mr-1" /> Excel</Button>
                <Button variant="outline" size="sm"><FileDown className="w-3.5 h-3.5 mr-1" /> PDF</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
