import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Landmark, TrendingDown, CreditCard as CreditCardIcon } from "lucide-react";

const mockBorrowings = [
  { id: 1, lender: "SBI Bank", borrowed: "₹10,00,000", rate: "1.5%", date: "2025-01-10", interest: "₹75,000", repaid: "₹3,00,000", balance: "₹7,75,000" },
  { id: 2, lender: "Ramesh Shah", borrowed: "₹5,00,000", rate: "2%", date: "2025-03-05", interest: "₹30,000", repaid: "₹0", balance: "₹5,30,000" },
  { id: 3, lender: "HDFC Credit Card", borrowed: "₹2,50,000", rate: "3%", date: "2025-04-20", interest: "₹11,250", repaid: "₹50,000", balance: "₹2,11,250" },
];

export default function BorrowingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Borrowings" description="Track borrowed money and interest">
        <Dialog>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Borrowing</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add Borrowing</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <Tabs defaultValue="loan">
                <TabsList className="w-full">
                  <TabsTrigger value="loan" className="flex-1">Loan</TabsTrigger>
                  <TabsTrigger value="credit-card" className="flex-1">Credit Card</TabsTrigger>
                </TabsList>
                <TabsContent value="loan" className="space-y-4 mt-4">
                  <div className="space-y-2"><Label>Lender Name</Label><Input placeholder="Enter lender name" /></div>
                  <div className="space-y-2"><Label>Amount (₹)</Label><Input type="number" placeholder="Enter amount" /></div>
                  <div className="space-y-2"><Label>Monthly Interest Rate (%)</Label><Input type="number" step="0.1" placeholder="e.g. 1.5" /></div>
                  <div className="space-y-2"><Label>Borrow Date</Label><Input type="date" /></div>
                  <div className="space-y-2"><Label>Notes</Label><Input placeholder="Optional notes" /></div>
                </TabsContent>
                <TabsContent value="credit-card" className="space-y-4 mt-4">
                  <div className="space-y-2"><Label>Credit Card Name</Label><Input placeholder="e.g. HDFC Regalia" /></div>
                  <div className="space-y-2"><Label>Withdrawal Amount (₹)</Label><Input type="number" placeholder="Enter amount" /></div>
                  <div className="space-y-2"><Label>Withdrawal Date</Label><Input type="date" /></div>
                  <div className="space-y-2"><Label>Processing Charge (₹)</Label><Input type="number" placeholder="Optional" /></div>
                  <div className="space-y-2"><Label>Penalty Charge (₹)</Label><Input type="number" placeholder="Optional" /></div>
                </TabsContent>
              </Tabs>
              <Button className="w-full">Add Borrowing</Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Borrowed" value="₹17,50,000" icon={Landmark} variant="accent" />
        <StatCard title="Total Interest" value="₹1,16,250" icon={TrendingDown} variant="warning" />
        <StatCard title="Total Repaid" value="₹3,50,000" icon={CreditCardIcon} variant="success" />
      </div>

      <DataTable
        title="All Borrowings"
        columns={[
          { key: "lender", label: "Lender" },
          { key: "borrowed", label: "Borrowed" },
          { key: "rate", label: "Rate/Month" },
          { key: "date", label: "Date" },
          { key: "interest", label: "Interest" },
          { key: "repaid", label: "Repaid" },
          { key: "balance", label: "Balance" },
        ]}
        data={mockBorrowings}
      />
    </div>
  );
}
