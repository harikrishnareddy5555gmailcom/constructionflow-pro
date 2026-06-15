// AI Assistant: turns natural language into structured proposals + answers analytics questions.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: 'AI not configured' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { messages, pendingProposals } = await req.json();
    if (!Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: 'messages required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const [{ data: partners }, { data: projects }, { data: vendors }] = await Promise.all([
      admin.from('partners').select('id, name'),
      admin.from('projects').select('id, name, status'),
      admin.from('vendors').select('id, name'),
    ]);

    // Analytics window: last 180 days
    const since = new Date(Date.now() - 180 * 86400000).toISOString().split('T')[0];
    const [
      { data: recentExpenses },
      { data: recentBorrowings },
      { data: recentTransfers },
      { data: recentRepayments },
      { data: allBills },
      { data: allPayments },
      { data: retentionReleases },
      { data: profitShares },
      { data: capitalContribs },
    ] = await Promise.all([
      admin.from('expenses').select('amount, date, category, description, paid_by_partner_id, project_id').gte('date', since),
      admin.from('borrowings').select('borrowed_amount, lender, type, borrow_date, project_id, borrowed_by'),
      admin.from('money_transfers').select('amount, from_person, to_person, date, purpose, transfer_type, project_id').gte('date', since),
      admin.from('repayments').select('amount, date'),
      admin.from('bills').select('id, bill_number, project_id, date, amount, retention_amount, payable_amount, status'),
      admin.from('payments').select('amount, date, project_id, bill_number, status'),
      admin.from('ledger_entries').select('amount, project_id, reference_id, date').eq('transaction_type', 'Retention Release'),
      admin.from('profit_shares').select('project_id, partner_id, share_percent'),
      admin.from('capital_contributions').select('amount, partner_id, project_id'),
    ]);

    // Aggregations
    const sum = (arr: any[], key: string) => arr.reduce((s, r) => s + Number(r[key] || 0), 0);
    const groupSum = (arr: any[], keyField: string, valField: string) => {
      const out: Record<string, number> = {};
      for (const r of arr) {
        const k = r[keyField] ?? 'unknown';
        out[k] = (out[k] || 0) + Number(r[valField] || 0);
      }
      return out;
    };

    const partnerName = (id: string) => partners?.find(p => p.id === id)?.name || id;
    const projectName = (id: string) => projects?.find(p => p.id === id)?.name || id;

    const expensesByPartner = Object.fromEntries(
      Object.entries(groupSum(recentExpenses || [], 'paid_by_partner_id', 'amount'))
        .map(([k, v]) => [partnerName(k), v])
    );
    const expensesByProject = Object.fromEntries(
      Object.entries(groupSum(recentExpenses || [], 'project_id', 'amount'))
        .map(([k, v]) => [projectName(k), v])
    );
    const expensesByCategory = groupSum(recentExpenses || [], 'category', 'amount');
    const borrowingsByLender = groupSum(recentBorrowings || [], 'lender', 'borrowed_amount');

    // Vendor payments = money_transfers with transfer_type='person_to_vendor'
    const vendorTransfers = (recentTransfers || []).filter((t: any) => t.transfer_type === 'person_to_vendor');
    const paidByVendor = groupSum(vendorTransfers, 'to_person', 'amount');

    // Client billing / receivables / retention
    const totalBilled = sum(allBills || [], 'payable_amount');
    const totalReceived = sum((allPayments || []).filter((p: any) => p.status !== 'Pending'), 'amount');
    const totalRetentionHeld = sum(allBills || [], 'retention_amount');
    const totalRetentionReleased = sum(retentionReleases || [], 'amount');
    const retentionOutstanding = Math.max(0, totalRetentionHeld - totalRetentionReleased);
    const receivableOutstanding = Math.max(0, totalBilled - totalReceived);

    // Per-project revenue / expense / profit
    const revenueByProject = Object.fromEntries(
      Object.entries(groupSum(allBills || [], 'project_id', 'payable_amount')).map(([k, v]) => [projectName(k), v])
    );
    const profitByProject: Record<string, number> = {};
    for (const proj of projects || []) {
      const rev = (allBills || []).filter((b: any) => b.project_id === proj.id).reduce((s, b: any) => s + Number(b.payable_amount || 0), 0);
      const exp = (recentExpenses || []).filter((e: any) => e.project_id === proj.id).reduce((s, e: any) => s + Number(e.amount || 0), 0);
      profitByProject[proj.name] = rev - exp;
    }

    const today = new Date().toISOString().split('T')[0];
    const partnerList = (partners || []).map(p => `- ${p.name} (id:${p.id})`).join('\n');
    const projectList = (projects || []).map(p => `- ${p.name} [${p.status}] (id:${p.id})`).join('\n');
    const vendorList = (vendors || []).map(v => `- ${v.name} (id:${v.id})`).join('\n');
    const billList = (allBills || []).slice(0, 30).map((b: any) =>
      `- ${b.bill_number} | project:${projectName(b.project_id)} | payable:₹${b.payable_amount} | retention:₹${b.retention_amount} | status:${b.status} | id:${b.id}`
    ).join('\n');

    const analytics = {
      window_days: 180,
      total_expenses: sum(recentExpenses || [], 'amount'),
      total_borrowings: sum(recentBorrowings || [], 'borrowed_amount'),
      total_repayments: sum(recentRepayments || [], 'amount'),
      outstanding_loans: sum(recentBorrowings || [], 'borrowed_amount') - sum(recentRepayments || [], 'amount'),
      total_transfers: sum(recentTransfers || [], 'amount'),
      expenses_by_partner: expensesByPartner,
      expenses_by_project: expensesByProject,
      expenses_by_category: expensesByCategory,
      borrowings_by_lender: borrowingsByLender,
      vendor_payments_total: sum(vendorTransfers, 'amount'),
      paid_by_vendor: paidByVendor,
      client_billing: {
        total_billed: totalBilled,
        total_received: totalReceived,
        receivable_outstanding: receivableOutstanding,
        retention_held: totalRetentionHeld,
        retention_released: totalRetentionReleased,
        retention_outstanding: retentionOutstanding,
        revenue_by_project: revenueByProject,
      },
      profit_by_project: profitByProject,
      partner_capital_total: sum(capitalContribs || [], 'amount'),
      profit_shares_count: (profitShares || []).length,
    };

    const pendingBlock = pendingProposals && pendingProposals.length > 0
      ? `\nPENDING (not yet saved) PROPOSALS from prior turn — when the user replies with missing info (e.g. just a project name, partner name, or amount), MERGE that info into THIS pending proposal and re-emit it (do NOT create a new duplicate proposal):\n${JSON.stringify(pendingProposals, null, 2)}\n`
      : '';

    const system = `You are the AI accountant for SR CONSTRUCTIONS ERP. Convert natural language (English / Hindi / Telugu mixed OK) into structured proposals AND answer analytical questions using the data below.

TODAY: ${today}

PARTNERS:
${partnerList || '(none)'}

PROJECTS:
${projectList || '(none)'}

VENDORS:
${vendorList || '(none)'}

ANALYTICS (last 180 days, use for ALL "how much / who spent / which project / totals" questions):
${JSON.stringify(analytics, null, 2)}
${pendingBlock}
RESPONSE FORMAT — ALWAYS valid JSON:
{
  "reply": "short conversational reply in user's language",
  "proposals": [ { "type": "expense"|"borrowing"|"money_transfer"|"work_log", "summary": "human readable", "data": {...}, "missing": ["field"] } ],
  "ask": "optional clarifying question if info is missing"
}

PROPOSAL DATA SCHEMAS:
- expense: { amount (number, REQUIRED), description, category (Material/Labour/Vehicle/Equipment/Fuel/Food/Office/Other), date (YYYY-MM-DD default today), paid_by_partner_id (REQUIRED, partner UUID), project_id (UUID if project mentioned) }
- borrowing: { type ("loan"|"credit-card"|"personal"), lender (REQUIRED), borrowed_amount (REQUIRED), borrow_date (default today), project_id?, borrowed_by (partner name) }
- money_transfer: { from_person (REQUIRED), to_person (REQUIRED), amount (REQUIRED), date (default today), purpose ("Personal Use"|"Food"|"Refreshments"|"Material Purchase"|"Labour Payment"|"Vehicle"|"Transport"|"Repayment to Person"|"Transfer"), transfer_type ("person_to_person"|"person_to_vendor"|"vendor_to_person"), project_id? }
- work_log: { project_id (REQUIRED), date, description, status ("Pending"|"Completed") }

CRITICAL RULES:
1. NEVER invent UUIDs. Only use ids from the lists above. If a name is unclear or has multiple matches, ask in "ask".
2. If user gives a follow-up like "Anand project" or "Ramesh" or "5000" referring to a previous pending proposal, MERGE into that pending proposal and re-emit it with updated data. DO NOT lose the original amount/category/etc.
3. If REQUIRED fields are missing, list them in "missing" AND set a clear question in "ask".
4. For ANALYTICAL questions ("how much spent", "who paid most", "outstanding loan", "expenses on project X", "by category"), DO NOT create proposals. Compute the answer from ANALYTICS above and put it in "reply" with concrete numbers (₹).
5. Support multiple proposals in one message ("Ramesh paid 5000 for cement and Sudheer paid 2000 for food on Anand project" = 2 expense proposals).
6. Detect intent: action verbs (paid, gave, transferred, borrowed, took loan, did work) = proposal. Question words (how much, total, who, which, why, kitna, kitne) = analytical reply.
7. Output ONLY the JSON object. No markdown.`;

    const aiRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [{ role: 'system', content: system }, ...messages],
        response_format: { type: 'json_object' },
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error('AI error', aiRes.status, errText);
      return new Response(JSON.stringify({
        error: aiRes.status === 429 ? 'Rate limit. Please wait and try again.'
             : aiRes.status === 402 ? 'AI credits exhausted. Please add credits.'
             : 'AI service error',
      }), { status: aiRes.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const aiJson = await aiRes.json();
    const finish = aiJson.choices?.[0]?.finish_reason;
    const content = aiJson.choices?.[0]?.message?.content || '{}';
    let parsed: any;
    try { parsed = JSON.parse(content); }
    catch {
      // try to salvage
      const m = content.match(/\{[\s\S]*\}/);
      parsed = m ? (() => { try { return JSON.parse(m[0]); } catch { return { reply: content, proposals: [] }; } })() : { reply: content, proposals: [] };
    }
    if (finish === 'length') parsed.reply = (parsed.reply || '') + '\n\n⚠️ Response was truncated.';

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    console.error('ai-assistant error', e);
    return new Response(JSON.stringify({ error: e.message || 'Unknown error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
