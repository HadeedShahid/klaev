// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { createTestDb } from "../db/test-db";
import { customDetails, customJackets, customPayments, orders } from "../db/schema";
import { statusLine } from "../order-status";
import { getOrderByToken, trackOrder } from "../orders";
import { dueReviewRequests } from "../review-requests";
import { reports } from "./analytics";
import {
  addCustomDetail,
  addCustomPayment,
  createCustomJacket,
  deleteCustomJacket,
  getCustomJacket,
  listCustomJackets,
  makeCustomOrder,
  newPictureKey,
  removeCustomDetail,
  removeCustomPayment,
  saveCustomJacket,
  type CustomInput,
} from "./custom";
import { dashboardSummary, needsAction } from "./dashboard";
import { editItems } from "./order-changes";
import { cancelOrder, changePayment, countOrders, getAdminOrder, markDelivered, markShipped, orderCounts, orderProfit, paymentState, paymentSwitch } from "./orders";

let store: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  store = await createTestDb();
}, 60_000);
afterAll(() => store.dispose());

const when = new Date("2026-12-20T12:00:00+05:00");
const shipping = { trackingNumber: "TRK1", courierFee: 300 };
let phones = 1000000;

// The page's fields as the jacket stands, with what's typed over them.
async function save(id: number, typed: Partial<CustomInput> = {}) {
  const jacket = (await getCustomJacket(store.db, id))!;
  return saveCustomJacket(store.db, id, {
    status: jacket.status,
    statusWas: jacket.status,
    title: jacket.title ?? "",
    name: jacket.name ?? "",
    phone: jacket.phone ?? "",
    email: jacket.email ?? "",
    city: jacket.city ?? "",
    address1: jacket.address1 ?? "",
    notes: jacket.notes ?? "",
    size: jacket.size ?? "",
    measurements: jacket.measurements,
    price: jacket.price,
    cost: jacket.cost,
    detailNotes: {},
    ...typed,
  });
}

async function priced(title = "Black racing jacket") {
  const id = await createCustomJacket(store.db, { name: "Ali Raza", phone: `0300${phones++}`, title });
  expect(await save(id, { price: 30000, cost: 18000, city: "Lahore" })).toEqual({ ok: true });
  return id;
}

async function ordered(title?: string) {
  const id = await priced(title);
  const made = await makeCustomOrder(store.db, id);
  if (!made.ok) throw new Error(made.message);
  return { id, number: made.number };
}

