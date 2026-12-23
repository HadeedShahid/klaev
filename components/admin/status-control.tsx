"use client";

import { Check, ChevronDown } from "lucide-react";
import { startTransition, useActionState, useId, useState } from "react";

import { updateOrder, type ActionState } from "@/app/actions/admin";
import { BusyLabel } from "@/components/ui/busy-label";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { todayInKarachi } from "@/lib/admin/format";
import { formatPKR } from "@/lib/money";
import { adminField } from "@/lib/styles";
import { cn } from "@/lib/utils";

type DialogKind = "ship" | "payout" | "advance" | "received" | "cancel" | "refuse" | "method" | "pickup";
type Step = { label: string; intent?: string; dialog?: DialogKind; value?: string };

// Where the parcel is, as the courier's tracking shows it. Booked is set on shipping.
const COURIER_STEPS: { value: string; label: string }[] = [
  { value: "booked", label: "Booked" },
  { value: "in_transit", label: "In transit" },
  { value: "out_for_delivery", label: "Out for delivery" },
  { value: "attempted", label: "Delivery attempted" },
  { value: "returning", label: "Coming back" },
];

export type StatusControlProps = {
  number: number;
  name: string;
  status: string;
  courierStatus: string | null;
  cod: boolean;
  paidOut: boolean;
  advance: number;
  owedToConfirm: number;
  collected: number;
  courierCharge: number;
  codTaxPercent: number;
  // How it could be paid instead, worked out on the server as the change will make it (paymentSwitch,
  // switchedPayment); null once it ships.
  switchTo: { method: "cod" | "bank_transfer"; fromTotal: number; total: number; deliveryFee: number; advance: number; paid: number } | null;
  // Collected at the office instead (markPickedUp): the order's money as it stands, the delivery fee
  // only for cash on delivery, where it can come off. Null once it's delivered, cancelled or refused.
  pickup: { total: number; deliveryFee: number; paid: number } | null;
  // A custom jacket's order has no stock to put back, and may ship with some of it still unpaid.
  custom?: boolean;
  stillDue?: number;
};

const METHOD_NAMES = { cod: "cash on delivery", bank_transfer: "bank transfer" } as const;

// Every step for this order's state: the next one first, then the rest, then the ways out. The
// COD advance can change at every step until the courier pays out. An order past confirmation
// whose advance isn't in yet (one brought over from Shopify) has recording it as its next step.
function steps(props: StatusControlProps): { next: Step[]; other: Step[]; exits: Step[] } {
  const listed = stepsFor(props);
  const missing = props.cod && !props.paidOut && props.status !== "pending" && props.owedToConfirm > 0;
  return missing ? { ...listed, next: [{ label: `Record the advance, ${formatPKR(props.owedToConfirm)}`, dialog: "received" }, ...listed.next] } : listed;
}

function stepsFor({ status, cod, paidOut, owedToConfirm, collected, switchTo, pickup }: StatusControlProps): { next: Step[]; other: Step[]; exits: Step[] } {
  const cancel: Step = { label: "Cancel order", dialog: "cancel" };
  // Until it ships, how it's paid can change too; until it's delivered, it can be collected at the office.
  const method: Step[] = switchTo ? [{ label: `Change to ${METHOD_NAMES[switchTo.method]}`, dialog: "method" }] : [];
  const office: Step[] = pickup ? [{ label: "Picked up at the office", dialog: "pickup" }] : [];
  const advance: Step[] = [...(cod && !paidOut ? [{ label: "Change the advance", dialog: "advance" as const }] : []), ...method, ...office];
  switch (status) {
    case "pending":
      return {
        next: [{ label: owedToConfirm > 0 ? `Confirm, ${formatPKR(owedToConfirm)} received` : "Confirm", intent: "confirm" }],
        other: advance,
        exits: [cancel],
      };
    case "confirmed":
      return { next: [{ label: "Mark packed", intent: "pack" }], other: [{ label: "Mark shipped", dialog: "ship" }, ...advance], exits: [cancel] };
    case "packed":
      return { next: [{ label: "Mark shipped", dialog: "ship" }], other: advance, exits: [cancel] };
    case "shipped":
      return {
        next: [{ label: cod && collected > 0 ? `Mark delivered, ${formatPKR(collected)} collected` : "Mark delivered", intent: "deliver" }],
        other: advance,
        exits: [{ label: "Refused at the door", dialog: "refuse" }],
      };
    case "delivered":
      return cod && !paidOut ? { next: [{ label: "Record the courier's payout", dialog: "payout" }], other: advance, exits: [] } : { next: [], other: [], exits: [] };
    default:
      return { next: [], other: [], exits: [] };
  }
}

