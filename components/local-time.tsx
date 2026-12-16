"use client";

import { useId } from "react";
import { InlineScript } from "@/components/inline-script";
import { formatWhen, localTimeScript } from "@/lib/format";

/**
 * Server HTML is formatted in the server zone. An inline script replaces it in
 * the viewer's zone before paint, and suppressHydrationWarning keeps that text.
 * On client navigations the script does not run; this component formats locally.
 */
export function LocalTime({ iso }: { iso: string }) {
  const id = useId();
  const script = localTimeScript(id, iso);
  return (
    <>
      <time id={id} dateTime={iso} suppressHydrationWarning>
        {formatWhen(iso)}
      </time>
      {script ? <InlineScript html={script} /> : null}
    </>
  );
}