describe("a custom jacket before it's an order", () => {
  test("starts with nothing filled in, and saves whatever there is", async () => {
    const id = await createCustomJacket(store.db, { name: "", phone: "", title: "" });
    expect(await getCustomJacket(store.db, id)).toMatchObject({ status: "enquiry", name: null, phone: null, price: null, paid: 0, order: null });
    expect(await save(id, { phone: "ask on insta", measurements: { Chest: " 40.5 ", Collar: "", Other: "Waist 32" }, size: "M", status: "making" })).toEqual({ ok: true });
    expect(await getCustomJacket(store.db, id)).toMatchObject({ phone: "ask on insta", measurements: { Chest: "40.5", Other: "Waist 32" }, size: "M", status: "making" });
  });

  test("a figure that isn't whole rupees is turned away", async () => {
    const id = await priced();
    expect(await save(id, { price: Number.NaN })).toMatchObject({ ok: false });
    expect(await save(id, { cost: -5 })).toMatchObject({ ok: false });
    expect(await getCustomJacket(store.db, id)).toMatchObject({ price: 30000, cost: 18000 });
  });

  test("pictures and specs carry their own notes, and a file must be this jacket's", async () => {
    const id = await priced();
    const other = await priced();
    const key = newPictureKey(id);
    await store.env.RECEIPTS.put(key, "picture");
    expect(await addCustomDetail(store.db, store.env.RECEIPTS, other, key)).toMatchObject({ ok: false });
    expect(await addCustomDetail(store.db, store.env.RECEIPTS, id, "orders/1022/1-aaaaaaaa.jpg")).toMatchObject({ ok: false });
    expect(await addCustomDetail(store.db, store.env.RECEIPTS, id, newPictureKey(id))).toMatchObject({ ok: false });
    expect(await addCustomDetail(store.db, store.env.RECEIPTS, id, key)).toEqual({ ok: true });
    expect(await addCustomDetail(store.db, store.env.RECEIPTS, id, null)).toEqual({ ok: true });
    const [zipper, lining] = (await getCustomJacket(store.db, id))!.details;
    await save(id, { detailNotes: { [zipper.id]: "This zipper, size 8", [lining.id]: "Red lining" } });
    expect((await getCustomJacket(store.db, id))!.details.map(({ key, note }) => ({ key, note }))).toEqual([
      { key, note: "This zipper, size 8" },
      { key: null, note: "Red lining" },
    ]);
    // Another jacket's page can't remove it.
    await removeCustomDetail(store.db, store.env.RECEIPTS, other, zipper.id);
    expect(await store.env.RECEIPTS.head(key)).not.toBeNull();
    await removeCustomDetail(store.db, store.env.RECEIPTS, id, zipper.id);
    expect(await store.env.RECEIPTS.head(key)).toBeNull();
  });

  test("a specs PDF sits beside the pictures, named after its file", async () => {
    const id = await priced();
    const key = newPictureKey(id, true);
    expect(key).toMatch(/\.pdf$/);
    await store.env.RECEIPTS.put(key, "%PDF-1.7");
    expect(await addCustomDetail(store.db, store.env.RECEIPTS, id, key, "  Racing jacket specs.PDF ")).toEqual({ ok: true });
    const [specs] = (await getCustomJacket(store.db, id))!.details;
    expect(specs).toMatchObject({ key, contentType: "application/pdf", note: "Racing jacket specs" });
    // The name is only a start: it's a note like any other.
    await save(id, { detailNotes: { [specs.id]: "Final specs" } });
    expect((await getCustomJacket(store.db, id))!.details[0].note).toBe("Final specs");
    await removeCustomDetail(store.db, store.env.RECEIPTS, id, specs.id);
    expect(await store.env.RECEIPTS.head(key)).toBeNull();
    // Nothing but a picture or a PDF.
    expect(await addCustomDetail(store.db, store.env.RECEIPTS, id, key.replace(".pdf", ".html"))).toMatchObject({ ok: false });
  });

  test("deleting one takes its pictures and payments with it", async () => {
    const id = await priced();
    const key = newPictureKey(id);
    await store.env.RECEIPTS.put(key, "picture");
    await addCustomDetail(store.db, store.env.RECEIPTS, id, key);
    await addCustomPayment(store.db, id, { method: "cash", amount: 500, receivedAt: when });
    expect(await deleteCustomJacket(store.db, store.env.RECEIPTS, id)).toEqual({ ok: true });
    expect(await getCustomJacket(store.db, id)).toBeNull();
    expect(await store.env.RECEIPTS.head(key)).toBeNull();
    expect(await store.db.select().from(customDetails).where(eq(customDetails.jacketId, id))).toEqual([]);
    expect(await store.db.select().from(customPayments).where(eq(customPayments.jacketId, id))).toEqual([]);
  });

  test("is found by name, what it is, or phone however it's typed", async () => {
    const id = await createCustomJacket(store.db, { name: "Zoya Tariq", phone: "0345 9998887", title: "Oxblood biker" });
    for (const query of ["zoya", "OXBLOOD", "0345-9998887"]) expect((await listCustomJackets(store.db, { query })).map((jacket) => jacket.id)).toEqual([id]);
    expect(await listCustomJackets(store.db, { query: "nobody" })).toEqual([]);
  });
});

