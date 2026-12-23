import type { CustomStatus } from "../custom-jacket";
import type { ReceiptKind } from "../db/schema";

import type { CourierStatus, OrderStatus } from "./orders";

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "To confirm",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refused: "Refused",
};

// Where a shipped parcel is. A shipped order's badge shows this instead of "Shipped".
export const COURIER_LABELS: Record<CourierStatus, string> = {
  booked: "Booked",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  attempted: "Delivery attempted",
  returning: "Coming back",
};

export const PAYMENT_LABELS: Record<string, string> = {
  cod: "Cash on delivery",
  bank_transfer: "Bank transfer",
  in_person: "In person",
  cash: "Cash",
};

export const STATE_LABELS = {
  paid: "Paid",
  with_courier: "With courier",
  advance: "Advance in",
  part: "Part paid",
  unpaid: "Unpaid",
} as const;

// The files kept on an order (RECEIPT_KINDS in lib/db/schema.ts), as the order page names them.
export const RECEIPT_LABELS: Record<ReceiptKind, string> = {
  payment: "Receipt",
  shipping: "Shipping receipt",
  voucher: "PostEx voucher",
  payout: "Payout screenshot",
};

// Where a custom jacket is, in the order the work happens.
export const CUSTOM_LABELS: Record<CustomStatus, string> = {
  enquiry: "Enquiry",
  making: "Being made",
  ready: "Ready",
  delivered: "Delivered",
  closed: "Closed",
};
