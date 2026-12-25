import { describe, expect, it } from "vitest";
import { formatCoachText } from "@/lib/format";
import { THEME_BOOT_SCRIPT, THEME_STORAGE_KEY, isThemeName } from "@/lib/theme";

describe("coach text display", () => {
  it("restores a missing space before a relative path", () => {
    expect(formatCoachText("Check the file permissions for./deploy.sh.")).toBe(
      "Check the file permissions for ./deploy.sh.",
    );
    expect(formatCoachText("The file is ./deploy.sh.")).toBe("The file is ./deploy.sh.");
  });

  it("leaves sockets and URLs alone", () => {
    expect(formatCoachText("unix:///var/run/docker.sock")).toBe("unix:///var/run/docker.sock");
    expect(formatCoachText("https://example.com/lab")).toBe("https://example.com/lab");
  });
});

describe("theme boot script", () => {
  it("reads the stored choice, then the system preference", () => {
    expect(THEME_STORAGE_KEY).toBe("lab-lifeline-theme");
    expect(THEME_BOOT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_BOOT_SCRIPT).toContain("prefers-color-scheme: dark");
    expect(THEME_BOOT_SCRIPT).toContain("data-theme");
    expect(THEME_BOOT_SCRIPT).toContain("colorScheme");
    expect(THEME_BOOT_SCRIPT).not.toContain("</");
  });

  it("accepts only light or dark", () => {
    expect(isThemeName("light")).toBe(true);
    expect(isThemeName("dark")).toBe(true);
    expect(isThemeName("system")).toBe(false);
  });
});
