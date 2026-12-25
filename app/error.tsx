"use client";

import { ThemeToggle } from "@/components/theme-toggle";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <p className="font-serif text-2xl font-semibold tracking-tight">Lab Lifeline</p>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-xl px-4 py-16">
        <h1 className="font-serif text-4xl font-semibold">Something went wrong</h1>
        <p className="mt-3 leading-relaxed text-muted">This page hit a problem. Your lab text was not sent anywhere new.</p>
        <button className="btn-primary mt-6 px-5" type="button" onClick={reset}>
          Try again
        </button>
      </main>
    </>
  );
}
