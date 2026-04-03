export type BillCollectionStatus = "Pending" | "Payment Pending" | "Received";

export function normalizeSelectValue(value?: string | null) {
  return !value || value === "none" ? null : value;
}

export function calculateCashInHand({
  netBorrowed,
  clientPayments = 0,
  retentionReleased = 0,
  expenses = 0,
  rentals = 0,
  contractPayments = 0,
  repayments = 0,
}: {
  netBorrowed: number;
  clientPayments?: number;
  retentionReleased?: number;
  expenses?: number;
  rentals?: number;
  contractPayments?: number;
  repayments?: number;
}) {
  return netBorrowed + clientPayments + retentionReleased - expenses - rentals - contractPayments - repayments;
}

export function getBillPaymentKey(billNumber?: string | null, projectId?: string | null) {
  return `${projectId || "general"}::${billNumber || ""}`;
}

export function getBillCollectionStatus(
  billStatus: string | null | undefined,
  payments: Array<{ status?: string | null }>
): BillCollectionStatus {
  if (payments.some((payment) => payment.status === "Received")) return "Received";
  if (payments.some((payment) => payment.status === "Pending")) return "Payment Pending";
  if (billStatus === "Received") return "Received";
  if (billStatus === "Paid" || billStatus === "Payment Pending") return "Payment Pending";
  return "Pending";
}

export function isBorrowingChargeDebitAccount(account?: string | null) {
  return ["Processing Charge Expense", "Bank Charges Expense", "Penalty Expense"].includes(account || "");
}