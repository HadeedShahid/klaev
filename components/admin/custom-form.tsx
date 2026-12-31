"use client";

import { Paperclip, Plus } from "lucide-react";
import { startTransition, useActionState, useId, useRef, useState, useTransition } from "react";

import type { ActionState } from "@/app/actions/admin";
import { addCustomNote, finishCustomPicture, saveCustomAction, startCustomPicture, uploadCustomPicture } from "@/app/actions/custom";
import { Field } from "@/components/admin/field";
import { BusyLabel } from "@/components/ui/busy-label";
import { Button } from "@/components/ui/button";
import { customProfit } from "@/lib/custom-jacket";
import { formatPKR } from "@/lib/money";
import { photoCopy } from "@/lib/photo-copies";
import { sendReceipt } from "@/lib/send-receipt";
import { quietPill } from "@/lib/styles";
import { cn } from "@/lib/utils";

// The fields sit across the page's cards and join this form by its id.
export const CUSTOM_FORM = "custom-jacket";

function Feedback({ state, className }: { state: ActionState; className?: string }) {
  if (!state) return null;
  const error = "error" in state;
  return (
    <p role={error ? "alert" : "status"} className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground", className)}>
      {error ? state.error : state.done}
    </p>
  );
}

// One Save for the whole page, always in reach at the foot of the screen. It posts by hand rather
// than through the form's action, because React empties a form back to its saved values after an
// action, and a refused figure would take the notes just typed with it.
export function CustomSave({ id, status, ordered }: { id: number; status: string; ordered: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveCustomAction, null);
  const form = useRef<HTMLFormElement>(null);
  const [intent, setIntent] = useState<"save" | "order">("save");
  function submit(next: "save" | "order") {
    if (pending || !form.current) return;
    const data = new FormData(form.current);
    data.set("intent", next);
    setIntent(next);
    startTransition(() => action(data));
  }
  return (
    <div className="sticky bottom-0 z-20 mt-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2 border-t border-hairline bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:rounded-b-xl md:px-6">
      <form
        id={CUSTOM_FORM}
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          submit("save");
        }}
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="statusWas" value={status} />
      </form>
      <Feedback state={pending ? null : state} className="mr-auto max-sm:w-full" />
      {ordered ? null : (
        <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} aria-busy={pending && intent === "order"} onClick={() => submit("order")}>
          <BusyLabel busy={pending && intent === "order"} busyText="Making it">Make it an order</BusyLabel>
        </Button>
      )}
      <Button type="submit" form={CUSTOM_FORM} className="h-10 px-5" disabled={pending} aria-busy={pending && intent === "save"}>
        <BusyLabel busy={pending && intent === "save"} busyText="Saving">Save</BusyLabel>
      </Button>
    </div>
  );
}

const typed = (value: string) => Number(value.replace(/[,\s]/g, "")) || 0;

// The price and the cost, with what's owed and what it earns worked out as they're typed.
export function CustomMoney({ price, cost, paid, courierFee, closed }: { price: number | null; cost: number | null; paid: number; courierFee: number | null; closed: boolean }) {
  const [typedPrice, setPrice] = useState(String(price ?? ""));
  const [typedCost, setCost] = useState(String(cost ?? ""));
  const priced = typedPrice.trim() !== "";
  const costed = typedCost.trim() !== "";
  const profit = customProfit({ price: typed(typedPrice), cost: typed(typedCost), paid, courier: courierFee ?? 0, closed });
  const rows: { term: string; value: string; strong?: boolean; muted?: boolean }[] = [
    { term: closed ? "Kept" : "Paid so far", value: formatPKR(paid) },
    ...(closed ? [] : [{ term: "Still owed", value: priced ? formatPKR(Math.max(0, typed(typedPrice) - paid)) : "Add the price", muted: !priced }]),
    ...(courierFee ? [{ term: "Courier charge", value: `−${formatPKR(courierFee)}` }] : []),
    { term: "Profit", value: !costed ? "Add the cost" : !priced && !closed ? "Add the price" : formatPKR(profit), strong: costed && (priced || closed), muted: !costed || (!priced && !closed) },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field id="custom-price" form={CUSTOM_FORM} name="price" label="Price" placeholder="PKR" inputMode="numeric" autoComplete="off" value={typedPrice} onChange={(event) => setPrice(event.target.value)} />
        <Field id="custom-cost" form={CUSTOM_FORM} name="cost" label="What it cost" placeholder="PKR" inputMode="numeric" autoComplete="off" value={typedCost} onChange={(event) => setCost(event.target.value)} />
      </div>
      <dl aria-label="Money" className="divide-y divide-hairline text-sm">
        {rows.map((row) => (
          <div key={row.term} className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-muted-foreground">{row.term}</dt>
            <dd className={cn("tabular-nums", row.strong && "font-semibold", row.muted && "text-muted-foreground")}>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// Wide enough to read a zip's teeth or a measuring tape when opened full size.
const PICTURE_WIDTH = 1800;

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

// Adds pictures and PDFs, one at a time, or an empty line for a spec without one. What's typed elsewhere on the
// page stays as it is meanwhile.
export function AddDetails({ id }: { id: number }) {
  const [state, setState] = useState<ActionState>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const input = useId();

  async function upload(files: File[]) {
    setState(null);
    let result: ActionState = null;
    for (const [index, file] of files.entries()) {
      setProgress(files.length > 1 ? `Uploading ${index + 1} of ${files.length}` : "Uploading");
      const pdf = isPdf(file);
      const picture = pdf ? file : await photoCopy(file, PICTURE_WIDTH).catch(() => null);
      if (!picture) {
        result = { error: `${file.name} couldn't be read. Use a PDF, or a JPEG, PNG, WebP or HEIC photo.` };
        break;
      }
      const form = new FormData();
      form.set("picture", picture);
      form.set("pdf", pdf ? "yes" : "");
      result = await sendReceipt<ActionState>(picture, {
        start: () => startCustomPicture(id, picture.size, pdf),
        finish: (key) => finishCustomPicture(id, key, pdf ? file.name : ""),
        throughStore: () => uploadCustomPicture(id, form),
        failed: (message) => ({ error: message.replace(", or send the screenshot on WhatsApp", "") }),
      });
      if (result && "error" in result) break;
      if (files.length > 1) result = { done: `${index + 1} files added.` };
    }
    setProgress(null);
    setState(result);
  }

  const busy = progress !== null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        id={input}
        type="file"
        accept="image/*,application/pdf"
        multiple
        disabled={busy}
        className="peer sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) void upload(files);
        }}
      />
      <label htmlFor={input} aria-busy={busy} className={cn(quietPill, "cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring", busy && "pointer-events-none")}>
        <BusyLabel busy={busy} busyText={progress ?? "Uploading"}>
          <Paperclip className="size-4" strokeWidth={1.8} aria-hidden />
          Add pictures or PDFs
        </BusyLabel>
      </label>
      <button
        type="button"
        disabled={adding}
        aria-busy={adding}
        className={quietPill}
        onClick={() =>
          startAdding(async () => {
            const result = await addCustomNote(id);
            setState(result && "error" in result ? result : null);
          })
        }
      >
        <BusyLabel busy={adding} busyText="Adding">
          <Plus className="size-4" strokeWidth={1.8} aria-hidden />
          Add a note
        </BusyLabel>
      </button>
      <Feedback state={state} />
    </div>
  );
}
