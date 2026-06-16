// End-to-end role-permission tests for the AI Assistant flow.
//
// For each role (admin / manager / supervisor) we:
//   1. Sign in with email + password.
//   2. Ask the AI to draft a proposal (vendor_payment, client_bill,
//      client_payment, retention_release).
//   3. Execute the same insert the client's `confirmProposal` runs.
//   4. Assert RLS allows admin + manager and BLOCKS supervisor.
//
// Test accounts (seeded with password "TestPass123!"):
//   admin@test.com / manager@test.com / supervisor@test.com

import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL")!;
const PUBLISHABLE_KEY =
  Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY") ??
  Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
  Deno.env.get("SUPABASE_ANON_KEY")!;
const FN_URL = `${SUPABASE_URL}/functions/v1/ai-assistant`;
const PASSWORD = "TestPass123!";

type Role = "admin" | "manager" | "supervisor";
const ACCOUNTS: Record<Role, string> = {
  admin: "admin@test.com",
  manager: "manager@test.com",
  supervisor: "supervisor@test.com",
};

async function signIn(role: Role): Promise<SupabaseClient> {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({
    email: ACCOUNTS[role],
    password: PASSWORD,
  });
  if (error) throw new Error(`Sign-in failed for ${role}: ${error.message}`);
  return client;
}

async function getToken(client: SupabaseClient): Promise<string> {
  const { data } = await client.auth.getSession();
  if (!data.session) throw new Error("No session after sign-in");
  return data.session.access_token;
}

async function callAI(token: string, userText: string) {
  const res = await fetch(FN_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messages: [{ role: "user", content: userText }] }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`ai-assistant ${res.status}: ${text}`);
  return JSON.parse(text) as {
    proposals?: Array<{ type: string; data: any }>;
  };
}

function findProposal(resp: { proposals?: Array<{ type: string; data: any }> }, type: string) {
  return resp.proposals?.find((p) => p.type === type);
}

// Treat permission-style errors uniformly.
function isPermissionError(err: { message?: string; code?: string } | null) {
  if (!err) return false;
  const m = (err.message || "").toLowerCase();
  return (
    err.code === "42501" ||
    m.includes("row-level security") ||
    m.includes("violates row-level") ||
    m.includes("permission denied")
  );
}

async function seedContext() {
  const admin = await signIn("admin");
  const [{ data: partners }, { data: projects }, { data: vendors }, { data: bills }] =
    await Promise.all([
      admin.from("partners").select("id, name").limit(1),
      admin.from("projects").select("id, name").limit(1),
      admin.from("vendors").select("id, name").limit(1),
      admin
        .from("bills")
        .select("id, bill_number, project_id, retention_amount")
        .gt("retention_amount", 0)
        .limit(1),
    ]);
  const partner = partners?.[0];
  const project = projects?.[0];
  const vendor = vendors?.[0];
  const bill = bills?.[0];
  if (!partner || !project || !vendor || !bill) {
    throw new Error("Seed context missing — need at least 1 partner, project, vendor, and bill with retention");
  }
  return { partner, project, vendor, bill };
}

// ---------- Per-flow insert helpers ----------
// These mirror src/components/AIAssistant.tsx confirmProposal logic.

async function tryVendorPayment(client: SupabaseClient, data: any) {
  return client.from("money_transfers").insert({
    from_person: data.from_person ?? "TestPartner",
    to_person: data.vendor_name,
    amount: Number(data.amount),
    date: data.date ?? new Date().toISOString().split("T")[0],
    purpose: data.purpose ?? "Material Purchase",
    transfer_type: "person_to_vendor",
    project_id: data.project_id ?? null,
    added_by: "role-test",
  }).select().single();
}

async function tryClientBill(client: SupabaseClient, data: any) {
  const amount = Number(data.amount);
  const retPct = Number(data.retention_percent ?? 10);
  const retention_amount = Math.round((amount * retPct) / 100);
  return client.from("bills").insert({
    project_id: data.project_id,
    bill_number: data.bill_number || `ROLETEST-${Date.now().toString().slice(-8)}`,
    date: data.date ?? new Date().toISOString().split("T")[0],
    amount,
    retention_percent: retPct,
    retention_amount,
    payable_amount: amount - retention_amount,
    status: "Pending",
  }).select().single();
}

async function tryClientPayment(client: SupabaseClient, data: any) {
  return client.from("payments").insert({
    project_id: data.project_id,
    bill_number: data.bill_number ?? null,
    amount: Number(data.amount),
    date: data.date ?? new Date().toISOString().split("T")[0],
    status: data.status ?? "Received",
    added_by: "role-test",
  }).select().single();
}

