"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-16">
      <h1 className="font-serif text-4xl font-semibold">Something went wrong</h1>
      <p className="mt-3 text-muted">This page hit a problem. Your lab text was not sent anywhere new.</p>
      <button className="mt-6 min-h-12 rounded-full bg-teal px-5 font-semibold text-white" type="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
