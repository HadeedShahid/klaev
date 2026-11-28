// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, test } from "vitest";

import snapshot from "@/data/catalog.json";
import { catalogSeedStatements } from "@/scripts/lib/catalog-seed";

import type { CheckoutValues } from "../checkout";
import { createTestDb } from "../db/test-db";
import { discounts, orders, variants } from "../db/schema";
import { pickedUp } from "../order-status";
import { placeOrder } from "../orders";
import {
  cancelOrder,
  changePayment,
  confirmOrder,
  countOrders,
  deletePayment,
  editContact,
  editShipping,
  getAdminOrder,
  listOrders,
  markDelivered,
  markPacked,
  markPickedUp,
  markRefused,
  markShipped,
  orderCounts,
  orderProfit,
  paymentState,
  paymentSwitch,
  recordAdvance,
  recordPayment,
  recordPayout,
  saveNote,
  setAdvance,
  updatePayment,
} from "./orders";

const DARK_BROWN_S = "49253873647687"; // 2 in stock
const DARK_BROWN_M = "49253873680455";

const ayesha: CheckoutValues = {
  name: "Ayesha Khan",
  email: "ayesha@example.com",
  phone: "+923001234567",
  city: "Lahore",
  address: "House 1, Street 2, Model Town",
  payment: "cod",
};
const bilal: CheckoutValues = { ...ayesha, name: "Bilal Ahmed", email: "bilal@example.com", phone: "+923331112223", city: "Karachi", payment: "bank_transfer" };

let store: Awaited<ReturnType<typeof createTestDb>>;

beforeEach(async () => {
  await store?.dispose();
  store = await createTestDb();
  await store.run(catalogSeedStatements(snapshot));
}, 60_000);

afterAll(() => store?.dispose());

const stockOf = async (id: string) =>
  (await store.db.select({ stock: variants.stock }).from(variants).where(eq(variants.id, Number(id))))[0].stock;

async function place(customer: CheckoutValues, variantId = DARK_BROWN_S) {
  const result = await placeOrder(store.db, { customer, lines: [{ variantId, quantity: 1 }] });
  if (!result.ok) throw new Error("order not placed");
  return result.number;
}

