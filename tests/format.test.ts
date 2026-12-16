import { describe, expect, it } from "vitest";
import { formatWhen, localTimeScript } from "@/lib/format";

const EASTERN_AFTERNOON = "2026-12-16T19:27:00.000Z";

describe("local timestamps", () => {
  it("shows 2:27 PM Eastern as 7:27 PM only when the zone is UTC", () => {
    expect(formatWhen(EASTERN_AFTERNOON, "America/New_York")).toBe("Dec 16, 2:27 PM");
    expect(formatWhen(EASTERN_AFTERNOON, "UTC")).toBe("Dec 16, 7:27 PM");
    expect(formatWhen(EASTERN_AFTERNOON, "America/Los_Angeles")).toBe("Dec 16, 11:27 AM");
  });

  it("follows the runtime zone when the caller does not pass one", () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(formatWhen(EASTERN_AFTERNOON)).toBe(formatWhen(EASTERN_AFTERNOON, zone));
  });

  it("leaves a bad value untouched", () => {
    expect(formatWhen("not-a-time")).toBe("not-a-time");
  });

  it("formats a Postgres offset timestamp in the viewer's zone", () => {
    const iso = "2026-12-16T20:01:31.182664+00:00";
    expect(formatWhen(iso, "America/New_York")).toBe("Dec 16, 3:01 PM");
    expect(formatWhen(iso, "UTC")).toBe("Dec 16, 8:01 PM");
    const script = localTimeScript("time-1", iso);
    expect(script).toContain(iso);
    expect(script).toContain("Intl.DateTimeFormat");
  });

  it("builds a viewer-zone script and refuses to embed an unsafe value", () => {
    const script = localTimeScript("time-1", EASTERN_AFTERNOON);
    expect(script).toContain("Intl.DateTimeFormat");
    expect(script).toContain(EASTERN_AFTERNOON);
    expect(script).not.toContain("timeZone");
    expect(script).not.toContain("UTC");
    expect(script).not.toContain("</");
    expect(localTimeScript("time-1", '2026-12-16T19:27:00.000Z";alert(1)//')).toBeNull();
  });
});
