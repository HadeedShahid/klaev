import { ChevronLeft, FileText, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { customPaymentAction, deleteCustomAction, removeCustomDetailAction, removeCustomPaymentAction } from "@/app/actions/custom";
import { ActionDialog } from "@/components/admin/action-dialog";
import { BackLink } from "@/components/admin/back-link";
import { CustomBadge, StatusBadge } from "@/components/admin/badges";
import { AddDetails, CUSTOM_FORM, CustomMoney, CustomSave } from "@/components/admin/custom-form";
import { Field } from "@/components/admin/field";
import { CopyText } from "@/components/admin/order-forms";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/admin/auth";
import { getCustomJacket } from "@/lib/admin/custom";
import { dateTime, localPhone, todayInKarachi, whatsappTo } from "@/lib/admin/format";
import { CUSTOM_LABELS, PAYMENT_LABELS } from "@/lib/admin/labels";
import { MEASUREMENTS, missingMeasurements, OTHER_MEASUREMENTS } from "@/lib/custom-jacket";
import { getDb } from "@/lib/db";
import { CUSTOM_STATUSES } from "@/lib/db/schema";
import { siteOrigin } from "@/lib/email";
import { formatPKR } from "@/lib/money";
import { adminField, quietPill } from "@/lib/styles";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Custom jacket" };

const area = cn(adminField, "h-auto resize-y py-2 leading-normal");

// One custom jacket, filled in any order. Everything typed saves together with the Save at the foot;
// pictures and payments are added on the spot.
export default async function CustomJacketPage({ params }: PageProps<"/admin/custom/[id]">) {
  await requireAdmin();
  const id = Number((await params).id);
  const [jacket, request] = await Promise.all([getCustomJacket(await getDb(), id), headers()]);
  if (!jacket) notFound();
  const { order } = jacket;
  const missing = missingMeasurements(jacket.measurements);
  const reachable = jacket.phone?.startsWith("+") ? jacket.phone : null;
  const firstName = jacket.name?.split(/\s+/)[0];

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            <BackLink href="/admin/custom" className="flex items-center text-muted-foreground hover:text-foreground">
              <ChevronLeft className="size-4" strokeWidth={1.8} aria-hidden />
              Custom
            </BackLink>
            <span>{jacket.name ?? "No name yet"}</span>
            <CustomBadge status={jacket.status} />
          </span>
        }
      >
        {order ? (
          <Link href={`/admin/orders/${order.number}`} className={cn(quietPill, "h-9 tabular-nums")}>
            Order #{order.number}
            <StatusBadge status={order.status} courierStatus={order.courierStatus} />
          </Link>
        ) : null}
      </PageHeader>

      <div className="grid gap-4 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Jacket</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
                <Field id="custom-title" form={CUSTOM_FORM} name="title" label="What it is" placeholder="Black racing jacket" hint="The customer sees this on their order." defaultValue={jacket.title ?? ""} autoComplete="off" />
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="custom-status" className="text-sm font-medium">
                    Status
                  </label>
                  {/* Keyed, so a status the order moved on shows here rather than the one last picked. */}
                  <select key={jacket.status} id="custom-status" form={CUSTOM_FORM} name="status" defaultValue={jacket.status} className={adminField}>
                    {CUSTOM_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {CUSTOM_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="custom-notes" className="text-sm font-medium">
                  Notes
                </label>
                <textarea id="custom-notes" form={CUSTOM_FORM} name="notes" rows={5} defaultValue={jacket.notes ?? ""} placeholder="Leather, lining, what they asked for, what you promised. Only you see this." className={cn(area, "min-h-32")} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Measurements</CardTitle>
              <CardDescription>
                In inches.{" "}
                {missing.length === 0 ? "All six are in." : <span className="text-tone-amber">Still needed: {missing.length === MEASUREMENTS.length ? "all six" : missing.join(", ").toLowerCase()}.</span>}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {MEASUREMENTS.map((name) => (
                <Field
                  key={name}
                  id={`custom-measure-${name.toLowerCase().replace(/\s+/g, "-")}`}
                  form={CUSTOM_FORM}
                  name={`measure:${name}`}
                  label={name}
                  inputMode="decimal"
                  defaultValue={jacket.measurements[name] ?? ""}
                  autoComplete="off"
                />
              ))}
              <Field id="custom-size" form={CUSTOM_FORM} name="size" label="Usual size" placeholder="M" defaultValue={jacket.size ?? ""} autoComplete="off" />
              <Field
                id="custom-measure-other"
                form={CUSTOM_FORM}
                name={`measure:${OTHER_MEASUREMENTS}`}
                label="Anything else"
                placeholder="Waist 34, bicep 14"
                defaultValue={jacket.measurements[OTHER_MEASUREMENTS] ?? ""}
                autoComplete="off"
                className="sm:col-span-2"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pictures and specs</CardTitle>
              <CardDescription>Each with its own note: the zipper, the lining, a jacket they like, a specs PDF, the finished one.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {jacket.details.length > 0 ? (
                <ul className="grid gap-x-6 gap-y-4 xl:grid-cols-2">
                  {jacket.details.map((detail, index) => {
                    const kind = !detail.key ? "note" : detail.contentType === "application/pdf" ? "PDF" : "picture";
                    return (
                      <li key={detail.id} className="flex gap-3">
                        {kind === "PDF" ? (
                          <a href={`/admin/custom-pictures/${detail.id}`} target="_blank" rel="noreferrer" aria-label={`Open the PDF: ${detail.note ?? index + 1}`} className="flex aspect-4/5 w-28 shrink-0 flex-col items-center justify-center gap-2 self-start rounded-xl bg-muted text-sm font-medium transition-colors hover:bg-muted/70 sm:w-32">
                            <FileText className="size-7" strokeWidth={1.5} aria-hidden />
                            Open PDF
                          </a>
                        ) : detail.key ? (
                          <a href={`/admin/custom-pictures/${detail.id}`} target="_blank" rel="noreferrer" className="aspect-4/5 w-28 shrink-0 self-start overflow-hidden rounded-xl bg-muted sm:w-32">
                            {/* A private file behind the session, so next/image can't resize it. */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/admin/custom-pictures/${detail.id}`} alt={detail.note ? `Picture: ${detail.note}` : `Picture ${index + 1}, open full size`} loading="lazy" className="size-full object-cover transition-opacity hover:opacity-90" />
                          </a>
                        ) : null}
                        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                          <textarea
                            form={CUSTOM_FORM}
                            name={`detail:${detail.id}`}
                            rows={3}
                            defaultValue={detail.note ?? ""}
                            aria-label={detail.key ? `Note on ${kind} ${index + 1}` : `Note ${index + 1}`}
                            placeholder={kind === "PDF" ? "The full specs" : detail.key ? "This zipper, size 8" : "Silver zipper, size 8"}
                            className={cn(area, "min-h-20")}
                          />
                          <ActionDialog
                            action={removeCustomDetailAction}
                            label="Remove"
                            title={`Remove this ${kind}?`}
                            description={detail.key ? `The ${kind} and its note are deleted for good.` : "It's deleted for good."}
                            hidden={{ id, detailId: detail.id }}
                            submit="Remove it"
                            dismiss="Keep it"
                            variant="ghost"
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <AddDetails id={id} />
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Field id="custom-name" form={CUSTOM_FORM} name="name" label="Name" defaultValue={jacket.name ?? ""} autoComplete="off" />
              <Field id="custom-phone" form={CUSTOM_FORM} name="phone" label="Mobile number" inputMode="tel" defaultValue={jacket.phone ? localPhone(jacket.phone) : ""} autoComplete="off" />
              <Field id="custom-address" form={CUSTOM_FORM} name="address1" label="Address" defaultValue={jacket.address1 ?? ""} autoComplete="off" />
              <div className="grid grid-cols-2 gap-3">
                <Field id="custom-city" form={CUSTOM_FORM} name="city" label="City" defaultValue={jacket.city ?? ""} autoComplete="off" />
                <Field id="custom-email" form={CUSTOM_FORM} name="email" label="Email" type="email" defaultValue={jacket.email ?? ""} autoComplete="off" />
              </div>
              {reachable || order ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {reachable ? (
                    <a href={whatsappTo(reachable, `Assalam o Alaikum${firstName ? ` ${firstName}` : ""}, this is Klaev about your custom jacket.`)} target="_blank" rel="noreferrer" className={quietPill}>
                      <MessageCircle className="size-4" strokeWidth={1.8} aria-hidden />
                      WhatsApp {firstName ?? "them"}
                    </a>
                  ) : null}
                  {order ? <CopyText text={`${siteOrigin(request.get("host"))}/orders/${jacket.token}`} label="Copy their order link" /> : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Money</CardTitle>
              {order ? null : <CardDescription>It counts in your sales and profit once it&apos;s an order.</CardDescription>}
              <CardAction>
                <ActionDialog action={customPaymentAction} label="Record a payment" title="Record a payment" hidden={{ id }} submit="Record it">
                  <div className="grid grid-cols-2 gap-3">
                    <Field id="custom-payment-amount" name="amount" label="Amount" placeholder="PKR" inputMode="numeric" required autoComplete="off" />
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="custom-payment-method" className="text-sm font-medium">
                        How
                      </label>
                      <select id="custom-payment-method" name="method" defaultValue="bank_transfer" className={adminField}>
                        <option value="bank_transfer">Bank transfer</option>
                        <option value="cash">Cash</option>
                      </select>
                    </div>
                    <Field id="custom-payment-date" name="receivedAt" label="Received" type="date" defaultValue={todayInKarachi()} required />
                  </div>
                </ActionDialog>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <CustomMoney price={jacket.price} cost={jacket.cost} paid={jacket.paid} courierFee={order?.courierFee ?? null} closed={jacket.status === "closed"} />
              {jacket.payments.length > 0 ? (
                <ul aria-label="Payments" className="flex flex-col divide-y divide-hairline border-t border-hairline text-sm">
                  {jacket.payments.map((payment) => (
                    <li key={payment.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span>
                        <span className="text-muted-foreground tabular-nums">{dateTime(payment.receivedAt).split(",")[0]}</span> {PAYMENT_LABELS[payment.method]}
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <span className="font-medium tabular-nums">{formatPKR(payment.amount)}</span>
                        <ActionDialog
                          action={removeCustomPaymentAction}
                          label="Remove"
                          title={`Remove this ${formatPKR(payment.amount)} payment?`}
                          description="Use this for a payment recorded by mistake, or one you gave back."
                          hidden={{ id, paymentId: payment.id }}
                          submit="Remove it"
                          dismiss="Keep it"
                          variant="ghost"
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>

          {order ? null : (
            <div>
              <ActionDialog action={deleteCustomAction} label="Delete this jacket" title="Delete this jacket?" description="Its notes, pictures, PDFs and payments go for good. If they changed their mind, pick Closed instead." hidden={{ id }} submit="Delete it" dismiss="Keep it" variant="ghost" />
            </div>
          )}
        </div>
      </div>
      <CustomSave id={id} status={jacket.status} ordered={order !== null} />
    </>
  );
}