describe("listing orders", () => {
  test("newest first, filtered by status, and found by number, name or phone", async () => {
    const first = await place(ayesha);
    const second = await place(bilal);

    const all = await listOrders(store.db, {});
    expect(all.map((order) => order.number)).toEqual([second, first]);
    expect(all[1]).toMatchObject({ name: "Ayesha Khan", city: "Lahore", total: 18899, paid: 0, receipts: 0, items: 1 });

    await confirmOrder(store.db, first);
    expect((await listOrders(store.db, { filter: "to_confirm" })).map((order) => order.number)).toEqual([second]);
    expect((await listOrders(store.db, { filter: "to_ship" })).map((order) => order.number)).toEqual([first]);
    const third = await place({ ...ayesha, name: "Sara Malik", email: "sara@example.com", phone: "+923451234567" }, DARK_BROWN_M);
    expect((await listOrders(store.db, { filter: "to_confirm", oldestFirst: true })).map((order) => order.number)).toEqual([second, third]);
    await cancelOrder(store.db, third);
    expect((await listOrders(store.db, { filter: "done" })).map((order) => order.number)).toEqual([third]);

    expect((await listOrders(store.db, { query: String(first) })).map((order) => order.number)).toEqual([first]);
    expect((await listOrders(store.db, { query: "bilal" })).map((order) => order.number)).toEqual([second]);
    expect((await listOrders(store.db, { query: "0333 1112223" })).map((order) => order.number)).toEqual([second]);

    expect(await orderCounts(store.db)).toMatchObject({ to_confirm: 1, to_ship: 1, shipped: 0 });
  });

  test("filtered by payment method, by where the money stands and by when placed, with tab counts that follow", async () => {
    await store.run(["UPDATE variants SET stock = 10"]);
    const unpaid = await place(ayesha);
    const transfer = await place(bilal, DARK_BROWN_M);
    const advance = await place({ ...ayesha, name: "Sara Malik" });
    const atCourier = await place({ ...ayesha, name: "Hina Butt" }, DARK_BROWN_M);
    await confirmOrder(store.db, transfer);
    await confirmOrder(store.db, advance);
    await confirmOrder(store.db, atCourier);
    await markShipped(store.db, atCourier, { trackingNumber: "PX123", courierFee: null });
    await markDelivered(store.db, atCourier);
    const numbers = async (filters: Parameters<typeof listOrders>[1]) => (await listOrders(store.db, filters)).map((order) => order.number);

    expect(await numbers({ method: "bank_transfer" })).toEqual([transfer]);
    expect(await numbers({ method: "cod" })).toEqual([atCourier, advance, unpaid]);
    expect(await numbers({ paid: "paid" })).toEqual([transfer]);
    expect(await numbers({ paid: "unpaid" })).toEqual([unpaid]);
    expect(await numbers({ paid: "advance" })).toEqual([advance]);
    expect(await numbers({ paid: "with_courier" })).toEqual([atCourier]);
    // The filter and the badge never disagree: every order is found under its own state.
    for (const row of await listOrders(store.db, {})) expect(await numbers({ paid: paymentState(row) })).toContain(row.number);

    // Placed ten days ago: outside the last week, inside the last month.
    await store.run([`UPDATE orders SET created_at = unixepoch() - 10 * 86400 WHERE number = ${unpaid}`]);
    const day = 86_400_000;
    expect(await numbers({ from: new Date(Date.now() - 7 * day), to: new Date(Date.now() + day) })).toEqual([atCourier, advance, transfer]);
    expect(await numbers({ from: new Date(Date.now() - 30 * day), method: "cod", filter: "to_confirm" })).toEqual([unpaid]);

    expect(await countOrders(store.db, { method: "cod" })).toBe(3);
    expect(await orderCounts(store.db, { method: "cod" })).toMatchObject({ all: 3, to_confirm: 1, to_ship: 1, delivered: 1, payout_due: 1 });
    expect(await orderCounts(store.db, { method: "bank_transfer" })).toMatchObject({ all: 1, to_ship: 1, payout_due: 0 });
  });

  test("each row's paid amount and item count are its own order's", async () => {
    const first = await place(ayesha);
    const second = await place(bilal);
    const third = await place(ayesha, DARK_BROWN_M);
    // Payment and line ids out of step with order ids, so a mismatched join would show.
    await confirmOrder(store.db, third);
    await confirmOrder(store.db, second);
    const rows = await listOrders(store.db, {});
    const paidOf = (number: number) => rows.find((row) => row.number === number)?.paid;
    expect([paidOf(first), paidOf(second), paidOf(third)]).toEqual([0, 17999, 2000]);
    expect(rows.map((row) => row.items)).toEqual([1, 1, 1]);
  });
});

