"use client";

import { useId, useSyncExternalStore } from "react";
import { InlineScript } from "@/components/inline-script";
import { formatWhen, localTimeScript } from "@/lib/format";

function subscribe(): () => void {
  return () => {};
}

/**
 * Server HTML is UTC. Postgres timestamps look like 2026-12-16T20:01:31+00:00,
 * and an inline script rewrites those before paint.
 * useSyncExternalStore then renders the viewer's zone after hydration, so the
 * UTC text does not stay if that script never runs. suppressHydrationWarning
 * keeps a script-corrected time from being replaced by the server snapshot.
 */
export function LocalTime({ iso }: { iso: string }) {
  const id = useId();
  const script = localTimeScript(id, iso);
  const label = useSyncExternalStore(
    subscribe,
    () => formatWhen(iso),
    () => formatWhen(iso, "UTC"),
  );

  return (
    <>
      <time id={id} dateTime={iso} suppressHydrationWarning>
        {label}
      </time>
      {script ? <InlineScript html={script} /> : null}
    </>
  );
}
