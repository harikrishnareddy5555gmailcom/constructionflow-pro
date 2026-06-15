import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sparkles, Send, Mic, MicOff, Loader2, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { postLedger, expenseLedger, borrowingLedger, clientBillLedger, clientPaymentLedger, vendorPaymentLedger, retentionReleaseLedger, type LedgerEntry } from "@/lib/ledger";
import { useAuth } from "@/components/AuthProvider";

type ProposalType =
  | "expense" | "borrowing" | "money_transfer" | "work_log"
  | "vendor_payment" | "client_bill" | "client_payment" | "retention_release";

type ChatMsg = { role: "user" | "assistant"; content: string; proposals?: Proposal[] };
type Proposal = {
  type: ProposalType;
  summary: string;
  data: any;
  missing?: string[];
  status?: "pending" | "saved" | "cancelled";
};

function transferLedger(t: { id: string; date: string; project_id?: string | null; amount: number; from_person: string; to_person: string; purpose: string }): LedgerEntry[] {
  return [{
    date: t.date, project_id: t.project_id,
    transaction_type: "Money Transfer", reference_module: "money_transfers", reference_id: t.id,
    debit_account: `Cash – ${t.to_person}`, credit_account: `Cash – ${t.from_person}`,
    amount: t.amount, description: `${t.purpose}: ${t.from_person} → ${t.to_person}`,
  }];
}


interface Props { variant?: "floating" | "inline"; }

