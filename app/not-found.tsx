import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-16">
      <h1 className="font-serif text-4xl font-semibold">That page is not here</h1>
      <p className="mt-3 text-muted">The link may be old. Head back to the start.</p>
      <Link className="mt-6 inline-flex min-h-12 items-center rounded-full bg-teal px-5 font-semibold text-white" href="/">
        Lab Lifeline home
      </Link>
    </main>
  );
}
