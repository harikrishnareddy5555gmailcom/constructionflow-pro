import { supabase } from "@/integrations/supabase/client";

export type TransactionType =
  | "Expense"
  | "Borrowing"
  | "Borrowing Interest"
  | "Borrowing Repayment"
  | "Credit Card Withdrawal"
  | "Vendor Payment"
  | "Client Bill"
  | "Client Payment"
  | "Retention Deduction"
  | "Retention Release"
  | "Profit Distribution"
  | "Fund Allocation"
  | "Capital Contribution"
  | "Capital Withdrawal"
  | "Capital Return"
  | "Equipment Rental";

export interface LedgerEntry {
  date: string;
  project_id?: string | null;
  transaction_type: TransactionType;
  reference_module: string;
  reference_id?: string;
  debit_account: string;
  credit_account: string;
  amount: number;
  description?: string;
}

/** Insert one or more ledger entries atomically */
export async function postLedger(entries: LedgerEntry[]) {
  if (entries.length === 0) return;
  const { error } = await supabase.from("ledger_entries").insert(entries);
  if (error) console.error("Ledger post failed:", error);
  return error;
}

/** Delete all ledger entries for a given reference */
export async function deleteLedgerByRef(module: string, refId: string) {
  const { error } = await supabase
    .from("ledger_entries")
    .delete()
    .eq("reference_module", module)
    .eq("reference_id", refId);
  if (error) console.error("Ledger delete failed:", error);
}

// ─── Module-specific ledger helpers ──────────────────────────────

export function expenseLedger(expense: { id: string; date: string; project_id?: string | null; amount: number; description?: string | null }): LedgerEntry[] {
  return [{
    date: expense.date,
    project_id: expense.project_id,
    transaction_type: "Expense",
    reference_module: "expenses",
    reference_id: expense.id,
    debit_account: "Expense Account",
    credit_account: "Cash Account",
    amount: expense.amount,
    description: expense.description || "Expense",
  }];
}

export function borrowingLedger(b: { id: string; borrow_date: string; borrowed_amount: number; processing_fee?: number | null; bank_charges?: number | null; penalty_charges?: number | null; type: string; lender: string; project_id?: string | null }): LedgerEntry[] {
  const entries: LedgerEntry[] = [];
  const isCreditCard = b.type === "credit-card";
  const isPersonal = b.type === "personal";
  const liabilityAccount = isCreditCard ? "Credit Card Liability" : isPersonal ? "Personal Borrowing Liability" : "Borrowing Liability";

  // Only record the cash inflow at borrowing level (no project — charges distributed via allocations)
  entries.push({
    date: b.borrow_date,
    project_id: null,
    transaction_type: isCreditCard ? "Credit Card Withdrawal" : isPersonal ? "Borrowing" : "Borrowing",
    reference_module: "borrowings",
    reference_id: b.id,
    debit_account: "Cash Account",
    credit_account: liabilityAccount,
    amount: b.borrowed_amount,
    description: `${isCreditCard ? "Credit card" : isPersonal ? "Personal borrowing" : "Loan"} from ${b.lender}`,
  });

  // Charges are recorded at borrowing level (general) — they get proportionally attributed
  // to projects when funds are allocated via fundAllocationLedger
  if ((b.processing_fee || 0) > 0) {
    entries.push({
      date: b.borrow_date, project_id: null,
      transaction_type: isCreditCard ? "Credit Card Withdrawal" : "Borrowing",
      reference_module: "borrowings", reference_id: b.id,
      debit_account: "Processing Charge Expense", credit_account: liabilityAccount,
      amount: b.processing_fee!,
      description: `Processing fee – ${b.lender} (distributed on allocation)`,
    });
  }

  if ((b.bank_charges || 0) > 0) {
    entries.push({
      date: b.borrow_date, project_id: null,
      transaction_type: isCreditCard ? "Credit Card Withdrawal" : "Borrowing",
      reference_module: "borrowings", reference_id: b.id,
      debit_account: "Bank Charges Expense", credit_account: liabilityAccount,
      amount: b.bank_charges!,
      description: `Bank charges – ${b.lender} (distributed on allocation)`,
    });
  }

  if ((b.penalty_charges || 0) > 0) {
    entries.push({
      date: b.borrow_date, project_id: null,
      transaction_type: isCreditCard ? "Credit Card Withdrawal" : "Borrowing",
      reference_module: "borrowings", reference_id: b.id,
      debit_account: "Penalty Expense", credit_account: liabilityAccount,
      amount: b.penalty_charges!,
      description: `Penalty – ${b.lender} (distributed on allocation)`,
    });
  }

  return entries;
}

export function repaymentLedger(r: { id: string; date: string; amount: number; note?: string | null }, borrowingType: string): LedgerEntry[] {
  const liabilityAccount = borrowingType === "credit-card" ? "Credit Card Liability" : borrowingType === "personal" ? "Personal Borrowing Liability" : "Borrowing Liability";
  return [{
    date: r.date,
    transaction_type: "Borrowing Repayment",
    reference_module: "repayments",
    reference_id: r.id,
    debit_account: liabilityAccount,
    credit_account: "Cash Account",
    amount: r.amount,
    description: r.note || "Repayment",
  }];
}

