import { describe, expect, it } from "vitest";
import { calculateCashInHand, getBillCollectionStatus, normalizeSelectValue } from "@/lib/finance";

describe("finance helpers", () => {
  it("calculates cash in hand after spend and repayment", () => {
    expect(
      calculateCashInHand({
        netBorrowed: 392000,
        clientPayments: 0,
        expenses: 200000,
        rentals: 25000,
        contractPayments: 30000,
        repayments: 20000,
      })
    ).toBe(117000);
  });

  it("derives bill collection status from payments first", () => {
    expect(getBillCollectionStatus("Pending", [{ status: "Pending" }])).toBe("Payment Pending");
    expect(getBillCollectionStatus("Pending", [{ status: "Received" }])).toBe("Received");
    expect(getBillCollectionStatus("Paid", [])).toBe("Payment Pending");
  });

  it("normalizes optional select values", () => {
    expect(normalizeSelectValue("none")).toBeNull();
    expect(normalizeSelectValue("")).toBeNull();
    expect(normalizeSelectValue("abc")).toBe("abc");
  });
});