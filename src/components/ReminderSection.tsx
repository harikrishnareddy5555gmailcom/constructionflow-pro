import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Bell, Pencil, Trash2, CalendarClock, CreditCard, Banknote, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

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
}

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const typeLabel: Record<string, string> = { emi: "EMI", repayment: "Repayment", credit_card_due: "CC Due" };
const typeIcon: Record<string, React.ElementType> = { emi: Banknote, repayment: CalendarClock, credit_card_due: CreditCard };

function getDueStatus(dueDay: number) {
  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  let nextDueDate: Date;
  if (currentDay <= dueDay) {
    nextDueDate = new Date(currentYear, currentMonth, dueDay);
  } else {
    nextDueDate = new Date(currentYear, currentMonth + 1, dueDay);
  }
  const diffMs = nextDueDate.getTime() - today.getTime();
  const daysLeft = Math.ceil(diffMs / 86400000);
  if (daysLeft <= 0) return { label: "Due Today!", daysLeft: 0, variant: "destructive" as const };
  if (daysLeft <= 3) return { label: `Due in ${daysLeft}d`, daysLeft, variant: "destructive" as const };
  if (daysLeft <= 7) return { label: `Due in ${daysLeft}d`, daysLeft, variant: "warning" as const };
  return { label: `Due in ${daysLeft}d`, daysLeft, variant: "default" as const };
}

export function ReminderSection({ borrowingId, canAdmin }: { borrowingId: string; canAdmin: boolean }) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState("emi");
  const [formDueDay, setFormDueDay] = useState("1");
  const [formAmount, setFormAmount] = useState("");
  const [formEndDate, setFormEndDate] = useState("");

  const fetchReminders = async () => {
    const { data } = await supabase
      .from("borrowing_reminders")
      .select("*")
      .eq("borrowing_id", borrowingId)
      .order("due_day");
    setReminders(data || []);
  };

  useEffect(() => { fetchReminders(); }, [borrowingId]);

  const resetForm = () => {
    setFormType("emi"); setFormDueDay("1"); setFormAmount(""); setFormEndDate("");
    setShowAddForm(false); setEditingId(null);
  };

  const handleSave = async () => {
    if (!formDueDay || Number(formDueDay) < 1 || Number(formDueDay) > 31) {
      toast.error("Due day must be between 1-31"); return;
    }

    const payload = {
      borrowing_id: borrowingId,
      reminder_type: formType,
      due_day: Number(formDueDay),
      emi_amount: Number(formAmount) || 0,
      end_date: formEndDate || null,
      is_active: true,
    };

    if (editingId) {
      const { error } = await supabase.from("borrowing_reminders").update(payload).eq("id", editingId);
      if (error) { toast.error("Failed to update reminder"); return; }
      toast.success("Reminder updated");
    } else {
      const { error } = await supabase.from("borrowing_reminders").insert(payload);
      if (error) { toast.error("Failed to add reminder"); return; }
      toast.success("Reminder added");
    }
    resetForm();
    fetchReminders();
  };

  const handleToggle = async (id: string, currentActive: boolean) => {
    const { error } = await supabase.from("borrowing_reminders").update({ is_active: !currentActive }).eq("id", id);
    if (error) { toast.error("Failed to update"); return; }
    toast.success(currentActive ? "Reminder disabled" : "Reminder enabled");
    fetchReminders();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("borrowing_reminders").delete().eq("id", id);
    if (error) { toast.error("Failed to delete"); return; }
    toast.success("Reminder deleted");
    fetchReminders();
  };

  const startEdit = (r: Reminder) => {
    setEditingId(r.id);
    setFormType(r.reminder_type);
    setFormDueDay(String(r.due_day));
    setFormAmount(String(r.emi_amount || ""));
    setFormEndDate(r.end_date || "");
    setShowAddForm(true);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <Bell className="w-3 h-3" /> Reminders ({reminders.length})
        </h4>
        {canAdmin && !showAddForm && (
          <Button variant="ghost" size="sm" className="text-xs h-6 px-2" onClick={() => { resetForm(); setShowAddForm(true); }}>
            + Add
          </Button>
        )}
      </div>

      {reminders.length === 0 && !showAddForm && (
        <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-3 text-center">No reminders set</p>
      )}

      {reminders.map(r => {
        const status = getDueStatus(r.due_day);
        const Icon = typeIcon[r.reminder_type] || CalendarClock;
        return (
          <div key={r.id} className={cn(
            "px-3 py-2 rounded-lg border text-sm flex items-center gap-3",
            !r.is_active ? "opacity-50 bg-muted/30" :
            status.variant === "destructive" ? "bg-destructive/5 border-destructive/20" :
            status.variant === "warning" ? "bg-warning/5 border-warning/20" :
            "bg-muted/50"
          )}>
            <Icon className="w-4 h-4 shrink-0 text-muted-foreground" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-xs">{typeLabel[r.reminder_type]}</span>
                <span className="text-xs text-muted-foreground">• Day {r.due_day}</span>
                {r.emi_amount > 0 && <span className="text-xs font-semibold ml-auto">{fmt(r.emi_amount)}</span>}
              </div>
              {r.is_active && (
                <Badge
                  variant={status.variant === "destructive" ? "destructive" : "outline"}
                  className={cn("text-[9px] mt-1", status.variant === "warning" && "bg-warning/15 text-warning border-warning/30")}
                >
                  {status.label}
                </Badge>
              )}
            </div>
            {canAdmin && (
              <div className="flex items-center gap-1 shrink-0">
                <Switch checked={r.is_active} onCheckedChange={() => handleToggle(r.id, r.is_active)} className="scale-75" />
                <button onClick={() => startEdit(r)} className="p-1 text-muted-foreground hover:text-foreground"><Pencil className="w-3 h-3" /></button>
                <button onClick={() => handleDelete(r.id)} className="p-1 text-destructive/50 hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
              </div>
            )}
          </div>
        );
      })}

      {showAddForm && (
        <div className="space-y-2.5 p-3 rounded-xl border border-primary/20 bg-primary/5">
          <h4 className="text-xs font-semibold">{editingId ? "Edit Reminder" : "Add Reminder"}</h4>
          <Select value={formType} onValueChange={setFormType}>
            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="emi">EMI Payment</SelectItem>
              <SelectItem value="repayment">Loan Repayment</SelectItem>
              <SelectItem value="credit_card_due">Credit Card Due Date</SelectItem>
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[10px]">Due Day (1-31)</Label>
              <Input type="number" min="1" max="31" className="h-8 text-xs" value={formDueDay} onChange={e => setFormDueDay(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">Amount (₹)</Label>
              <Input type="number" className="h-8 text-xs" value={formAmount} onChange={e => setFormAmount(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px]">End Date (optional)</Label>
            <Input type="date" className="h-8 text-xs" value={formEndDate} onChange={e => setFormEndDate(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button size="sm" className="flex-1 h-7 text-xs" onClick={handleSave}>{editingId ? "Update" : "Save"}</Button>
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={resetForm}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}