// The one control that moves an order on. Steps that need nothing more happen on the spot; the
// rest open a dialog. What happened, or what's wrong, is said beside it.
export function StatusControl(props: StatusControlProps) {
  const { number, name, status, courierStatus, cod, advance, owedToConfirm, collected, courierCharge, codTaxPercent, switchTo, pickup, custom = false, stillDue = 0 } = props;
  const [state, action, pending] = useActionState<ActionState, FormData>(updateOrder, null);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [seen, setSeen] = useState(state);
  // The payout starts from what the courier should pay, worked out from the order as it is when the dialog opens.
  const expected = () => String(collected - Math.round((collected * codTaxPercent) / 100));
  const [payout, setPayout] = useState(expected);
  const id = useId();
  // A dialog closes once its step went through.
  if (state !== seen) {
    setSeen(state);
    if (state && "done" in state) setDialog(null);
  }

  const { next, other, exits } = steps(props);
  // The pickup's figures follow its tick box: the delivery fee comes off unless it's unticked.
  const [waive, setWaive] = useState(true);
  const pickupTotal = pickup ? pickup.total - (waive ? pickup.deliveryFee : 0) : 0;
  const pickupOwed = pickup ? pickupTotal - pickup.paid : 0;
  const run = (step: Step) => {
    if (step.dialog === "payout") setPayout(expected());
    if (step.dialog === "pickup") setWaive(true);
    if (step.dialog) return setDialog(step.dialog);
    const form = new FormData();
    form.set("number", String(number));
    form.set("intent", step.intent ?? "");
    if (step.value) form.set("courierStatus", step.value);
    startTransition(() => action(form));
  };
  const kept = collected - (Number(payout.replace(/[,\s]/g, "")) || 0);

  const hidden = (intent: string) => (
    <>
      <input type="hidden" name="number" value={number} />
      <input type="hidden" name="intent" value={intent} />
    </>
  );
  const error = dialog && state && "error" in state ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null;
  const footer = (yes: string, dismiss = "Not now") => (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={() => setDialog(null)}>
        {dismiss}
      </Button>
      <Button type="submit" disabled={pending} aria-busy={pending}>
        <BusyLabel busy={pending} busyText="Saving">{yes}</BusyLabel>
      </Button>
    </DialogFooter>
  );

  return (
    <div className="flex items-center gap-3">
      {state && !dialog ? (
        <p role={"error" in state ? "alert" : "status"} className={cn("text-sm", "error" in state ? "text-destructive" : "text-muted-foreground")}>
          {"error" in state ? state.error : state.done}
        </p>
      ) : null}
      {next.length + other.length + exits.length === 0 ? (
        <Button variant="outline" disabled>
          Nothing left to do
        </Button>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button disabled={pending} aria-busy={pending} />}>
            <BusyLabel busy={pending} busyText="Saving">Update status</BusyLabel>
            <ChevronDown data-icon="inline-end" strokeWidth={1.8} aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-64">
            {next.length > 0 ? (
              <DropdownMenuGroup>
                <DropdownMenuLabel>Next step</DropdownMenuLabel>
                {next.map((step) => (
                  <DropdownMenuItem key={step.label} onClick={() => run(step)} className="font-medium">
                    {step.label}
                    {step.dialog ? "…" : ""}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ) : null}
            {status === "shipped" ? (
              <DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Where the parcel is</DropdownMenuLabel>
                {COURIER_STEPS.map((step) => (
                  <DropdownMenuItem
                    key={step.value}
                    disabled={step.value === courierStatus}
                    onClick={() => run({ label: step.label, intent: "courier", value: step.value })}
                  >
                    {step.label}
                    {step.value === courierStatus ? <Check className="ml-auto" strokeWidth={2} aria-label="Now" /> : null}
                  </DropdownMenuItem>
                ))}
                {other.length > 0 ? <DropdownMenuSeparator /> : null}
              </DropdownMenuGroup>
            ) : null}
            {other.map((step) => (
              <DropdownMenuItem key={step.label} onClick={() => run(step)}>
                {step.label}
                {step.dialog ? "…" : ""}
              </DropdownMenuItem>
            ))}
            {exits.length > 0 ? <DropdownMenuSeparator /> : null}
            {exits.map((step) => (
              <DropdownMenuItem key={step.label} onClick={() => run(step)}>
                {step.label}…
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <Dialog open={dialog === "ship"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form action={action} className="flex flex-col gap-4">
            {hidden("ship")}
            <DialogHeader>
              <DialogTitle>Ship #{number}</DialogTitle>
              <DialogDescription>Book the parcel, then add its tracking number and what the courier charged upfront.</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-[1fr_8rem] gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-tracking`} className="text-sm font-medium">
                  Tracking number
                </label>
                <input id={`${id}-tracking`} name="trackingNumber" required autoComplete="off" autoFocus className={adminField} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-charge`} className="text-sm font-medium">
                  Courier charge
                </label>
                <input id={`${id}-charge`} name="courierFee" inputMode="numeric" defaultValue={courierCharge} className={cn(adminField, "tabular-nums")} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {cod ? "COD parcels carry delivery and cash handling." : "Prepaid parcels carry delivery only."} The charge starts from your default in Settings.
            </p>
            {stillDue > 0 ? <p className="text-sm font-medium text-tone-amber">{formatPKR(stillDue)} is still owed, and the rider won&apos;t collect it.</p> : null}
            {error}
            {footer("Mark shipped")}
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "payout"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form action={action} className="flex flex-col gap-4">
            {hidden("payout")}
            <DialogHeader>
              <DialogTitle>Courier payout for #{number}</DialogTitle>
              <DialogDescription>
                The rider collected {formatPKR(collected)}. The courier pays it out less {codTaxPercent}% tax.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-payout`} className="text-sm font-medium">
                Amount paid out
              </label>
              <input
                id={`${id}-payout`}
                name="amount"
                inputMode="numeric"
                value={payout}
                onChange={(event) => setPayout(event.target.value)}
                autoFocus
                className={cn(adminField, "tabular-nums")}
              />
              <p className="text-xs text-muted-foreground tabular-nums">
                {kept >= 0 ? `The courier kept ${formatPKR(kept)}, recorded as tax.` : "That's more than the rider collected."}
              </p>
            </div>
            {error}
            {footer("Record payout")}
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "advance"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form action={action} className="flex flex-col gap-4">
            {hidden("advance")}
            <DialogHeader>
              <DialogTitle>Advance for #{number}</DialogTitle>
              <DialogDescription>
                What {name.split(/\s+/)[0]} sends to confirm; the rider collects the rest. If the advance is already recorded as received,
                that payment changes with it.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-advance`} className="text-sm font-medium">
                Advance
              </label>
              <input id={`${id}-advance`} name="advance" inputMode="numeric" defaultValue={advance} autoFocus className={cn(adminField, "tabular-nums")} />
            </div>
            {error}
            {footer("Save")}
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "received"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form action={action} className="flex flex-col gap-4">
            {hidden("advance_received")}
            <DialogHeader>
              <DialogTitle>Advance for #{number}</DialogTitle>
              <DialogDescription>
                What {name.split(/\s+/)[0]} sent before delivery. Once it&apos;s in, the rider collects {formatPKR(Math.max(0, collected - owedToConfirm))}.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-[8rem_1fr] gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-received-amount`} className="text-sm font-medium">
                  Amount
                </label>
                <input
                  id={`${id}-received-amount`}
                  name="amount"
                  inputMode="numeric"
                  defaultValue={owedToConfirm}
                  autoFocus
                  className={cn(adminField, "tabular-nums")}
                />
              </div>
              {/* A date input won't shrink below its own width on a narrow phone unless told to. */}
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor={`${id}-received-on`} className="text-sm font-medium">
                  Received
                </label>
                <input id={`${id}-received-on`} name="receivedAt" type="date" defaultValue={todayInKarachi()} required className={cn(adminField, "min-w-0 tabular-nums")} />
              </div>
            </div>
            {error}
            {footer("Record advance")}
          </form>
        </DialogContent>
      </Dialog>

      {switchTo ? (
        <Dialog open={dialog === "method"} onOpenChange={(open) => !open && setDialog(null)}>
          <DialogContent>
            <form action={action} className="flex flex-col gap-4">
              {hidden("payment_method")}
              <input type="hidden" name="method" value={switchTo.method} />
              <DialogHeader>
                <DialogTitle>
                  Change #{number} to {METHOD_NAMES[switchTo.method]}?
                </DialogTitle>
                <DialogDescription>
                  {switchTo.method === "cod"
                    ? "It becomes what checkout makes a cash on delivery order: the delivery fee, and an advance to confirm."
                    : "It becomes what checkout makes a bank transfer order: free delivery, the whole amount by transfer."}{" "}
                  Payments already recorded stay.
                </DialogDescription>
              </DialogHeader>
              <dl className="divide-y divide-hairline text-sm tabular-nums">
                <Figure term="Total" value={switchTo.fromTotal === switchTo.total ? formatPKR(switchTo.total) : `${formatPKR(switchTo.fromTotal)} → ${formatPKR(switchTo.total)}`} />
                <Figure term="Delivery" value={switchTo.deliveryFee > 0 ? formatPKR(switchTo.deliveryFee) : "Free"} />
                {switchTo.paid > 0 ? <Figure term="Paid so far" value={formatPKR(switchTo.paid)} /> : null}
                {switchTo.method === "cod" ? (
                  <>
                    {switchTo.advance > switchTo.paid ? <Figure term="Advance to confirm" value={formatPKR(switchTo.advance)} /> : null}
                    <Figure term="Collected at the door" value={formatPKR(switchTo.total - switchTo.advance)} />
                  </>
                ) : (
                  <Figure term={switchTo.paid > 0 ? "Still due by transfer" : "To confirm"} value={formatPKR(switchTo.total - switchTo.paid)} />
                )}
              </dl>
              <p className="text-xs text-muted-foreground">
                Their order page shows it straight away, but they aren&apos;t emailed: let them know on WhatsApp.
                {status === "packed" ? " Print the box label again; the one on the box has the old amount." : ""}
              </p>
              {error}
              {footer(`Change to ${METHOD_NAMES[switchTo.method]}`, `Keep ${METHOD_NAMES[switchTo.method === "cod" ? "bank_transfer" : "cod"]}`)}
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {pickup ? (
        <Dialog open={dialog === "pickup"} onOpenChange={(open) => !open && setDialog(null)}>
          <DialogContent>
            <form action={action} className="flex flex-col gap-4">
              {hidden("pickup")}
              <DialogHeader>
                <DialogTitle>Was #{number} picked up at the office?</DialogTitle>
                <DialogDescription>
                  {status === "shipped"
                    ? "It was marked shipped: this takes off its tracking number and courier charge. Only for a parcel that never went to the courier."
                    : "Handed over in person, it's delivered now, with no courier charge and no shipping email."}
                </DialogDescription>
              </DialogHeader>
              {pickup.deliveryFee > 0 ? (
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input name="waiveDeliveryFee" type="checkbox" checked={waive} onChange={(event) => setWaive(event.target.checked)} className="size-4 accent-foreground" />
                  Take off the {formatPKR(pickup.deliveryFee)} delivery fee
                </label>
              ) : null}
              <dl className="divide-y divide-hairline text-sm tabular-nums">
                <Figure term="Total" value={pickupTotal === pickup.total ? formatPKR(pickupTotal) : `${formatPKR(pickup.total)} → ${formatPKR(pickupTotal)}`} />
                <Figure term="Paid so far" value={formatPKR(pickup.paid)} />
                <Figure term={pickupOwed > 0 ? "Paid at the office" : "Still owed"} value={pickupOwed < 0 ? `${formatPKR(-pickupOwed)} too much` : formatPKR(Math.max(pickupOwed, 0))} />
              </dl>
              {pickupOwed > 0 ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-medium">How they paid it</legend>
                  <div className="flex gap-4 text-sm">
                    {(["cash", "bank_transfer"] as const).map((method) => (
                      <label key={method} className="flex min-h-11 items-center gap-2">
                        <input type="radio" name="paidBy" value={method} required defaultChecked={method === "cash"} className="size-4 accent-foreground" />
                        {method === "cash" ? "Cash" : "Bank transfer"}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              {error}
              {footer("Yes, picked up")}
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      <Dialog open={dialog === "cancel" || dialog === "refuse"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form action={action} className="flex flex-col gap-4">
            {hidden(dialog === "refuse" ? "refuse" : "cancel")}
            {custom ? <input type="hidden" name="custom" value="1" /> : null}
            <DialogHeader>
              <DialogTitle>{dialog === "refuse" ? `Was #${number} refused at the door?` : `Cancel #${number}?`}</DialogTitle>
              <DialogDescription>
                {custom
                  ? "What they paid and what the jacket cost both stay in your profit. If you give money back, remove that payment on the jacket's page."
                  : dialog === "refuse"
                  ? "The parcel comes back, and its pieces go back into stock. The courier's charge stays a cost."
                  : "Its pieces go back into stock. Payments already recorded stay on the order."}
              </DialogDescription>
            </DialogHeader>
            {error}
            {footer(dialog === "refuse" ? "Yes, it was refused" : "Yes, cancel it", "Keep it")}
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// One line of the payment change's figures: what it is, and the amount at the right.
function Figure({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
