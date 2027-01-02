"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RemoveReportButton({
  reportId,
  onRemoved,
}: {
  reportId: string;
  onRemoved?: (reportId: string) => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setError(null);
    setPending(true);
    try {
      const response = await fetch(`/api/reports/${reportId}`, { method: "DELETE" });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "That report could not be removed.");
        return;
      }
      onRemoved?.(reportId);
      router.refresh();
    } catch {
      setError("That report could not be removed.");
    } finally {
      setPending(false);
      setConfirming(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {confirming ? (
        <>
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={remove} disabled={pending}>
            {pending ? "Removing…" : "Confirm remove"}
          </button>
          <button
            type="button"
            className="btn-ghost px-3 py-2 text-sm"
            onClick={() => setConfirming(false)}
            disabled={pending}
          >
            Cancel
          </button>
        </>
      ) : (
        <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => setConfirming(true)}>
          Remove
        </button>
      )}
      {error ? (
        <p className="text-sm font-semibold" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
