export const PERSONNEL_VENDOR_CATEGORIES = ["SECURITY", "WAITERS_USHERS"] as const;
export const MAX_PERSONNEL_COUNT = 10_000;
const MAX_BOOKING_AMOUNT = 2_147_483_647;

export type PersonnelVendorCategory = (typeof PERSONNEL_VENDOR_CATEGORIES)[number];

export function isPersonnelVendorCategory(
  category: string | null | undefined
): category is PersonnelVendorCategory {
  return PERSONNEL_VENDOR_CATEGORIES.includes(category as PersonnelVendorCategory);
}

export function calculatePersonnelTotal(unitPrice: number, personnelCount: number): number {
  if (!Number.isSafeInteger(unitPrice) || unitPrice <= 0) {
    throw new Error("Price per person must be a positive whole naira amount.");
  }
  if (
    !Number.isSafeInteger(personnelCount) ||
    personnelCount < 1 ||
    personnelCount > MAX_PERSONNEL_COUNT
  ) {
    throw new Error(`Personnel quantity must be between 1 and ${MAX_PERSONNEL_COUNT}.`);
  }
  const total = unitPrice * personnelCount;
  if (!Number.isSafeInteger(total) || total > MAX_BOOKING_AMOUNT) {
    throw new Error("Personnel booking total exceeds the supported booking amount.");
  }
  return total;
}

export function verifyPersonnelBookingTotal(
  unitPrice: number,
  personnelCount: number,
  submittedTotal: number
): number {
  const expected = calculatePersonnelTotal(unitPrice, personnelCount);
  if (!Number.isSafeInteger(submittedTotal) || submittedTotal !== expected) {
    throw new Error("Booking total does not match the selected per-person price and personnel quantity.");
  }
  return expected;
}

export function readPersonnelPricing(snapshot: unknown): { personnelCount: number; unitPrice: number } | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const pricing = (snapshot as Record<string, unknown>).personnelPricing;
  if (!pricing || typeof pricing !== "object") return null;
  const { personnelCount, unitPrice } = pricing as Record<string, unknown>;
  if (!Number.isSafeInteger(personnelCount) || !Number.isSafeInteger(unitPrice)) return null;
  if ((personnelCount as number) < 1 || (unitPrice as number) < 1) return null;
  return { personnelCount: personnelCount as number, unitPrice: unitPrice as number };
}
