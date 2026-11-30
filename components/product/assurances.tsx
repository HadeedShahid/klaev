import { Repeat2, Truck } from "lucide-react";

import { STORE } from "@/lib/store";

// Delivery and exchanges under the payment options. Questions go to WhatsApp from the purchase panel.
export function Assurances() {
  return (
    <ul className="flex flex-col gap-3 text-sm">
      <li className="flex gap-3">
        <Truck className="mt-0.5 size-4.5 shrink-0" strokeWidth={1.6} aria-hidden />
        <span>Delivered to any city in Pakistan, usually in {STORE.deliveryDays} days.</span>
      </li>
      <li className="flex gap-3">
        <Repeat2 className="mt-0.5 size-4.5 shrink-0" strokeWidth={1.6} aria-hidden />
        <span>
          Size exchanges within {STORE.exchangeDays} days of delivery. Unworn, tags on. You cover delivery both
          ways. No refunds.
        </span>
      </li>
    </ul>
  );
}
