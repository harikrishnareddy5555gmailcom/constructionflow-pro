import { useState, useEffect } from "react";
import { Bell, CalendarClock, CreditCard, Banknote, AlertTriangle, Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

interface Reminder {
  id: string;
  borrowing_id: string;
  reminder_type: string;
  due_day: number;
  emi_amount: number;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  is_active: boolean;
  lender?: string;
  borrowing_type?: string;
}

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

function getDueStatus(dueDay: number): { label: string; daysLeft: number; variant: "destructive" | "warning" | "default" | "success" } {
  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  // Calculate next due date
  let nextDueDate: Date;
  if (currentDay <= dueDay) {
    nextDueDate = new Date(currentYear, currentMonth, dueDay);
  } else {
    nextDueDate = new Date(currentYear, currentMonth + 1, dueDay);
  }

  const diffMs = nextDueDate.getTime() - today.getTime();
  const daysLeft = Math.ceil(diffMs / 86400000);

  if (daysLeft <= 0) return { label: "Due Today!", daysLeft: 0, variant: "destructive" };
  if (daysLeft <= 3) return { label: `Due in ${daysLeft}d`, daysLeft, variant: "destructive" };
  if (daysLeft <= 7) return { label: `Due in ${daysLeft}d`, daysLeft, variant: "warning" };
  return { label: `Due in ${daysLeft}d`, daysLeft, variant: "default" };
}

const typeIcon: Record<string, React.ElementType> = {
  emi: Banknote,
  repayment: CalendarClock,
  credit_card_due: CreditCard,
};

const typeLabel: Record<string, string> = {
  emi: "EMI",
  repayment: "Repayment",
  credit_card_due: "CC Due",
};

export function NotificationBell() {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [open, setOpen] = useState(false);

  const fetchReminders = async () => {
    const { data: rems } = await supabase
      .from("borrowing_reminders")
      .select("*")
      .eq("is_active", true)
      .order("due_day");

    if (!rems || rems.length === 0) { setReminders([]); return; }

    // Get borrowing details
    const borrowingIds = [...new Set(rems.map(r => r.borrowing_id))];
    const { data: borrs } = await supabase
      .from("borrowings")
      .select("id, lender, type")
      .in("id", borrowingIds);

    const bMap = Object.fromEntries((borrs || []).map(b => [b.id, b]));

    const enriched: Reminder[] = rems.map(r => ({
      ...r,
      lender: bMap[r.borrowing_id]?.lender || "Unknown",
      borrowing_type: bMap[r.borrowing_id]?.type || "loan",
    }));

    setReminders(enriched);
  };

  useEffect(() => { fetchReminders(); }, []);

  const urgentCount = reminders.filter(r => getDueStatus(r.due_day).daysLeft <= 7).length;

  const sorted = [...reminders].sort((a, b) => {
    const aStatus = getDueStatus(a.due_day);
    const bStatus = getDueStatus(b.due_day);
    return aStatus.daysLeft - bStatus.daysLeft;
  });

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative p-2 rounded-lg hover:bg-accent transition-colors"
      >
        <Bell className="w-5 h-5 text-muted-foreground" />
        {urgentCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold animate-pulse">
            {urgentCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 z-50 w-80 sm:w-96 rounded-xl border bg-card shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b bg-muted/50">
              <h3 className="text-sm font-semibold">Payment Reminders</h3>
              <p className="text-xs text-muted-foreground">{reminders.length} active reminder{reminders.length !== 1 ? "s" : ""}</p>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {sorted.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  <Check className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
                  No active reminders
                </div>
              ) : (
                sorted.map((r, i) => {
                  const status = getDueStatus(r.due_day);
                  const Icon = typeIcon[r.reminder_type] || CalendarClock;
                  return (
                    <div key={r.id}>
                      {i > 0 && <Separator />}
                      <div className="px-4 py-3 flex items-start gap-3 hover:bg-muted/30 transition-colors">
                        <div className={cn(
                          "p-2 rounded-lg shrink-0 mt-0.5",
                          status.variant === "destructive" ? "bg-destructive/15 text-destructive" :
                          status.variant === "warning" ? "bg-warning/15 text-warning" :
                          "bg-primary/10 text-primary"
                        )}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium truncate">{r.lender}</span>
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
                              {typeLabel[r.reminder_type] || r.reminder_type}
                            </Badge>
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-xs text-muted-foreground">
                              Due on {r.due_day}{r.due_day === 1 ? "st" : r.due_day === 2 ? "nd" : r.due_day === 3 ? "rd" : "th"} of every month
                            </span>
                          </div>
                          <div className="flex items-center justify-between mt-1.5">
                            {r.emi_amount > 0 && (
                              <span className="text-sm font-semibold">{fmt(r.emi_amount)}</span>
                            )}
                            <Badge
                              variant={status.variant === "destructive" ? "destructive" : "outline"}
                              className={cn(
                                "text-[10px] ml-auto",
                                status.variant === "warning" && "bg-warning/15 text-warning border-warning/30",
                                status.variant === "default" && "bg-muted"
                              )}
                            >
                              {status.variant === "destructive" && <AlertTriangle className="w-3 h-3 mr-1" />}
                              {status.label}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
