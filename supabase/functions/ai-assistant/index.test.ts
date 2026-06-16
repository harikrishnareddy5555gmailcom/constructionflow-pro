// End-to-end tests for the AI Assistant intent + slot-filling flow.
// Covers vendor_payment, client_bill, client_payment, retention_release.
//
// These hit the deployed edge function over HTTP and exercise the real
// Lovable AI Gateway pipeline (intent extraction, context injection from DB,
// slot-filling via pendingProposals, and analytics Q&A).
//
// Run via supabase--test_edge_functions.

import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL")!;
const PUBLISHABLE_KEY =
  Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY") ??
  Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
  Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const FN_URL = `${SUPABASE_URL}/functions/v1/ai-assistant`;
const admin = createClient(SUPABASE_URL, SERVICE_KEY);

type AIResp = {
  reply?: string;
  ask?: string;
  proposals?: Array<{ type: string; summary: string; data: any; missing?: string[] }>;
  error?: string;
};

async function callAI(
  userText: string,
  history: Array<{ role: string; content: string }> = [],
  pendingProposals: any[] = [],
): Promise<AIResp> {
  const res = await fetch(FN_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${PUBLISHABLE_KEY}`,
      apikey: PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messages: [...history, { role: "user", content: userText }],
      pendingProposals,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`ai-assistant ${res.status}: ${text}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response: ${text.slice(0, 200)}`);
  }
}

function findProposal(resp: AIResp, type: string) {
  return resp.proposals?.find((p) => p.type === type);
}

// Seed lightweight context the AI needs. Idempotent — reuses existing rows.
async function ensureSeedContext() {
  const { data: partners } = await admin.from("partners").select("id, name").limit(1);
  let partner = partners?.[0];
  if (!partner) {
    const { data, error } = await admin
      .from("partners")
      .insert({ name: "TestPartnerAI", share_percent: 100 })
      .select()
      .single();
    if (error) throw error;
    partner = data;
  }

  const { data: projects } = await admin.from("projects").select("id, name").limit(1);
  let project = projects?.[0];
  if (!project) {
    const { data, error } = await admin
      .from("projects")
      .insert({ name: "TestProjectAI", status: "Active" })
      .select()
      .single();
    if (error) throw error;
    project = data;
  }

  const { data: vendors } = await admin.from("vendors").select("id, name").limit(1);
  let vendor = vendors?.[0];
  if (!vendor) {
    const { data, error } = await admin
      .from("vendors")
      .insert({ name: "Sundaram Steel Test" })
      .select()
      .single();
    if (error) throw error;
    vendor = data;
  }

  // Ensure at least one bill with retention so retention_release has a target.
  const { data: bills } = await admin
    .from("bills")
    .select("id, bill_number, project_id, retention_amount")
    .gt("retention_amount", 0)
    .limit(1);
  let bill = bills?.[0];
  if (!bill) {
    const billNumber = `TEST-BILL-${Date.now().toString().slice(-6)}`;
    const amount = 100000;
    const retention_amount = 10000;
    const { data, error } = await admin
      .from("bills")
      .insert({
        project_id: project!.id,
        bill_number: billNumber,
        date: new Date().toISOString().split("T")[0],
        amount,
        retention_percent: 10,
        retention_amount,
        payable_amount: amount - retention_amount,
        status: "Pending",
      })
      .select()
      .single();
    if (error) throw error;
    bill = data;
  }

  if (!partner || !project || !vendor || !bill) {
    throw new Error("Seed context missing required rows");
  }
  return { partner: partner!, project: project!, vendor: vendor!, bill: bill! };
}

Deno.test("AI flow: vendor_payment intent generates correct proposal", async () => {
  const { partner, project, vendor } = await ensureSeedContext();

  const resp = await callAI(
    `${partner.name} paid 50000 to ${vendor.name} for steel rods on project ${project.name}`,
  );

  const prop = findProposal(resp, "vendor_payment");
  assert(prop, `Expected vendor_payment proposal. Got: ${JSON.stringify(resp)}`);
  assertEquals(Number(prop!.data.amount), 50000);
  assertEquals(prop!.data.vendor_name, vendor.name);
  // Partner should resolve to UUID
  assertEquals(prop!.data.from_partner_id, partner.id);
  // Project should resolve to UUID
  assertEquals(prop!.data.project_id, project.id);
});

Deno.test("AI flow: vendor_payment slot-filling merges follow-up partner", async () => {
  const { partner, vendor } = await ensureSeedContext();

  // First turn: omit who paid
  const first = await callAI(`Paid 25000 to ${vendor.name} for cement`);
  const firstProp = findProposal(first, "vendor_payment");
  assert(firstProp, `Expected vendor_payment proposal. Got: ${JSON.stringify(first)}`);

  // Follow-up turn: supply the partner; pendingProposals carries prior context.
  const history = [
    { role: "user", content: `Paid 25000 to ${vendor.name} for cement` },
    {
      role: "assistant",
      content:
        (first.reply ?? "") + (first.ask ? "\n" + first.ask : "") +
        `\n[proposals: ${JSON.stringify(first.proposals)}]`,
    },
  ];
  const second = await callAI(
    `${partner.name} paid it`,
    history,
    first.proposals ?? [],
  );

  const merged = findProposal(second, "vendor_payment");
  assert(merged, `Expected merged vendor_payment. Got: ${JSON.stringify(second)}`);
  assertEquals(Number(merged!.data.amount), 25000);
  assertEquals(merged!.data.vendor_name, vendor.name);
  assertEquals(merged!.data.from_partner_id, partner.id);
});

Deno.test("AI flow: client_bill intent computes retention defaults", async () => {
  const { project } = await ensureSeedContext();

  const resp = await callAI(`Raise a bill of 2 lakh for project ${project.name}`);
  const prop = findProposal(resp, "client_bill");
  assert(prop, `Expected client_bill proposal. Got: ${JSON.stringify(resp)}`);
  assertEquals(prop!.data.project_id, project.id);
  assertEquals(Number(prop!.data.amount), 200000);
  // bill_number should be auto-generated when not provided
  assert(
    typeof prop!.data.bill_number === "string" && prop!.data.bill_number.length > 0,
    "bill_number should be auto-generated",
  );
});

Deno.test("AI flow: client_payment intent links to existing bill", async () => {
  const { project, bill } = await ensureSeedContext();

  const resp = await callAI(
    `Client paid 50000 for bill ${bill.bill_number} on project ${project.name}`,
  );
  const prop = findProposal(resp, "client_payment");
  assert(prop, `Expected client_payment proposal. Got: ${JSON.stringify(resp)}`);
  assertEquals(Number(prop!.data.amount), 50000);
  assertEquals(prop!.data.project_id, project.id);
  // Either bill_number or bill_id should be present.
  assert(
    prop!.data.bill_number === bill.bill_number || prop!.data.bill_id === bill.id,
    `Expected bill linkage. Got: ${JSON.stringify(prop!.data)}`,
  );
});

Deno.test("AI flow: retention_release intent resolves bill_id from list", async () => {
  const { bill } = await ensureSeedContext();

  const resp = await callAI(
    `Release ${bill.retention_amount} retention on bill ${bill.bill_number}`,
  );
  const prop = findProposal(resp, "retention_release");
  assert(prop, `Expected retention_release proposal. Got: ${JSON.stringify(resp)}`);
  assertEquals(prop!.data.bill_id, bill.id);
  assertEquals(prop!.data.project_id, bill.project_id);
  assertEquals(Number(prop!.data.amount), Number(bill.retention_amount));
});

Deno.test("AI flow: analytical question returns reply, no proposals", async () => {
  await ensureSeedContext();
  const resp = await callAI(`How much receivable is pending?`);
  assert(resp.reply && resp.reply.length > 0, "Expected an analytical reply");
  // Analytical questions should NOT create proposals.
  assert(
    !resp.proposals || resp.proposals.length === 0,
    `Analytical Q should not create proposals. Got: ${JSON.stringify(resp.proposals)}`,
  );
});
