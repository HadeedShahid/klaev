"use client";

import { useActionState, useId, type HTMLInputTypeAttribute } from "react";

import type { ActionState } from "@/app/actions/admin";
import { BusyLabel } from "@/components/ui/busy-label";
import { Button } from "@/components/ui/button";
import { adminField } from "@/lib/styles";
import { cn } from "@/lib/utils";

export type SettingsField = {
  name: string;
  label: string;
  hint?: string;
  defaultValue?: string | number;
  type?: HTMLInputTypeAttribute;
  inputMode?: "numeric" | "decimal" | "text" | "url";
  autoComplete?: string;
  checked?: boolean;
};

// One settings card's fields, saved together. What happened is said beside the button. React empties a
// form once its action is done, so after an error it starts again from what was typed, passwords aside.
export function SettingsForm({
  action: serverAction,
  fields,
  submit = "Save",
  columns = 3,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  fields: SettingsField[];
  submit?: string;
  columns?: 2 | 3;
}) {
  const [{ result: state, typed }, action, pending] = useActionState<{ result: ActionState; typed: FormData | null }, FormData>(
    async (previous, form) => {
      const result = await serverAction(previous.result, form);
      return { result, typed: result && "error" in result ? form : null };
    },
    { result: null, typed: null },
  );
  const id = useId();
  return (
    <form action={action} className="flex flex-col gap-5">
      <div className={cn("grid gap-4", columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {fields.map((field) =>
          field.type === "checkbox" ? (
            <label key={field.name} className="flex min-h-10 items-center gap-2 text-sm font-medium sm:mt-[26px] sm:self-start">
              <input name={field.name} type="checkbox" defaultChecked={typed ? typed.has(field.name) : field.checked} className="size-4 accent-foreground" />
              {field.label}
            </label>
          ) : (
          <div key={field.name} className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-${field.name}`} className="text-sm font-medium">
              {field.label}
            </label>
            <input
              id={`${id}-${field.name}`}
              name={field.name}
              type={field.type ?? "text"}
              inputMode={field.inputMode}
              autoComplete={field.autoComplete ?? "off"}
              defaultValue={field.type === "password" ? undefined : (typed?.get(field.name)?.toString() ?? field.defaultValue)}
              className={cn(adminField, (field.inputMode === "numeric" || field.inputMode === "decimal") && "tabular-nums")}
            />
            {field.hint ? <p className="text-xs text-muted-foreground">{field.hint}</p> : null}
          </div>
          ),
        )}
      </div>
      <div className="flex items-center gap-3">
        {/* Several of these share the Settings page, so none takes the one black primary. */}
        <Button aria-busy={pending} type="submit" variant="outline" disabled={pending}>
          <BusyLabel busy={pending} busyText="Saving">{submit}</BusyLabel>
        </Button>
        {state ? (
          <p role={"error" in state ? "alert" : "status"} className={cn("text-sm", "error" in state ? "text-destructive" : "text-muted-foreground")}>
            {"error" in state ? state.error : state.done}
          </p>
        ) : null}
      </div>
    </form>
  );
}