describe("making it an order", () => {
  test("says what it still needs, and only then", async () => {
    const id = await createCustomJacket(store.db, { name: "Omar", phone: "12", title: "" });
    expect(await makeCustomOrder(store.db, id)).toEqual({ ok: false, message: "Saved. To make it an order it still needs a full mobile number and a price." });
  });

  test("carries the payments over, part paid, and shows nothing in To ship until it's ready", async () => {
    const id = await priced();
    await addCustomPayment(store.db, id, { method: "bank_transfer", amount: 10000, receivedAt: when });
    const before = await orderCounts(store.db);
    const made = await makeCustomOrder(store.db, id);
    if (!made.ok) throw new Error(made.message);
    const order = (await getAdminOrder(store.db, made.number))!;
    expect(order).toMatchObject({ status: "confirmed", source: "custom", paymentMethod: "bank_transfer", total: 30000, paid: 10000, name: "Ali Raza" });
    expect(order.payments[0].receivedAt).toEqual(when);
    expect(order.lines).toMatchObject([{ title: "Black racing jacket", size: "Custom", unitPrice: 30000, costPrice: 18000, variantId: null }]);
    expect(paymentState(order)).toBe("part");
    expect(await store.db.select().from(customPayments).where(eq(customPayments.jacketId, id))).toEqual([]);
    expect(await getCustomJacket(store.db, id)).toMatchObject({ status: "making", paid: 10000, order: { number: made.number } });

    expect((await orderCounts(store.db)).to_ship).toBe(before.to_ship);
    await save(id, { status: "ready" });
    const after = await orderCounts(store.db);
    expect(after.to_ship).toBe(before.to_ship + 1);
    expect(await countOrders(store.db, { filter: "to_ship" })).toBe(after.to_ship);
    expect((await needsAction(store.db)).toShip).toBe(after.to_ship);
  });

  test("pressing it twice makes one order", async () => {
    const id = await priced();
    await addCustomPayment(store.db, id, { method: "cash", amount: 5000, receivedAt: when });
    const [first, second] = await Promise.all([makeCustomOrder(store.db, id), makeCustomOrder(store.db, id)]);
    expect(first).toEqual(second);
    expect(await makeCustomOrder(store.db, id)).toEqual(first);
    const [{ token }] = await store.db.select({ token: customJackets.token }).from(customJackets).where(eq(customJackets.id, id));
    expect(await store.db.select().from(orders).where(eq(orders.token, token))).toHaveLength(1);
    expect((await getCustomJacket(store.db, id))!.paid).toBe(5000);
  });

  test("the page keeps writing to the order: price, cost, name and payments", async () => {
    const { id, number } = await ordered();
    await save(id, { price: 32000, cost: 21000, name: "Ali R. Raza", title: "Racing jacket" });
    await addCustomPayment(store.db, id, { method: "cash", amount: 32000, receivedAt: when });
    const order = (await getAdminOrder(store.db, number))!;
    expect(order).toMatchObject({ total: 32000, subtotal: 32000, name: "Ali R. Raza", paid: 32000 });
    expect(order.lines[0]).toMatchObject({ title: "Racing jacket", unitPrice: 32000, costPrice: 21000 });
    expect(paymentState(order)).toBe("paid");
    await removeCustomPayment(store.db, id, order.payments[0].id);
    expect((await getCustomJacket(store.db, id))!.paid).toBe(0);
    expect(await save(id, { price: null })).toMatchObject({ ok: false });
  });

  test("a payment can only be removed from its own jacket", async () => {
    const one = await ordered();
    const two = await ordered();
    await addCustomPayment(store.db, one.id, { method: "cash", amount: 100, receivedAt: when });
    const [payment] = (await getCustomJacket(store.db, one.id))!.payments;
    expect(await removeCustomPayment(store.db, two.id, payment.id)).toMatchObject({ ok: false });
  });

  test("can't be deleted, sent cash on delivery, or have store items put on it", async () => {
    const { id, number } = await ordered();
    expect(await deleteCustomJacket(store.db, store.env.RECEIPTS, id)).toMatchObject({ ok: false });
    expect(paymentSwitch((await getAdminOrder(store.db, number))!)).toBeNull();
    expect(await changePayment(store.db, number, "cod")).toMatchObject({ ok: false });
    expect(await editItems(store.db, number, [])).toMatchObject({ ok: false });
  });
});