describe("an order's life", () => {
  test("confirming a COD order records the advance; the cash stays with the courier until its payout, less 4% tax", async () => {
    // A made-up cost: the real ones never enter the public repository.
    await store.db.update(variants).set({ costPrice: 9000 }).where(eq(variants.id, Number(DARK_BROWN_S)));
    const number = await place(ayesha);
    expect(await confirmOrder(store.db, number)).toEqual({ ok: true });

    let order = (await getAdminOrder(store.db, number))!;
    expect(order.status).toBe("confirmed");
    expect(order.confirmedAt).toBeInstanceOf(Date);
    expect(order.payments).toMatchObject([{ method: "bank_transfer", amount: 2000 }]);
    expect(paymentState(order)).toBe("advance");

    // Confirming again changes nothing.
    expect(await confirmOrder(store.db, number)).toMatchObject({ ok: false });
    expect((await getAdminOrder(store.db, number))!.payments).toHaveLength(1);

    expect(await markPacked(store.db, number)).toEqual({ ok: true });
    expect(await markShipped(store.db, number, { trackingNumber: "", courierFee: null })).toMatchObject({ ok: false });
    expect(await markShipped(store.db, number, { trackingNumber: " PX123456 ", courierFee: 1100 })).toEqual({ ok: true });
    // A payout before delivery makes no sense.
    expect(await recordPayout(store.db, number, 16223)).toMatchObject({ ok: false });
    expect(await markDelivered(store.db, number)).toEqual({ ok: true });

    order = (await getAdminOrder(store.db, number))!;
    expect(order).toMatchObject({ status: "delivered", trackingNumber: "PX123456", courierFee: 1100, paid: 2000, codTax: 0 });
    expect(order.packedAt).toBeInstanceOf(Date);
    expect(order.shippedAt).toBeInstanceOf(Date);
    expect(order.deliveredAt).toBeInstanceOf(Date);
    expect(paymentState(order)).toBe("with_courier");

    // The courier pays out the PKR 16,899 it collected, less 4% (PKR 676).
    expect(await recordPayout(store.db, number, 20000)).toMatchObject({ ok: false });
    expect(await recordPayout(store.db, number, 16223)).toEqual({ ok: true });
    expect(await recordPayout(store.db, number, 16223)).toMatchObject({ ok: false });
    order = (await getAdminOrder(store.db, number))!;
    expect(order).toMatchObject({ paid: 18223, codTax: 676 });
    expect(order.paidOutAt).toBeInstanceOf(Date);
    expect(order.payments.map((payment) => [payment.method, payment.amount, payment.note])).toEqual([
      ["bank_transfer", 2000, "Advance"],
      ["cod", 16223, "Courier payout"],
    ]);
    expect(paymentState(order)).toBe("paid");

    // Profit: what came in, less what the jackets cost, the courier's charge and the tax.
    expect(orderProfit(order)).toEqual({ revenue: 18899, cost: 9000, courier: 1100, tax: 676, profit: 8123, costMissing: false, complete: true });
  });

  test("confirming a bank transfer order records the full transfer", async () => {
    const number = await place(bilal);
    await confirmOrder(store.db, number);
    const order = (await getAdminOrder(store.db, number))!;
    expect(order.payments).toMatchObject([{ method: "bank_transfer", amount: 17999 }]);
    expect(paymentState(order)).toBe("paid");
  });

  test("a bargained advance is used when the order is confirmed, and can't exceed the total", async () => {
    const number = await place(ayesha);
    expect(await setAdvance(store.db, number, 20000)).toMatchObject({ ok: false });
    expect(await setAdvance(store.db, number, -1)).toMatchObject({ ok: false });
    expect(await setAdvance(store.db, number, 1000)).toEqual({ ok: true });
    await confirmOrder(store.db, number);
    const order = (await getAdminOrder(store.db, number))!;
    expect(order.advance).toBe(1000);
    expect(order.payments).toMatchObject([{ amount: 1000 }]);
    // Bank transfer orders have no advance to change.
    const bank = await place(bilal, DARK_BROWN_M);
    expect(await setAdvance(store.db, bank, 500)).toMatchObject({ ok: false });
  });

  test("cancelling puts the units back once, however many times it is pressed", async () => {
    const before = await stockOf(DARK_BROWN_S);
    const number = await place(ayesha);
    expect(await stockOf(DARK_BROWN_S)).toBe(before - 1);

    expect(await cancelOrder(store.db, number)).toEqual({ ok: true });
    expect(await cancelOrder(store.db, number)).toMatchObject({ ok: false });
    expect(await stockOf(DARK_BROWN_S)).toBe(before);
    const order = (await getAdminOrder(store.db, number))!;
    expect(order.status).toBe("cancelled");
    expect(order.cancelledAt).toBeInstanceOf(Date);
  });

  test("a shipped order can't be cancelled, but a refused one comes back into stock", async () => {
    const before = await stockOf(DARK_BROWN_M);
    const number = await place(ayesha, DARK_BROWN_M);
    await confirmOrder(store.db, number);
    await markShipped(store.db, number, { trackingNumber: "PX1", courierFee: null });

    expect(await cancelOrder(store.db, number)).toMatchObject({ ok: false });
    expect(await markRefused(store.db, number)).toEqual({ ok: true });
    expect(await markRefused(store.db, number)).toMatchObject({ ok: false });
    expect(await stockOf(DARK_BROWN_M)).toBe(before);
    expect((await getAdminOrder(store.db, number))!.refusedAt).toBeInstanceOf(Date);
  });

  test("payments recorded by hand add to what is paid; nonsense amounts are refused", async () => {
    const number = await place(ayesha);
    const receivedAt = new Date("2026-10-26T10:00:00Z");
    expect(await recordPayment(store.db, number, { method: "bank_transfer", amount: 0, reference: "", receivedAt })).toMatchObject({ ok: false });
    expect(await recordPayment(store.db, number, { method: "bank_transfer", amount: 1.5, reference: "", receivedAt })).toMatchObject({ ok: false });
    expect(await recordPayment(store.db, number, { method: "bank_transfer", amount: 2000, reference: "HBL 4411", receivedAt })).toEqual({ ok: true });

    const order = (await getAdminOrder(store.db, number))!;
    expect(order.paid).toBe(2000);
    expect(order.payments).toMatchObject([{ amount: 2000, reference: "HBL 4411", receivedAt }]);
    // Confirming now owes nothing more, so it records nothing more.
    await confirmOrder(store.db, number);
    expect((await getAdminOrder(store.db, number))!.payments).toHaveLength(1);
  });

  test("a note is kept on the order", async () => {
    const number = await place(ayesha);
    expect(await saveNote(store.db, number, "  Call before delivery  ")).toEqual({ ok: true });
    expect((await getAdminOrder(store.db, number))!.note).toBe("Call before delivery");
  });

  test("an order that doesn't exist is null, and actions on it fail", async () => {
    expect(await getAdminOrder(store.db, 99999)).toBeNull();
    expect(await confirmOrder(store.db, 99999)).toMatchObject({ ok: false });
  });
});

