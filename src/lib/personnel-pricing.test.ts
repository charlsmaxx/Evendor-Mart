import assert from "node:assert/strict";
import test from "node:test";
import { calculatePersonnelTotal, isPersonnelVendorCategory, MAX_PERSONNEL_COUNT, verifyPersonnelBookingTotal } from "./personnel-pricing";
import { platformCommissionAmount } from "@/core/shared/config";
import { calcCashback } from "@/core/rewards-engine/utils";

test("personnel pricing", async (t) => {
  await t.test("calculates totals and financial shares from the final booking amount", () => {
    const total = calculatePersonnelTotal(25_000, 5);
    assert.equal(total, 125_000);
    assert.equal(platformCommissionAmount(total), 8_750);
    assert.equal(calcCashback(total), 2_500);
  });

  await t.test("recognizes only security and ushering categories", () => {
    assert.equal(isPersonnelVendorCategory("SECURITY"), true);
    assert.equal(isPersonnelVendorCategory("WAITERS_USHERS"), true);
    assert.equal(isPersonnelVendorCategory("CATERER"), false);
    assert.equal(isPersonnelVendorCategory(null), false);
  });

  await t.test("rejects invalid personnel counts", () => {
    for (const count of [0, -1, 1.5, MAX_PERSONNEL_COUNT + 1, Number.MAX_SAFE_INTEGER]) {
      assert.throws(() => calculatePersonnelTotal(25_000, count));
    }
  });

  await t.test("rejects a browser-submitted total that does not match server price and quantity", () => {
    assert.equal(verifyPersonnelBookingTotal(25_000, 5, 125_000), 125_000);
    assert.throws(() => verifyPersonnelBookingTotal(25_000, 5, 1));
  });

  await t.test("rejects invalid prices and unsafe totals", () => {
    assert.throws(() => calculatePersonnelTotal(0, 1));
    assert.throws(() => calculatePersonnelTotal(25_000, 1.5));
    assert.throws(() => calculatePersonnelTotal(Number.MAX_SAFE_INTEGER, 2));
  });
});