async function tryRetentionRelease(client: SupabaseClient, data: any) {
  // Confirmed retention_release writes a ledger_entries row (see confirmProposal).
  return client.from("ledger_entries").insert({
    date: data.date ?? new Date().toISOString().split("T")[0],
    project_id: data.project_id ?? null,
    transaction_type: "Retention Release",
    reference_module: "bills",
    reference_id: data.bill_id,
    debit_account: "Cash – Client",
    credit_account: "Retention Held",
    amount: Number(data.amount),
    description: `Retention release for bill ${data.bill_id}`,
  }).select().single();
}

// ---------- Tests ----------

async function runFlow(role: Role, opts: {
  prompt: string;
  proposalType: string;
  fallback: any;
  doInsert: (client: SupabaseClient, data: any) => Promise<{ error: any }>;
  expectAllowed: boolean;
}) {
  const client = await signIn(role);
  const token = await getToken(client);
  const ai = await callAI(token, opts.prompt);
  const prop = findProposal(ai, opts.proposalType);
  // AI may decline for supervisor or omit fields; fall back to deterministic payload.
  const data = prop?.data ?? opts.fallback;
  const { error } = await opts.doInsert(client, data);
  if (opts.expectAllowed) {
    assertEquals(error, null, `[${role}] expected insert to succeed, got: ${JSON.stringify(error)}`);
  } else {
    assert(isPermissionError(error), `[${role}] expected RLS block, got: ${JSON.stringify(error)}`);
  }
}

Deno.test("AI role perms: vendor_payment — admin allowed, manager allowed, supervisor blocked", async () => {
  const { partner, project, vendor } = await seedContext();
  const prompt = `${partner.name} paid 1000 to ${vendor.name} for steel on project ${project.name}`;
  const fallback = {
    from_person: partner.name,
    vendor_name: vendor.name,
    amount: 1000,
    project_id: project.id,
    purpose: "Material Purchase",
  };
  for (const [role, allowed] of [["admin", true], ["manager", true], ["supervisor", false]] as const) {
    await runFlow(role, { prompt, proposalType: "vendor_payment", fallback, doInsert: tryVendorPayment, expectAllowed: allowed });
  }
});

Deno.test("AI role perms: client_bill — admin allowed, manager allowed, supervisor blocked", async () => {
  const { project } = await seedContext();
  const prompt = `Raise a bill of 1000 for project ${project.name}`;
  const fallback = { project_id: project.id, amount: 1000, retention_percent: 10 };
  for (const [role, allowed] of [["admin", true], ["manager", true], ["supervisor", false]] as const) {
    await runFlow(role, { prompt, proposalType: "client_bill", fallback, doInsert: tryClientBill, expectAllowed: allowed });
  }
});

Deno.test("AI role perms: client_payment — admin allowed, manager allowed, supervisor blocked", async () => {
  const { project, bill } = await seedContext();
  const prompt = `Client paid 500 for bill ${bill.bill_number} on project ${project.name}`;
  const fallback = { project_id: project.id, bill_number: bill.bill_number, amount: 500, status: "Received" };
  for (const [role, allowed] of [["admin", true], ["manager", true], ["supervisor", false]] as const) {
    await runFlow(role, { prompt, proposalType: "client_payment", fallback, doInsert: tryClientPayment, expectAllowed: allowed });
  }
});

Deno.test("AI role perms: retention_release — admin allowed, manager allowed, supervisor blocked", async () => {
  const { bill } = await seedContext();
  const prompt = `Release 100 retention on bill ${bill.bill_number}`;
  const fallback = { bill_id: bill.id, project_id: bill.project_id, amount: 100 };
  for (const [role, allowed] of [["admin", true], ["manager", true], ["supervisor", false]] as const) {
    await runFlow(role, { prompt, proposalType: "retention_release", fallback, doInsert: tryRetentionRelease, expectAllowed: allowed });
  }
});

Deno.test("AI role perms: supervisor CAN insert work_log (allowed exception)", async () => {
  const { project } = await seedContext();
  const client = await signIn("supervisor");
  const { error } = await client.from("work_logs").insert({
    project_id: project.id,
    date: new Date().toISOString().split("T")[0],
    description: "Role test — supervisor work log",
    status: "Pending",
  });
  assertEquals(error, null, `Supervisor should be allowed to add work_logs, got: ${JSON.stringify(error)}`);
});