describe("editing an order at any step", () => {
  test("the advance can change until the payout, and a recorded advance changes with it", async () => {
    const number = await place(ayesha);
    await confirmOrder(store.db, number);
    expect(await setAdvance(store.db, number, 1500)).toEqual({ ok: true });
    let order = (await getAdminOrder(store.db, number))!;
    expect(order.advance).toBe(1500);
    expect(order.payments).toMatchObject([{ note: "Advance", amount: 1500 }]);

    await markShipped(store.db, number, { trackingNumber: "PX9", courierFee: 590 });
    await markDelivered(store.db, number);
    expect(await setAdvance(store.db, number, 2500)).toEqual({ ok: true });
    order = (await getAdminOrder(store.db, number))!;
    expect(order.paid).toBe(2500);

    await recordPayout(store.db, number, 15743);
    expect(await setAdvance(store.db, number, 1000)).toMatchObject({ ok: false });
  });

  // As an order brought over from Shopify: confirmed with no advance recorded, then its advance set.
  async function confirmedWithoutAdvance(variantId = DARK_BROWN_S) {
    const number = await place(ayesha, variantId);
    await setAdvance(store.db, number, 0);
    await confirmOrder(store.db, number);
    await setAdvance(store.db, number, 2000);
    return number;
  }

  test("an advance missing after confirmation is recorded in one step, and only once", async () => {
    const number = await confirmedWithoutAdvance();
    expect((await getAdminOrder(store.db, number))!.paid).toBe(0);

    const sent = new Date("2026-11-02T12:00:00+05:00");
    expect(await recordAdvance(store.db, number, 2000, sent)).toEqual({ ok: true });
    const order = (await getAdminOrder(store.db, number))!;
    expect(order).toMatchObject({ advance: 2000, paid: 2000 });
    expect(order.payments).toMatchObject([{ method: "bank_transfer", amount: 2000, note: "Advance", receivedAt: sent }]);
    expect(await recordAdvance(store.db, number, 2000, sent)).toEqual({ ok: false, message: `The advance for #${number} is already in.` });

    // A recorded advance still changes with the advance, as one confirmed in the usual way does.
    expect(await setAdvance(store.db, number, 2500)).toEqual({ ok: true });
    expect((await getAdminOrder(store.db, number))!.paid).toBe(2500);
  });

  test("a different amount becomes the advance; money already entered under Payments isn't counted twice", async () => {
    const other = await confirmedWithoutAdvance();
    expect(await recordAdvance(store.db, other, 3000, new Date())).toEqual({ ok: true });
    expect(await getAdminOrder(store.db, other)).toMatchObject({ advance: 3000, paid: 3000 });

    const typed = await confirmedWithoutAdvance(DARK_BROWN_M);
    await recordPayment(store.db, typed, { method: "bank_transfer", amount: 2000, reference: "", receivedAt: new Date() });
    expect(await recordAdvance(store.db, typed, 2000, new Date())).toMatchObject({ ok: false });
    expect((await getAdminOrder(store.db, typed))!.paid).toBe(2000);
  });

  test("recording an advance is for cash on delivery orders past confirmation, before the payout", async () => {
    const pending = await place(ayesha);
    expect(await recordAdvance(store.db, pending, 2000, new Date())).toEqual({ ok: false, message: `Confirm #${pending} to record its advance.` });
    const bank = await place(bilal, DARK_BROWN_M);
    expect(await recordAdvance(store.db, bank, 2000, new Date())).toMatchObject({ ok: false });

    const number = await confirmedWithoutAdvance();
    expect(await recordAdvance(store.db, number, 0, new Date())).toMatchObject({ ok: false });
    expect(await recordAdvance(store.db, number, 99999, new Date())).toMatchObject({ ok: false });
    expect(await recordAdvance(store.db, number, 2000, new Date(Number.NaN))).toMatchObject({ ok: false });
  });

  test("contact details are corrected, with the phone stored the usual way", async () => {
    const number = await place(ayesha);
    expect(await editContact(store.db, number, { name: "", phone: "0300 1234567", email: "", address1: "x", city: "Lahore" })).toMatchObject({ ok: false });
    expect(await editContact(store.db, number, { name: "Ayesha K.", phone: "12", email: "", address1: "x", city: "Lahore" })).toMatchObject({ ok: false });
    expect(
      await editContact(store.db, number, { name: " Ayesha K. ", phone: "0321 7654321", email: "AYESHA@example.com ", address1: "House 9, DHA", city: "Karachi" }),
    ).toEqual({ ok: true });
    expect(await getAdminOrder(store.db, number)).toMatchObject({
      name: "Ayesha K.",
      phone: "+923217654321",
      email: "ayesha@example.com",
      address1: "House 9, DHA",
      city: "Karachi",
    });
  });

  test("the tracking number and courier charge can be corrected once shipped", async () => {
    const number = await place(ayesha);
    expect(await editShipping(store.db, number, { trackingNumber: "PX1", courierFee: 590 })).toMatchObject({ ok: false });
    await confirmOrder(store.db, number);
    await markShipped(store.db, number, { trackingNumber: "PX1", courierFee: 590 });
    expect(await editShipping(store.db, number, { trackingNumber: "PX2", courierFee: 480 })).toEqual({ ok: true });
    expect(await getAdminOrder(store.db, number)).toMatchObject({ trackingNumber: "PX2", courierFee: 480 });
  });

  test("an order that shipped without a tracking number (from Shopify) gets one added later", async () => {
    const number = await place(ayesha);
    await confirmOrder(store.db, number);
    await markShipped(store.db, number, { trackingNumber: "PX1", courierFee: null });
    // Shopify's export carries no tracking numbers, so its shipped orders came over without one.
    await store.db.update(orders).set({ trackingNumber: null }).where(eq(orders.number, number));

    const [listed] = await listOrders(store.db, { filter: "shipped" });
    expect(listed).toMatchObject({ number, status: "shipped", trackingNumber: null });

    expect(await editShipping(store.db, number, { trackingNumber: " PX777 ", courierFee: null })).toEqual({ ok: true });
    expect(await getAdminOrder(store.db, number)).toMatchObject({ status: "shipped", trackingNumber: "PX777" });
    expect((await listOrders(store.db, { filter: "shipped" }))[0]).toMatchObject({ trackingNumber: "PX777" });
  });

  test("a payment can be corrected or removed; removing the payout clears its tax", async () => {
    const number = await place(ayesha);
    await confirmOrder(store.db, number);
    await markShipped(store.db, number, { trackingNumber: "PX1", courierFee: 590 });
    await markDelivered(store.db, number);
    await recordPayout(store.db, number, 16223);
    let order = (await getAdminOrder(store.db, number))!;
    const [advance, payout] = order.payments;

    expect(await updatePayment(store.db, advance.id, { method: "bank_transfer", amount: 0, reference: "", receivedAt: new Date() })).toMatchObject({ ok: false });
    expect(await updatePayment(store.db, advance.id, { method: "bank_transfer", amount: 2000, reference: "HBL 77", receivedAt: advance.receivedAt })).toEqual({ ok: true });
    // The payout was really PKR 16,200: the courier kept PKR 699.
    expect(await updatePayment(store.db, payout.id, { method: "cod", amount: 16200, reference: "", receivedAt: payout.receivedAt })).toEqual({ ok: true });
    order = (await getAdminOrder(store.db, number))!;
    expect(order).toMatchObject({ paid: 18200, codTax: 699 });
    expect(order.payments[0].reference).toBe("HBL 77");

    expect(await deletePayment(store.db, payout.id)).toEqual({ ok: true });
    order = (await getAdminOrder(store.db, number))!;
    expect(order).toMatchObject({ paid: 2000, codTax: 0, paidOutAt: null });
    expect(paymentState(order)).toBe("with_courier");
    expect(await deletePayment(store.db, 999999)).toMatchObject({ ok: false });
  });
});

