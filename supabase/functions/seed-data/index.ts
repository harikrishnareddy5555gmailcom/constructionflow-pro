import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const results: string[] = [];

  // 1. Create dummy users
  const dummyUsers = [
    { email: "admin@srconstructions.app", password: "Admin@123", full_name: "Rajesh Kumar", role: "admin" },
    { email: "manager@srconstructions.app", password: "Manager@123", full_name: "Priya Sharma", role: "manager" },
    { email: "supervisor@srconstructions.app", password: "Supervisor@123", full_name: "Amit Patel", role: "supervisor" },
  ];

  const createdUserIds: Record<string, string> = {};

  for (const u of dummyUsers) {
    // Check if user already exists
    const { data: existingUsers } = await admin.auth.admin.listUsers();
    const existing = existingUsers?.users?.find((eu: any) => eu.email === u.email);
    
    if (existing) {
      createdUserIds[u.role] = existing.id;
      results.push(`User ${u.email} already exists`);
      // Ensure role is set
      const { data: roleCheck } = await admin.from("user_roles").select("id").eq("user_id", existing.id).single();
      if (!roleCheck) {
        await admin.from("user_roles").insert({ user_id: existing.id, role: u.role });
      } else {
        await admin.from("user_roles").update({ role: u.role }).eq("user_id", existing.id);
      }
      continue;
    }

    const { data, error } = await admin.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: { full_name: u.full_name },
    });

    if (error) {
      results.push(`Failed to create ${u.email}: ${error.message}`);
      continue;
    }

    createdUserIds[u.role] = data.user.id;
    results.push(`Created ${u.email} (${u.role})`);

    // The trigger should create profile and role, but update role if needed
    await new Promise((r) => setTimeout(r, 500)); // wait for trigger
    await admin.from("user_roles").update({ role: u.role }).eq("user_id", data.user.id);
  }

  // 2. Insert sample projects
  const projectsData = [
    { name: "NH-44 Highway Expansion", client: "NHAI", contract_value: 25000000, status: "In Progress", location: "Hyderabad", start_date: "2025-01-15", end_date: "2026-06-30" },
    { name: "Metro Station Phase 2", client: "DMRC", contract_value: 18000000, status: "In Progress", location: "Delhi", start_date: "2025-03-01", end_date: "2026-12-31" },
    { name: "Residential Complex Tower B", client: "Godrej Properties", contract_value: 12000000, status: "Not Started", location: "Mumbai", start_date: "2025-06-01", end_date: "2027-01-15" },
  ];

  const { data: projects } = await admin.from("projects").insert(projectsData).select();
  results.push(`Created ${projects?.length || 0} projects`);

  if (!projects || projects.length === 0) {
    return new Response(JSON.stringify({ results, error: "No projects created" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const p1 = projects[0].id;
  const p2 = projects[1].id;
  const p3 = projects[2].id;

  // 3. Insert vendors
  const vendorsData = [
    { name: "Sharma Steel Traders", phone: "+91 98765 43210", work_type: "Steel Supply", address: "Hyderabad", balance: 0 },
    { name: "RK Cement Works", phone: "+91 87654 32100", work_type: "Cement Supply", address: "Delhi", balance: 0 },
    { name: "Patel Electrical", phone: "+91 76543 21000", work_type: "Electrical", address: "Mumbai", balance: 0 },
  ];
  const { data: vendors } = await admin.from("vendors").insert(vendorsData).select();
  results.push(`Created ${vendors?.length || 0} vendors`);

  // 4. Insert expenses + ledger entries
  const expensesData = [
    { project_id: p1, category: "Material", description: "Steel TMT Bars 500kg", amount: 150000, date: "2025-02-01" },
    { project_id: p1, category: "Labour", description: "Foundation workers - Week 1", amount: 85000, date: "2025-02-05" },
    { project_id: p1, category: "Fuel", description: "Diesel for machinery", amount: 25000, date: "2025-02-10" },
    { project_id: p2, category: "Material", description: "Cement 200 bags", amount: 120000, date: "2025-03-15" },
    { project_id: p2, category: "Equipment", description: "Crane rental advance", amount: 50000, date: "2025-03-20" },
    { project_id: p2, category: "Labour", description: "Skilled masons - Month 1", amount: 200000, date: "2025-04-01" },
  ];
  const { data: expenses } = await admin.from("expenses").insert(expensesData).select();
  results.push(`Created ${expenses?.length || 0} expenses`);

  // Create ledger entries for expenses
  if (expenses) {
    const ledgerExpenses = expenses.map((e: any) => ({
      date: e.date,
      project_id: e.project_id,
      transaction_type: "Expense",
      reference_module: "expenses",
      reference_id: e.id,
      debit_account: "Expense",
      credit_account: "Cash",
      amount: e.amount,
      description: e.description,
    }));
    await admin.from("ledger_entries").insert(ledgerExpenses);
    results.push(`Created ${ledgerExpenses.length} expense ledger entries`);
  }

  // 5. Insert borrowings + ledger
  const borrowingsData = [
    { lender: "SBI Bank", type: "Bank Loan", borrowed_amount: 500000, borrow_date: "2025-01-20", monthly_rate: 1.2, processing_fee: 5000, status: "Active" },
    { lender: "HDFC Credit Card", type: "Credit Card", borrowed_amount: 200000, borrow_date: "2025-02-15", monthly_rate: 2.5, processing_fee: 4000, penalty_charges: 1000, status: "Active" },
  ];
  const { data: borrowings } = await admin.from("borrowings").insert(borrowingsData).select();
  results.push(`Created ${borrowings?.length || 0} borrowings`);

  if (borrowings) {
    const ledgerBorrowings = borrowings.map((b: any) => ({
      date: b.borrow_date,
      project_id: null,
      transaction_type: b.type === "Credit Card" ? "Credit Card Withdrawal" : "Borrowing",
      reference_module: "borrowings",
      reference_id: b.id,
      debit_account: "Cash",
      credit_account: b.type === "Credit Card" ? "Credit Card Liability" : "Borrowing Liability",
      amount: b.borrowed_amount,
      description: `${b.type} from ${b.lender}`,
    }));
    await admin.from("ledger_entries").insert(ledgerBorrowings);

    // Add processing fee ledger entries
    for (const b of borrowings) {
      if (b.processing_fee > 0) {
        await admin.from("ledger_entries").insert({
          date: b.borrow_date,
          transaction_type: "Expense",
          reference_module: "borrowings",
          reference_id: b.id,
          debit_account: "Processing Fee Expense",
          credit_account: b.type === "Credit Card" ? "Credit Card Liability" : "Borrowing Liability",
          amount: b.processing_fee,
          description: `Processing fee for ${b.lender}`,
        });
      }
    }
    results.push(`Created borrowing ledger entries`);
  }

  // 6. Insert repayments
  if (borrowings && borrowings[0]) {
    const repaymentData = { borrowing_id: borrowings[0].id, amount: 100000, date: "2025-03-01", note: "EMI Payment March" };
    const { data: repayment } = await admin.from("repayments").insert(repaymentData).select().single();
    if (repayment) {
      await admin.from("ledger_entries").insert({
        date: repayment.date,
        transaction_type: "Borrowing Repayment",
        reference_module: "repayments",
        reference_id: repayment.id,
        debit_account: "Borrowing Liability",
        credit_account: "Cash",
        amount: repayment.amount,
        description: repayment.note,
      });
      results.push(`Created 1 repayment + ledger`);
    }
  }

  // 7. Insert bills + ledger
  const billsData = [
    { bill_number: "BILL-001", project_id: p1, amount: 500000, retention_percent: 10, retention_amount: 50000, payable_amount: 450000, date: "2025-03-01", status: "Approved" },
    { bill_number: "BILL-002", project_id: p2, amount: 300000, retention_percent: 10, retention_amount: 30000, payable_amount: 270000, date: "2025-04-15", status: "Pending" },
  ];
  const { data: bills } = await admin.from("bills").insert(billsData).select();
  results.push(`Created ${bills?.length || 0} bills`);

  if (bills) {
    const ledgerBills = bills.map((b: any) => ({
      date: b.date,
      project_id: b.project_id,
      transaction_type: "Client Bill",
      reference_module: "bills",
      reference_id: b.id,
      debit_account: "Accounts Receivable",
      credit_account: "Project Revenue",
      amount: b.payable_amount,
      description: `Bill ${b.bill_number} payable amount`,
    }));
    // Also add retention entries
    const ledgerRetention = bills.map((b: any) => ({
      date: b.date,
      project_id: b.project_id,
      transaction_type: "Retention Deduction",
      reference_module: "bills",
      reference_id: b.id,
      debit_account: "Retention Receivable",
      credit_account: "Project Revenue",
      amount: b.retention_amount,
      description: `Retention on Bill ${b.bill_number}`,
    }));
    await admin.from("ledger_entries").insert([...ledgerBills, ...ledgerRetention]);
    results.push(`Created bill ledger entries`);
  }

  // 8. Insert payments + ledger
  const paymentsData = [
    { project_id: p1, bill_number: "BILL-001", amount: 200000, date: "2025-03-15", status: "Received" },
  ];
  const { data: payments } = await admin.from("payments").insert(paymentsData).select();
  results.push(`Created ${payments?.length || 0} payments`);

  if (payments) {
    const ledgerPayments = payments.map((p: any) => ({
      date: p.date,
      project_id: p.project_id,
      transaction_type: "Client Payment",
      reference_module: "payments",
      reference_id: p.id,
      debit_account: "Cash",
      credit_account: "Accounts Receivable",
      amount: p.amount,
      description: `Payment received for ${p.bill_number}`,
    }));
    await admin.from("ledger_entries").insert(ledgerPayments);
    results.push(`Created payment ledger entries`);
  }

  // 9. Insert partners + profit shares
  const partnersData = [
    { name: "Rajesh Kumar", phone: "+91 98765 11111", email: "rajesh@example.com" },
    { name: "Sunil Verma", phone: "+91 98765 22222", email: "sunil@example.com" },
  ];
  const { data: partners } = await admin.from("partners").insert(partnersData).select();
  results.push(`Created ${partners?.length || 0} partners`);

  if (partners && partners.length >= 2) {
    await admin.from("profit_shares").insert([
      { project_id: p1, partner_id: partners[0].id, share_percent: 60 },
      { project_id: p1, partner_id: partners[1].id, share_percent: 40 },
    ]);
    results.push(`Created profit shares`);
  }

  // 10. Insert work logs
  await admin.from("work_logs").insert([
    { project_id: p1, date: "2025-02-01", description: "Foundation excavation completed for Block A", status: "Completed" },
    { project_id: p1, date: "2025-02-05", description: "Steel reinforcement started", status: "In Progress" },
    { project_id: p2, date: "2025-03-20", description: "Site survey and marking done", status: "Completed" },
  ]);
  results.push(`Created work logs`);

  // 11. Activity logs
  await admin.from("activity_logs").insert([
    { action: "Project Created", entity_type: "project", entity_id: p1, detail: "NH-44 Highway Expansion created" },
    { action: "Expense Added", entity_type: "expense", detail: "Steel TMT Bars ₹1,50,000" },
    { action: "Bill Created", entity_type: "bill", detail: "BILL-001 for ₹5,00,000" },
    { action: "Payment Received", entity_type: "payment", detail: "₹2,00,000 for BILL-001" },
  ]);
  results.push(`Created activity logs`);

  const credentials = dummyUsers.map((u) => ({
    email: u.email,
    password: u.password,
    role: u.role,
    name: u.full_name,
  }));

  return new Response(JSON.stringify({ success: true, results, credentials }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