export function fundAllocationLedger(a: {
  id: string; date: string; project_id: string; amount: number; lender: string;
  proportionalCharges?: { processingFee: number; bankCharges: number; penalty: number };
}): LedgerEntry[] {
  const entries: LedgerEntry[] = [{
    date: a.date,
    project_id: a.project_id,
    transaction_type: "Fund Allocation",
    reference_module: "fund_allocations",
    reference_id: a.id,
    debit_account: "Project Fund",
    credit_account: "Cash Account",
    amount: a.amount,
    description: `Fund allocated from ${a.lender}`,
  }];

  // Proportional charges borne by this project
  const ch = a.proportionalCharges;
  if (ch) {
    if (ch.processingFee > 0) {
      entries.push({
        date: a.date, project_id: a.project_id,
        transaction_type: "Expense", reference_module: "fund_allocations", reference_id: a.id,
        debit_account: "Processing Charge Expense", credit_account: "Borrowing Liability",
        amount: ch.processingFee,
        description: `Processing fee share – ${a.lender}`,
      });
    }
    if (ch.bankCharges > 0) {
      entries.push({
        date: a.date, project_id: a.project_id,
        transaction_type: "Expense", reference_module: "fund_allocations", reference_id: a.id,
        debit_account: "Bank Charges Expense", credit_account: "Borrowing Liability",
        amount: ch.bankCharges,
        description: `Bank charges share – ${a.lender}`,
      });
    }
    if (ch.penalty > 0) {
      entries.push({
        date: a.date, project_id: a.project_id,
        transaction_type: "Expense", reference_module: "fund_allocations", reference_id: a.id,
        debit_account: "Penalty Expense", credit_account: "Borrowing Liability",
        amount: ch.penalty,
        description: `Penalty share – ${a.lender}`,
      });
    }
  }

  return entries;
}

export function interestLedger(i: { id: string; period_end: string; project_id?: string | null; amount: number; lender: string }): LedgerEntry[] {
  return [{
    date: i.period_end,
    project_id: i.project_id,
    transaction_type: "Borrowing Interest",
    reference_module: "interest_entries",
    reference_id: i.id,
    debit_account: "Interest Expense",
    credit_account: "Interest Payable",
    amount: i.amount,
    description: `Interest charge – ${i.lender}`,
  }];
}

export function clientBillLedger(bill: { id: string; date: string; project_id?: string | null; amount: number; retention_amount: number; payable_amount: number; bill_number: string }): LedgerEntry[] {
  const entries: LedgerEntry[] = [];
  entries.push({
    date: bill.date,
    project_id: bill.project_id,
    transaction_type: "Client Bill",
    reference_module: "bills",
    reference_id: bill.id,
    debit_account: "Accounts Receivable",
    credit_account: "Project Revenue",
    amount: bill.payable_amount,
    description: `Bill ${bill.bill_number} – receivable`,
  });
  if (bill.retention_amount > 0) {
    entries.push({
      date: bill.date,
      project_id: bill.project_id,
      transaction_type: "Retention Deduction",
      reference_module: "bills",
      reference_id: bill.id,
      debit_account: "Retention Receivable",
      credit_account: "Project Revenue",
      amount: bill.retention_amount,
      description: `Bill ${bill.bill_number} – retention held`,
    });
  }
  return entries;
}

export function clientPaymentLedger(p: { id: string; date: string; project_id?: string | null; amount: number; bill_number?: string | null }): LedgerEntry[] {
  return [{
    date: p.date || new Date().toISOString().split("T")[0],
    project_id: p.project_id,
    transaction_type: "Client Payment",
    reference_module: "payments",
    reference_id: p.id,
    debit_account: "Cash Account",
    credit_account: "Accounts Receivable",
    amount: p.amount,
    description: `Payment received${p.bill_number ? ` for ${p.bill_number}` : ""}`,
  }];
}

export function vendorPaymentLedger(v: { id: string; date: string; project_id?: string | null; amount: number; vendor_name: string }): LedgerEntry[] {
  return [{
    date: v.date,
    project_id: v.project_id,
    transaction_type: "Vendor Payment",
    reference_module: "vendor_payments",
    reference_id: v.id,
    debit_account: "Vendor Payable",
    credit_account: "Cash Account",
    amount: v.amount,
    description: `Payment to ${v.vendor_name}`,
  }];
}

export function retentionReleaseLedger(r: { id: string; date: string; project_id?: string | null; amount: number }): LedgerEntry[] {
  return [{
    date: r.date,
    project_id: r.project_id,
    transaction_type: "Retention Release",
    reference_module: "retention_release",
    reference_id: r.id,
    debit_account: "Cash Account",
    credit_account: "Retention Receivable",
    amount: r.amount,
    description: "Retention released",
  }];
}

export function rentalPaymentLedger(r: { id: string; date: string; project_id?: string | null; amount: number; equipment_name: string; note?: string | null }): LedgerEntry[] {
  return [{
    date: r.date,
    project_id: r.project_id,
    transaction_type: "Equipment Rental",
    reference_module: "rental_payments",
    reference_id: r.id,
    debit_account: "Equipment Rental Expense",
    credit_account: "Cash Account",
    amount: r.amount,
    description: r.note || `Rental payment – ${r.equipment_name}`,
  }];
}

export function rentalAdvanceLedger(r: { id: string; date: string; project_id?: string | null; amount: number; equipment_name: string }): LedgerEntry[] {
  if (r.amount <= 0) return [];
  return [{
    date: r.date,
    project_id: r.project_id,
    transaction_type: "Equipment Rental",
    reference_module: "equipment_rentals",
    reference_id: r.id,
    debit_account: "Equipment Rental Expense",
    credit_account: "Cash Account",
    amount: r.amount,
    description: `Advance payment – ${r.equipment_name}`,
  }];
}

/** Convenience: insert a single ledger entry directly */
export async function createLedgerEntry(entry: LedgerEntry) {
  return postLedger([entry]);
}