describe("changing how an order is paid", () => {
  const read = async (number: number) => (await getAdminOrder(store.db, number))!;
  const money = (order: Awaited<ReturnType<typeof read>>) => ({
    paymentMethod: order.paymentMethod,
    status: order.status,
    deliveryFee: order.deliveryFee,
    total: order.total,
    advance: order.advance,
    paid: order.paid,
  });

  test("a waiting bank transfer becomes cash on delivery: the delivery fee and advance come in, as checkout would have", async () => {
    const number = await place(bilal);
    expect(money(await read(number))).toEqual({ paymentMethod: "bank_transfer", status: "pending", deliveryFee: 0, total: 17999, advance: 0, paid: 0 });
    expect(await changePayment(store.db, number, "cod")).toEqual({ ok: true });
    const order = await read(number);
    expect(money(order)).toEqual({ paymentMethod: "cod", status: "pending", deliveryFee: 900, total: 18899, advance: 2000, paid: 0 });
    // The courier's tax is now worked out on the cash to collect.
    expect(orderProfit(order)).toMatchObject({ revenue: 18899, tax: Math.round((16899 * 4) / 100) });
    // Confirming takes the advance, not the whole amount.
    await confirmOrder(store.db, number);
    const confirmed = await read(number);
    expect(confirmed.paid).toBe(2000);
    expect(paymentState(confirmed)).toBe("advance");
  });

  test("a waiting cash on delivery order becomes a bank transfer: free delivery, no advance, and confirming takes the whole amount", async () => {
    const number = await place(ayesha);
    expect(await changePayment(store.db, number, "bank_transfer")).toEqual({ ok: true });
    const order = await read(number);
    expect(money(order)).toEqual({ paymentMethod: "bank_transfer", status: "pending", deliveryFee: 0, total: 17999, advance: 0, paid: 0 });
    expect(orderProfit(order)).toMatchObject({ revenue: 17999, tax: 0 });
    await confirmOrder(store.db, number);
    expect(paymentState(await read(number))).toBe("paid");
  });

  test("once money is in, it stays: paid in full by transfer leaves only the delivery fee to collect, and an advance leaves the rest due", async () => {
    const transfer = await place(bilal);
    await confirmOrder(store.db, transfer);
    expect(await changePayment(store.db, transfer, "cod")).toEqual({ ok: true });
    const cod = await read(transfer);
    expect(money(cod)).toEqual({ paymentMethod: "cod", status: "confirmed", deliveryFee: 900, total: 18899, advance: 17999, paid: 17999 });
    expect(paymentState(cod)).toBe("advance");
    expect(orderProfit(cod)).toMatchObject({ revenue: 18899, tax: 36 });

    const advance = await place(ayesha, DARK_BROWN_M);
    await confirmOrder(store.db, advance);
    expect(await changePayment(store.db, advance, "bank_transfer")).toEqual({ ok: true });
    const transferNow = await read(advance);
    expect(money(transferNow)).toEqual({ paymentMethod: "bank_transfer", status: "confirmed", deliveryFee: 0, total: 17999, advance: 0, paid: 2000 });
    expect(paymentState(transferNow)).toBe("part");
  });

  test("it can't make them overpaid, change a parcel already with the courier, or change to what it already is", async () => {
    const number = await place(ayesha);
    await recordPayment(store.db, number, { method: "bank_transfer", amount: 18899, reference: "", receivedAt: new Date() });
    expect(await changePayment(store.db, number, "bank_transfer")).toMatchObject({ ok: false, message: expect.stringContaining("more than") });
    expect(money(await read(number))).toMatchObject({ paymentMethod: "cod", total: 18899 });

    expect(await changePayment(store.db, number, "cod")).toMatchObject({ ok: false, message: expect.stringContaining("already") });
    expect(await changePayment(store.db, number, "cash")).toMatchObject({ ok: false });

    const shipped = await place(bilal, DARK_BROWN_M);
    await confirmOrder(store.db, shipped);
    await markShipped(store.db, shipped, { trackingNumber: "PX-9", courierFee: 310 });
    expect(await changePayment(store.db, shipped, "cod")).toMatchObject({ ok: false, message: expect.stringContaining("shipped") });
    expect((await read(shipped)).paymentMethod).toBe("bank_transfer");
  });

  test("a size exchange keeps the delivery charge agreed for it, so its payment doesn't change here", async () => {
    const number = await place(bilal);
    await store.db.update(orders).set({ source: "exchange", subtotal: 0, deliveryFee: 310, total: 310 }).where(eq(orders.number, number));
    expect(paymentSwitch({ status: "pending", paymentMethod: "bank_transfer", source: "exchange" })).toBeNull();
    expect(await changePayment(store.db, number, "cod")).toMatchObject({ ok: false, message: expect.stringContaining("exchange") });
    expect(money(await read(number))).toMatchObject({ paymentMethod: "bank_transfer", deliveryFee: 310, total: 310 });
  });

  test("discounts carry over: free delivery stays free, and money off stays off", async () => {
    await store.db.insert(discounts).values([
      { code: "FREESHIP", kind: "free_delivery" },
      { code: "TENOFF", kind: "percent", value: 10 },
    ]);
    const free = await placeOrder(store.db, { customer: ayesha, lines: [{ variantId: DARK_BROWN_S, quantity: 1 }], discountCode: "FREESHIP" });
    if (!free.ok) throw new Error("not placed");
    expect(money(await read(free.number))).toMatchObject({ deliveryFee: 0, total: 17999, advance: 2000 });
    await changePayment(store.db, free.number, "bank_transfer");
    await changePayment(store.db, free.number, "cod");
    expect(money(await read(free.number))).toMatchObject({ paymentMethod: "cod", deliveryFee: 0, total: 17999, advance: 2000 });

    const off = await placeOrder(store.db, { customer: bilal, lines: [{ variantId: DARK_BROWN_M, quantity: 1 }], discountCode: "TENOFF" });
    if (!off.ok) throw new Error("not placed");
    const before = await read(off.number);
    await changePayment(store.db, off.number, "cod");
    const after = await read(off.number);
    expect(after.discountTotal).toBe(before.discountTotal);
    expect(after.total).toBe(before.subtotal - before.discountTotal + 900);
  });
});

