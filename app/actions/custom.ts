"use server";

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/admin/auth";
import {
  addCustomDetail,
  addCustomPayment,
  createCustomJacket,
  deleteCustomJacket,
  getCustomJacket,
  makeCustomOrder,
  MAX_PICTURE_BYTES,
  newPictureKey,
  pictureType,
  removeCustomDetail,
  removeCustomPayment,
  saveCustomJacket,
  TOO_BIG,
} from "@/lib/admin/custom";
import { MEASUREMENTS, OTHER_MEASUREMENTS } from "@/lib/custom-jacket";
import { getDb } from "@/lib/db";
import { canSignReceiptUploads, receiptUploadUrl } from "@/lib/receipt-upload-url";

import type { ActionState } from "./admin";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
// Rupees as typed ("25,000"). Empty is null, and anything that isn't a number is NaN, which is refused.
const rupees = (value: string) => (value.replace(/[,\s]/g, "") === "" ? null : Number(value.replace(/[,\s]/g, "")));
const bucket = async () => (await getCloudflareContext({ async: true })).env.RECEIPTS;

export async function newCustomAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = await createCustomJacket(await getDb(), { name: text(form, "name"), phone: text(form, "phone"), title: text(form, "title") });
  redirect(`/admin/custom/${id}`);
}

// The whole page in one go, and with the intent "order", the order made from it right after.
export async function saveCustomAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const db = await getDb();
  const id = Number(form.get("id"));
  const saved = await saveCustomJacket(db, id, {
    status: text(form, "status"),
    statusWas: text(form, "statusWas"),
    title: text(form, "title"),
    name: text(form, "name"),
    phone: text(form, "phone"),
    email: text(form, "email"),
    city: text(form, "city"),
    address1: text(form, "address1"),
    notes: text(form, "notes"),
    size: text(form, "size"),
    measurements: Object.fromEntries([...MEASUREMENTS, OTHER_MEASUREMENTS].map((name) => [name, text(form, `measure:${name}`)])),
    price: rupees(text(form, "price")),
    cost: rupees(text(form, "cost")),
    detailNotes: Object.fromEntries([...form].flatMap(([name, value]) => (name.startsWith("detail:") ? [[Number(name.slice(7)), String(value)]] : []))),
  });
  if (!saved.ok) return { error: saved.message };
  if (form.get("intent") !== "order") {
    refresh();
    return { done: "Saved." };
  }
  const made = await makeCustomOrder(db, id);
  refresh();
  return made.ok ? { done: `It's order #${made.number} now.` } : { error: made.message };
}

export async function customPaymentAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const result = await addCustomPayment(await getDb(), Number(form.get("id")), {
    method: text(form, "method"),
    amount: rupees(text(form, "amount")) ?? Number.NaN,
    // A date picked in Pakistan, kept at midday there.
    receivedAt: new Date(`${form.get("receivedAt")}T12:00:00+05:00`),
  });
  if (!result.ok) return { error: result.message };
  refresh();
  return { done: "Payment recorded." };
}

export async function removeCustomPaymentAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const result = await removeCustomPayment(await getDb(), Number(form.get("id")), Number(form.get("paymentId")));
  if (!result.ok) return { error: result.message };
  refresh();
  return { done: "Payment removed." };
}

export async function deleteCustomAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const result = await deleteCustomJacket(await getDb(), await bucket(), Number(form.get("id")));
  if (!result.ok) return { error: result.message };
  redirect("/admin/custom");
}

// Pictures and PDFs go straight to private storage through a signed link, as receipts do
// (lib/receipt-upload-url.ts): the browser asks for the link, sends the file, then says it's there.
export async function startCustomPicture(id: number, size: number, pdf: boolean) {
  await requireAdmin();
  if (!(await getCustomJacket(await getDb(), id))) return { status: "error" as const, message: "That jacket isn't there any more." };
  if (size > MAX_PICTURE_BYTES) return { status: "error" as const, message: TOO_BIG };
  const { env } = await getCloudflareContext({ async: true });
  if (!canSignReceiptUploads(env)) return { status: "through-store" as const };
  const key = newPictureKey(id, pdf);
  const contentType = pictureType(key);
  return { status: "direct" as const, key, contentType, url: await receiptUploadUrl(env, key, contentType) };
}

export async function finishCustomPicture(id: number, key: string, fileName = ""): Promise<ActionState> {
  await requireAdmin();
  const result = await addCustomDetail(await getDb(), await bucket(), id, key, fileName);
  if (!result.ok) return { error: result.message };
  refresh();
  return { done: key.endsWith(".pdf") ? "PDF added." : "Picture added." };
}

// Through the store itself, for local development, where there's no signed link.
export async function uploadCustomPicture(id: number, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const file = form.get("picture");
  if (!(file instanceof File)) return { error: "Choose the file again." };
  const pdf = form.get("pdf") === "yes";
  const key = newPictureKey(id, pdf);
  await (await bucket()).put(key, await file.arrayBuffer(), { httpMetadata: { contentType: pictureType(key) } });
  return finishCustomPicture(id, key, pdf ? file.name : "");
}

// A spec with no picture: an empty line to write on.
export async function addCustomNote(id: number): Promise<ActionState> {
  await requireAdmin();
  const result = await addCustomDetail(await getDb(), await bucket(), id, null);
  if (!result.ok) return { error: result.message };
  refresh();
  return { done: "Added." };
}

export async function removeCustomDetailAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  await removeCustomDetail(await getDb(), await bucket(), Number(form.get("id")), Number(form.get("detailId")));
  refresh();
  return { done: "Removed." };
}
