// AI Assistant: turns natural language into structured proposals for the app to confirm.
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

    const { messages } = await req.json();
    if (!Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: 'messages required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Load reference data so AI can resolve names -> IDs and answer questions
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const [{ data: partners }, { data: projects }, { data: vendors }] = await Promise.all([
      admin.from('partners').select('id, name'),
      admin.from('projects').select('id, name, status'),
      admin.from('vendors').select('id, name'),
    ]);

    // Recent totals for Q&A context (last 90 days)
    const since = new Date(Date.now() - 90 * 86400000).toISOString().split('T')[0];
    const [{ data: recentExpenses }, { data: recentBorrowings }, { data: recentTransfers }] = await Promise.all([
      admin.from('expenses').select('amount, date, category, description, paid_by_partner_id, project_id').gte('date', since),
      admin.from('borrowings').select('borrowed_amount, lender, type, borrow_date, project_id').gte('borrow_date', since),
      admin.from('money_transfers').select('amount, from_person, to_person, date, purpose').gte('date', since),
    ]);

    const today = new Date().toISOString().split('T')[0];
    const partnerList = (partners || []).map(p => `- ${p.name} (id:${p.id})`).join('\n');
    const projectList = (projects || []).map(p => `- ${p.name} [${p.status}] (id:${p.id})`).join('\n');
    const vendorList = (vendors || []).map(v => `- ${v.name} (id:${v.id})`).join('\n');

    const system = `You are the AI assistant for SR CONSTRUCTIONS ERP. You help the user record expenses, borrowings, money transfers, and work logs by extracting structured data from natural language (English or Hindi). You also answer questions about money already recorded.

TODAY: ${today}

PARTNERS (use exact id):
${partnerList || '(none)'}

PROJECTS (use exact id):
${projectList || '(none)'}

VENDORS (use exact id):
${vendorList || '(none)'}

RECENT DATA (last 90 days):
- Expenses: ${(recentExpenses || []).length} records, total ₹${(recentExpenses || []).reduce((s: number, e: any) => s + Number(e.amount || 0), 0)}
- Borrowings: ${(recentBorrowings || []).length} records, total ₹${(recentBorrowings || []).reduce((s: number, b: any) => s + Number(b.borrowed_amount || 0), 0)}
- Transfers: ${(recentTransfers || []).length} records

RECENT EXPENSES DETAIL:
${JSON.stringify(recentExpenses?.slice(0, 50) || [])}

RULES:
1. ALWAYS respond ONLY in valid JSON matching this schema:
{
  "reply": "short conversational reply in user's language",
  "proposals": [ { "type": "expense"|"borrowing"|"money_transfer"|"work_log", "summary": "human readable summary", "data": {...}, "missing": ["field1"] } ],
  "ask": "optional clarifying question if info is missing"
}
2. For EXPENSE proposals data fields: { amount (number, required), description (string), category (Material/Labour/Vehicle/Equipment/Fuel/Food/Office/Other), date (YYYY-MM-DD, default today), paid_by_partner_id (REQUIRED - resolve from partner name), project_id (resolve from project name if mentioned) }
3. For BORROWING data: { type ("loan"|"credit-card"|"personal"), lender, borrowed_amount, borrow_date, project_id?, borrowed_by (partner name) }
4. For MONEY_TRANSFER data: { from_person (partner name), to_person (partner or vendor name), amount, date, purpose (Personal Use/Food/Refreshments/Material Purchase/Labour Payment/Vehicle/Transport/Repayment to Person/Transfer), project_id? }
5. For WORK_LOG data: { project_id (REQUIRED), date, description, status ("Pending"|"Completed") }
6. If user says "Ramesh paid 5000 for cement" → expense proposal with paid_by_partner_id=Ramesh's id. If project not mentioned, set "missing":["project_id"] and ask which project in "ask".
7. If user asks a question (no action), put answer in "reply" and leave proposals empty.
8. NEVER invent partner/project ids — only use ids listed above. If name doesn't match, ask user to clarify.
9. Support multiple proposals if user lists multiple expenses in one message.
10. Output ONLY the JSON object. No markdown, no code fences.`;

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
    const content = aiJson.choices?.[0]?.message?.content || '{}';
    let parsed: any;
    try { parsed = JSON.parse(content); }
    catch { parsed = { reply: content, proposals: [] }; }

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