describe("picked up at the office", () => {
  const read = async (number: number) => (await getAdminOrder(store.db, number))!;

  test("an order paid online and collected in person: delivered with no courier, nothing more to pay", async () => {
    const number = await place(bilal);
    await confirmOrder(store.db, number);
    expect(await markPickedUp(store.db, number, {})).toEqual({ ok: true });
    const order = await read(number);
    expect(order).toMatchObject({ status: "delivered", paymentMethod: "bank_transfer", courierFee: 0, trackingNumber: null, shippedAt: null, total: 17999, paid: 17999 });
    expect(pickedUp(order)).toBe(true);
    expect(paymentState(order)).toBe("paid");
    expect(orderProfit(order)).toMatchObject({ revenue: 17999, courier: 0, tax: 0 });
  });

  test("a parcel marked shipped by mistake is put right: no tracking, no courier charge", async () => {
    const number = await place(bilal, DARK_BROWN_M);
    await confirmOrder(store.db, number);
    await markShipped(store.db, number, { trackingNumber: "In Office", courierFee: 310 });
    expect(await markPickedUp(store.db, number, {})).toEqual({ ok: true });
    const order = await read(number);
    expect(order).toMatchObject({ status: "delivered", courierFee: 0, trackingNumber: null, courierStatus: null, shippedAt: null });
    expect(orderProfit(order).courier).toBe(0);
  });

  test("cash on delivery collected in person: the rest is paid there, the delivery fee can come off, and no courier tax is due", async () => {
    const number = await place(ayesha);
    await confirmOrder(store.db, number);
    expect(await markPickedUp(store.db, number, {})).toMatchObject({ ok: false, message: expect.stringContaining("how they paid") });
    expect(await markPickedUp(store.db, number, { paidBy: "cash", waiveDeliveryFee: true })).toEqual({ ok: true });
    const order = await read(number);
    expect(order).toMatchObject({ status: "delivered", paymentMethod: "in_person", deliveryFee: 0, total: 17999, advance: 0, paid: 17999, courierFee: 0 });
    expect(order.payments.map((payment) => [payment.method, payment.amount, payment.note])).toEqual([
      ["bank_transfer", 2000, "Advance"],
      ["cash", 15999, "Paid at pickup"],
    ]);
    expect(paymentState(order)).toBe("paid");
    expect(orderProfit(order)).toMatchObject({ revenue: 17999, courier: 0, tax: 0 });
  });

  test("an order still waiting, paid in full at the office with the fee kept, is confirmed and handed over", async () => {
    const number = await place(ayesha, DARK_BROWN_M);
    expect(await markPickedUp(store.db, number, { paidBy: "bank_transfer", waiveDeliveryFee: false })).toEqual({ ok: true });
    const order = await read(number);
    expect(order).toMatchObject({ status: "delivered", deliveryFee: 900, total: 18899, paid: 18899 });
    expect(order.confirmedAt).not.toBeNull();
  });

  test("it can't take more than the order now comes to, or hand over one already delivered or cancelled", async () => {
    const number = await place(ayesha);
    await recordPayment(store.db, number, { method: "bank_transfer", amount: 18899, reference: "", receivedAt: new Date() });
    expect(await markPickedUp(store.db, number, { waiveDeliveryFee: true })).toMatchObject({ ok: false, message: expect.stringContaining("more than") });
    expect(await markPickedUp(store.db, number, { waiveDeliveryFee: false })).toEqual({ ok: true });
    expect(await markPickedUp(store.db, number, {})).toMatchObject({ ok: false, message: expect.stringContaining("already delivered") });

    const cancelled = await place(bilal, DARK_BROWN_M);
    await cancelOrder(store.db, cancelled);
    expect(await markPickedUp(store.db, cancelled, {})).toMatchObject({ ok: false, message: expect.stringContaining("cancelled") });
  });
});
