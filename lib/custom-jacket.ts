import type { CUSTOM_STATUSES } from "./db/schema";

export type CustomStatus = (typeof CUSTOM_STATUSES)[number];

// The measurements a jacket is cut from, as the measuring guide on /custom-leather-jackets names them
// (components/home/measure-guide.tsx). In inches.
export const MEASUREMENTS = ["Chest", "Shoulder", "Arm length", "Collar", "Jacket length", "Armhole"] as const;

// Anything beyond those ("Waist 32, bicep 14") is one open line, kept beside them.
export const OTHER_MEASUREMENTS = "Other";

export const missingMeasurements = (measurements: Record<string, string>) => MEASUREMENTS.filter((name) => !measurements[name]?.trim());

// Where a jacket is. Once its order has gone out or ended, the order says so.
export function customStatus(jacket: { status: CustomStatus }, order: { status: string } | null): CustomStatus {
  if (order?.status === "delivered") return "delivered";
  if (order?.status === "cancelled" || order?.status === "refused") return "closed";
  if (order?.status === "shipped") return "ready";
  return jacket.status;
}

// Not ready to send: still an enquiry, or with the maker.
export const stillMaking = (jacket: { status: CustomStatus } | null | undefined) => jacket?.status === "enquiry" || jacket?.status === "making";

// What a custom jacket earns: the price less what it cost and the courier. One that's closed earns
// what was kept of the payments instead.
export function customProfit({ price, cost, paid, courier = 0, closed }: { price: number; cost: number; paid: number; courier?: number; closed: boolean }) {
  return (closed ? paid : price) - cost - courier;
}