describe("the status, on the page and on the order", () => {
  test("the order's own steps show on the jacket", async () => {
    const { id, number } = await ordered();
    await markShipped(store.db, number, shipping);
    expect((await getCustomJacket(store.db, id))!.status).toBe("ready");
    await markDelivered(store.db, number);
    expect((await getCustomJacket(store.db, id))!.status).toBe("delivered");
  });

  test("a wrong pick is put right by picking again", async () => {
    const { id, number } = await ordered();
    await save(id, { status: "delivered" });
    expect(await getAdminOrder(store.db, number)).toMatchObject({ status: "delivered", courierFee: 0 });
    await save(id, { status: "making" });
    expect(await getAdminOrder(store.db, number)).toMatchObject({ status: "confirmed", deliveredAt: null, courierFee: null });
    await save(id, { status: "closed" });
    expect((await getAdminOrder(store.db, number))!.status).toBe("cancelled");
    await save(id, { status: "ready" });
    expect(await getAdminOrder(store.db, number)).toMatchObject({ status: "confirmed", cancelledAt: null });
  });

  test("a page left open doesn't pull a delivered order back", async () => {
    const { id, number } = await ordered();
    await markShipped(store.db, number, shipping);
    await markDelivered(store.db, number);
    await save(id, { status: "making", statusWas: "making", notes: "Loved it" });
    expect((await getAdminOrder(store.db, number))!.status).toBe("delivered");
    expect(await getCustomJacket(store.db, id)).toMatchObject({ status: "delivered", notes: "Loved it" });
  });

  test("the customer reads that it's being made, then that it's being sent", async () => {
    const { id, number } = await ordered();
    const token = (await getAdminOrder(store.db, number))!.token!;
    expect(statusLine((await getOrderByToken(store.db, token))!)).toBe("Confirmed. We're making it.");
    const { phone } = (await getCustomJacket(store.db, id))!;
    const tracked = (await trackOrder(store.db, number, phone!))!;
    expect(statusLine(tracked)).toBe("Confirmed. We're making it.");
    // The tracking page is easier to guess than the order link, so it says no more than it did.
    expect(tracked).not.toHaveProperty("customJacket");
    await save(id, { status: "ready" });
    expect(statusLine((await getOrderByToken(store.db, token))!)).toBe("Confirmed. We're getting it ready to send.");
  });
});

describe("the money", () => {
  test("delivered, it counts in profit and the reports as a custom jacket", async () => {
    const before = await dashboardSummary(store.db, 7);
    const { number } = await ordered("Report jacket");
    await markShipped(store.db, number, shipping);
    await markDelivered(store.db, number);
    expect(orderProfit((await getAdminOrder(store.db, number))!)).toMatchObject({ revenue: 30000, cost: 18000, courier: 300, profit: 11700, costMissing: false });
    const after = await dashboardSummary(store.db, 7);
    expect(after.profit.amount - before.profit.amount).toBe(11700);
    expect(after.profit.orders - before.profit.orders).toBe(1);
    const [, byProduct] = await reports(store.db, "profit", 30);
    expect(byProduct.rows).toContainEqual({ name: "Report jacket", level: 1, sold: 1, revenue: 30000, cost: 18000, courier: 300, tax: 0, profit: 11700 });
    expect(byProduct.rows.map((row) => row.name)).toContain("Custom jackets");
    const collections = (await reports(store.db, "sales", 30)).flatMap((table) => table.rows.map((row) => row.collection));
    expect(collections).toContain("Custom jackets");
    expect(collections).not.toContain("Not in the catalog any more");
  });

  test("closed part paid, it earned what was kept less what was spent", async () => {
    const { id, number } = await ordered("Closed jacket");
    await addCustomPayment(store.db, id, { method: "bank_transfer", amount: 10000, receivedAt: when });
    const before = await dashboardSummary(store.db, 7);
    await cancelOrder(store.db, number);
    expect((await getCustomJacket(store.db, id))!.status).toBe("closed");
    expect(orderProfit((await getAdminOrder(store.db, number))!)).toMatchObject({ revenue: 10000, cost: 18000, profit: -8000 });
    const after = await dashboardSummary(store.db, 7);
    expect(after.profit.amount - before.profit.amount).toBe(-8000);
    expect(after.profit.orders).toBe(before.profit.orders);
    const [, byProduct] = await reports(store.db, "profit", 30);
    expect(byProduct.rows).toContainEqual({ name: "Closed jacket", level: 1, sold: 0, revenue: 10000, cost: 18000, courier: 0, tax: 0, profit: -8000 });
  });

  test("with no cost entered, the profit says so instead of counting it as free", async () => {
    const id = await createCustomJacket(store.db, { name: "Sana", phone: "03331112229", title: "" });
    await save(id, { price: 25000 });
    const made = await makeCustomOrder(store.db, id);
    if (!made.ok) throw new Error(made.message);
    const order = (await getAdminOrder(store.db, made.number))!;
    expect(order.lines[0].title).toBe("Custom jacket");
    expect(orderProfit(order).costMissing).toBe(true);
  });

  test("nobody is emailed for a review of one", async () => {
    const { id, number } = await ordered();
    await save(id, { email: "ali@example.com", status: "delivered" });
    const order = (await getAdminOrder(store.db, number))!;
    expect(order.email).toBe("ali@example.com");
    const nextWeek = new Date(Date.now() + 9 * 86_400_000);
    expect((await dueReviewRequests(store.db, nextWeek)).map((due) => due.number)).not.toContain(number);
  });
});
