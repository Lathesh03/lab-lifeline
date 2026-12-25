"use client";

import { useLayoutEffect } from "react";
import { THEME_STORAGE_KEY, applyTheme, persistTheme, resolveTheme, type ThemeName } from "@/lib/theme";

function currentTheme(): ThemeName {
  const attr = document.documentElement.getAttribute("data-theme");
  return attr === "dark" ? "dark" : "light";
}

export function ThemeToggle() {
  useLayoutEffect(() => {
    const button = document.getElementById("theme-toggle");
    const syncButton = () => {
      if (!(button instanceof HTMLButtonElement)) return;
      const dark = currentTheme() === "dark";
      button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      button.setAttribute("title", dark ? "Switch to light mode" : "Switch to dark mode");
    };

    applyTheme(resolveTheme());
    syncButton();

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      try {
        if (localStorage.getItem(THEME_STORAGE_KEY)) return;
      } catch {
        // Follow the system when storage is unavailable.
      }
      applyTheme(resolveTheme());
      syncButton();
    };
    media.addEventListener("change", onSystemChange);
    return () => media.removeEventListener("change", onSystemChange);
  }, []);

  function toggle() {
    const next: ThemeName = currentTheme() === "dark" ? "light" : "dark";
    persistTheme(next);
    const button = document.getElementById("theme-toggle");
    if (button instanceof HTMLButtonElement) {
      const dark = next === "dark";
      button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      button.setAttribute("title", dark ? "Switch to light mode" : "Switch to dark mode");
    }
  }

  return (
    <button
      id="theme-toggle"
      type="button"
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-line-strong bg-card text-ink hover:bg-hint"
      onClick={toggle}
      aria-label="Toggle color theme"
      title="Toggle light or dark mode"
      suppressHydrationWarning
    >
      <SunIcon />
      <MoonIcon />
    </button>
  );
}

function SunIcon() {
  return (
    <svg className="theme-icon-sun h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 3v2.2M12 18.8V21M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M3 12h2.2M18.8 12H21M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg className="theme-icon-moon h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M16.5 13.2A6.4 6.4 0 0 1 10.8 5 6.6 6.6 0 1 0 19 14.4a6.3 6.3 0 0 1-2.5-1.2Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
