"use client";

import { useEffect } from "react";

import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";

// Shown in place of an admin page when something on it fails, most often a button pressed on a page
// opened before a deploy. It keeps the page header, which holds the menu button on a phone. A full
// reload brings the page up to date; what was pressed may not have gone through, so it says to check.
export default function AdminError({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <PageHeader title="This page needs a refresh" />
      <div className="flex max-w-xl flex-col items-start gap-4 p-4 md:p-6">
        <p className="text-sm text-muted-foreground">
          It may be out of date, or part of it didn&apos;t load. If you had just pressed something, check it went through once the page is back.
        </p>
        <Button type="button" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
      </div>
    </>
  );
}