export function AIAssistant({ variant = "floating" }: Props) {
  const { profileName } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [vendors, setVendors] = useState<{ id: string; name: string }[]>([]);
  const [bills, setBills] = useState<{ id: string; bill_number: string; project_id: string | null; retention_amount: number }[]>([]);
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: "assistant", content: "Hi! I can record expenses, vendor payments, transfers, borrowings, client bills, payments, retention releases, and work logs — or answer 'How much spent on labour?', 'Profit on Anand project?', 'Receivable outstanding?', 'Total paid to Sundaram Steel?'." },
  ]);
  const [listening, setListening] = useState(false);
  const recogRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const [{ data: pa }, { data: pr }, { data: vn }, { data: bl }] = await Promise.all([
        supabase.from("partners").select("id, name"),
        supabase.from("projects").select("id, name").order("name"),
        supabase.from("vendors").select("id, name").order("name"),
        supabase.from("bills").select("id, bill_number, project_id, retention_amount").gt("retention_amount", 0).order("date", { ascending: false }).limit(50),
      ]);
      setPartners(pa || []);
      setProjects(pr || []);
      setVendors(vn || []);
      setBills(bl || []);
    })();
  }, []);


  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open]);

  const send = async (text: string) => {
    if (!text.trim() || loading) return;
    const userMsg: ChatMsg = { role: "user", content: text };
    const history = [...messages, userMsg];
    setMessages(history);
    setInput("");
    setLoading(true);

    // Collect still-pending (not saved/cancelled) proposals so AI can amend with follow-up info
    const pendingProposals: any[] = [];
    for (const m of messages) {
      if (m.role === "assistant" && m.proposals) {
        for (const p of m.proposals) {
          if (!p.status || p.status === "pending") {
            pendingProposals.push({ type: p.type, summary: p.summary, data: p.data, missing: p.missing });
          }
        }
      }
    }

    try {
      // Send messages including proposal context inlined into assistant text for memory
      const wireMessages = history.map(m => {
        if (m.role === "assistant" && m.proposals && m.proposals.length > 0) {
          return { role: m.role, content: `${m.content}\n[proposals: ${JSON.stringify(m.proposals.map(p => ({ type: p.type, data: p.data, missing: p.missing, status: p.status })))}]` };
        }
        return { role: m.role, content: m.content };
      });

      const { data, error } = await supabase.functions.invoke("ai-assistant", {
        body: { messages: wireMessages, pendingProposals },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const proposals: Proposal[] = (data?.proposals || []).map((p: any) => ({ ...p, status: "pending" }));
      const replyText = data?.ask ? `${data.reply || ""}\n\n${data.ask}` : (data?.reply || "Done.");
      setMessages(m => [...m, { role: "assistant", content: replyText, proposals }]);
    } catch (e: any) {
      setMessages(m => [...m, { role: "assistant", content: `❌ ${e.message || "Failed to reach AI"}` }]);
    } finally {
      setLoading(false);
    }
  };

  const updateProposal = (msgIdx: number, propIdx: number, patch: Partial<Proposal>) => {
    setMessages(ms => ms.map((m, i) => {
      if (i !== msgIdx || !m.proposals) return m;
      return { ...m, proposals: m.proposals.map((p, j) => j === propIdx ? { ...p, ...patch } : p) };
    }));
  };

  const patchProposalData = (msgIdx: number, propIdx: number, dataPatch: any) => {
    setMessages(ms => ms.map((m, i) => {
      if (i !== msgIdx || !m.proposals) return m;
      return {
        ...m, proposals: m.proposals.map((p, j) => {
          if (j !== propIdx) return p;
          const newData = { ...p.data, ...dataPatch };
          const newMissing = (p.missing || []).filter(f => !(f in dataPatch) || !dataPatch[f]);
          return { ...p, data: newData, missing: newMissing };
        }),
      };
    }));
  };

  const confirmProposal = async (msgIdx: number, propIdx: number, p: Proposal) => {
    if (p.missing && p.missing.length > 0) {
      toast.error(`Missing: ${p.missing.join(", ")}. Pick below or tell me in chat.`);
      return;
    }
    const addedBy = profileName || "AI Assistant";
    try {
      if (p.type === "expense") {
        if (!p.data.paid_by_partner_id) { toast.error("Select who paid"); return; }
        const { data, error } = await supabase.from("expenses").insert({
          amount: Number(p.data.amount),
          description: p.data.description || null,
          category: p.data.category || null,
          date: p.data.date || new Date().toISOString().split("T")[0],
          paid_by_partner_id: p.data.paid_by_partner_id,
          project_id: p.data.project_id || null,
          added_by: addedBy,
        }).select().single();
        if (error || !data) throw error || new Error("Insert failed");
        await postLedger(expenseLedger(data as any));
        toast.success("Expense saved");
      } else if (p.type === "borrowing") {
        const { data, error } = await supabase.from("borrowings").insert({
          type: p.data.type || "loan",
          lender: p.data.lender,
          borrowed_amount: Number(p.data.borrowed_amount),
          borrow_date: p.data.borrow_date || new Date().toISOString().split("T")[0],
          project_id: p.data.project_id || null,
          borrowed_by: p.data.borrowed_by || null,
          added_by: addedBy,
        }).select().single();
        if (error || !data) throw error || new Error("Insert failed");
        await postLedger(borrowingLedger(data as any));
        toast.success("Borrowing saved");
      } else if (p.type === "money_transfer") {
        const { data, error } = await supabase.from("money_transfers").insert({
          from_person: p.data.from_person,
          to_person: p.data.to_person,
          amount: Number(p.data.amount),
          date: p.data.date || new Date().toISOString().split("T")[0],
          purpose: p.data.purpose || "Transfer",
          transfer_type: p.data.transfer_type || "person_to_person",
          project_id: p.data.project_id || null,
          added_by: addedBy,
        }).select().single();
        if (error || !data) throw error || new Error("Insert failed");
        await postLedger(transferLedger(data as any));
        toast.success("Transfer saved");
      } else if (p.type === "work_log") {
        if (!p.data.project_id) { toast.error("Select project"); return; }
        const { error } = await supabase.from("work_logs").insert({
          project_id: p.data.project_id,
          date: p.data.date || new Date().toISOString().split("T")[0],
          description: p.data.description || null,
          status: p.data.status || "Pending",
        });
        if (error) throw error;
        toast.success("Work log saved");
      } else if (p.type === "vendor_payment") {
        const fromPartner = partners.find(x => x.id === p.data.from_partner_id);
        if (!fromPartner) { toast.error("Select partner who paid"); return; }
        if (!p.data.vendor_name) { toast.error("Vendor required"); return; }
        const { data, error } = await supabase.from("money_transfers").insert({
          from_person: fromPartner.name,
          to_person: p.data.vendor_name,
          amount: Number(p.data.amount),
          date: p.data.date || new Date().toISOString().split("T")[0],
          purpose: p.data.purpose || "Material Purchase",
          transfer_type: "person_to_vendor",
          project_id: p.data.project_id || null,
          added_by: addedBy,
        }).select().single();
        if (error || !data) throw error || new Error("Insert failed");
        await postLedger(vendorPaymentLedger({ id: data.id, date: data.date, project_id: data.project_id, amount: Number(data.amount), vendor_name: p.data.vendor_name }));
        toast.success("Vendor payment saved");
      } else if (p.type === "client_bill") {
        if (!p.data.project_id) { toast.error("Select project"); return; }
        const amount = Number(p.data.amount);
        const retPct = Number(p.data.retention_percent ?? 10);
        const retention_amount = Math.round((amount * retPct) / 100);
        const payable_amount = amount - retention_amount;
        const bill_number = p.data.bill_number || `BILL-${Date.now().toString().slice(-8)}`;
        const { data, error } = await supabase.from("bills").insert({
          project_id: p.data.project_id,
          bill_number,
          date: p.data.date || new Date().toISOString().split("T")[0],
          amount, retention_percent: retPct, retention_amount, payable_amount,
          status: "Pending",
        }).select().single();
        if (error || !data) throw error || new Error("Insert failed");
        await postLedger(clientBillLedger(data as any));
        toast.success(`Bill ${bill_number} saved`);
      } else if (p.type === "client_payment") {
        if (!p.data.project_id) { toast.error("Select project"); return; }
        const { data, error } = await supabase.from("payments").insert({
          project_id: p.data.project_id,
          bill_number: p.data.bill_number || null,
          amount: Number(p.data.amount),
          date: p.data.date || new Date().toISOString().split("T")[0],
          status: p.data.status || "Received",
          received_by: p.data.received_by || null,
          added_by: addedBy,
        }).select().single();
        if (error || !data) throw error || new Error("Insert failed");
        await postLedger(clientPaymentLedger(data as any));
        toast.success("Client payment saved");
      } else if (p.type === "retention_release") {
        if (!p.data.bill_id) { toast.error("Bill required"); return; }
        const refId = p.data.bill_id;
        await postLedger(retentionReleaseLedger({
          id: refId,
          date: p.data.date || new Date().toISOString().split("T")[0],
          project_id: p.data.project_id || null,
          amount: Number(p.data.amount),
        }));
        toast.success("Retention released");
      }

      updateProposal(msgIdx, propIdx, { status: "saved" });
    } catch (e: any) {
      toast.error(e.message || "Failed to save");
    }
  };

  const toggleMic = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { toast.error("Voice not supported in this browser"); return; }
    if (listening) { recogRef.current?.stop(); return; }
    const r = new SR();
    r.lang = "en-IN"; r.interimResults = false; r.continuous = false;
    r.onresult = (e: any) => setInput(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recogRef.current = r;
    setListening(true);
    r.start();
  };

  const renderInlineFixers = (msgIdx: number, propIdx: number, p: Proposal) => {
    if (p.status && p.status !== "pending") return null;
    const needsPaidByPartner = p.type === "expense" && !p.data.paid_by_partner_id;
    const needsFromPartner = p.type === "vendor_payment" && !p.data.from_partner_id;
    const needsVendor = p.type === "vendor_payment" && !p.data.vendor_name;
    const projectRequired = p.type === "work_log" || p.type === "client_bill" || p.type === "client_payment" || p.type === "retention_release";
    const projectShown = !p.data.project_id;
    const needsBill = p.type === "retention_release" && !p.data.bill_id;
    if (!needsPaidByPartner && !needsFromPartner && !needsVendor && !projectShown && !needsBill) return null;
    return (
      <div className="flex flex-wrap gap-2 pt-1">
        {needsPaidByPartner && (
          <Select onValueChange={(v) => patchProposalData(msgIdx, propIdx, { paid_by_partner_id: v })}>
            <SelectTrigger className="h-7 text-xs w-40"><SelectValue placeholder="Who paid?" /></SelectTrigger>
            <SelectContent>{partners.map(pa => <SelectItem key={pa.id} value={pa.id}>{pa.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {needsFromPartner && (
          <Select onValueChange={(v) => patchProposalData(msgIdx, propIdx, { from_partner_id: v })}>
            <SelectTrigger className="h-7 text-xs w-40"><SelectValue placeholder="Paid by partner" /></SelectTrigger>
            <SelectContent>{partners.map(pa => <SelectItem key={pa.id} value={pa.id}>{pa.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {needsVendor && (
          <Select onValueChange={(v) => patchProposalData(msgIdx, propIdx, { vendor_name: v })}>
            <SelectTrigger className="h-7 text-xs w-40"><SelectValue placeholder="Vendor" /></SelectTrigger>
            <SelectContent>{vendors.map(v => <SelectItem key={v.id} value={v.name}>{v.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {projectShown && (
          <Select onValueChange={(v) => patchProposalData(msgIdx, propIdx, { project_id: v })}>
            <SelectTrigger className="h-7 text-xs w-44"><SelectValue placeholder={projectRequired ? "Project (required)" : "Project (optional)"} /></SelectTrigger>
            <SelectContent>{projects.map(pr => <SelectItem key={pr.id} value={pr.id}>{pr.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {needsBill && (
          <Select onValueChange={(v) => {
            const b = bills.find(x => x.id === v);
            patchProposalData(msgIdx, propIdx, { bill_id: v, project_id: b?.project_id });
          }}>
            <SelectTrigger className="h-7 text-xs w-56"><SelectValue placeholder="Bill" /></SelectTrigger>
            <SelectContent>{bills.map(b => <SelectItem key={b.id} value={b.id}>{b.bill_number} (₹{b.retention_amount})</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>

    );
  };

  const ChatUI = (
    <div className="flex flex-col h-full">
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={m.role === "user"
              ? "max-w-[80%] bg-primary text-primary-foreground rounded-2xl px-4 py-2 text-sm"
              : "max-w-[90%] space-y-2"}>
              <div className="whitespace-pre-wrap text-sm">{m.content}</div>
              {m.proposals?.map((p, j) => (
                <Card key={j} className={p.status === "saved" ? "border-green-500/40 bg-green-500/5" : p.status === "cancelled" ? "opacity-50" : "border-primary/40"}>
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-primary/10 text-primary">{p.type.replace("_", " ")}</span>
                      <span className="text-xs flex-1">{p.summary}</span>
                    </div>
                    {p.missing && p.missing.length > 0 && (
                      <div className="text-[11px] text-warning">Missing: {p.missing.join(", ")}</div>
                    )}
                    <pre className="text-[10px] bg-muted/50 rounded p-2 overflow-auto max-h-32">{JSON.stringify(p.data, null, 2)}</pre>
                    {renderInlineFixers(i, j, p)}
                    {p.status === "saved" ? (
                      <div className="text-xs text-green-600 flex items-center gap-1"><Check className="w-3 h-3" /> Saved</div>
                    ) : p.status === "cancelled" ? (
                      <div className="text-xs text-muted-foreground">Cancelled</div>
                    ) : (
                      <div className="flex gap-2">
                        <Button size="sm" className="h-7 text-xs" onClick={() => confirmProposal(i, j, p)}>
                          <Check className="w-3 h-3 mr-1" /> Confirm & Save
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => updateProposal(i, j, { status: "cancelled" })}>
                          <X className="w-3 h-3 mr-1" /> Cancel
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-3 h-3 animate-spin" /> Thinking...
          </div>
        )}
      </div>
      <div className="border-t p-3 flex gap-2">
        <Button size="icon" variant={listening ? "default" : "outline"} onClick={toggleMic} disabled={loading}>
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </Button>
        <Input
          ref={inputRef}
          placeholder="Ramesh paid 5000 for cement..."
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") send(input); }}
          disabled={loading}
        />
        <Button size="icon" onClick={() => send(input)} disabled={loading || !input.trim()}>
          <Send className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );

  if (variant === "inline") {
    return <div className="h-[calc(100vh-12rem)] border rounded-lg bg-card">{ChatUI}</div>;
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          size="lg"
          className="fixed bottom-6 right-6 z-50 rounded-full h-14 w-14 shadow-2xl shadow-primary/40 hover:scale-105 transition-transform"
          aria-label="Open AI Assistant"
        >
          <Sparkles className="w-6 h-6" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
        <SheetHeader className="px-4 py-3 border-b">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Sparkles className="w-4 h-4 text-primary" /> AI Assistant
          </SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-hidden">{ChatUI}</div>
      </SheetContent>
    </Sheet>
  );
}
