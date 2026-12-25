import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

export default function NotFound() {
  return (
    <>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/" className="font-serif text-2xl font-semibold tracking-tight text-ink">
            Lab Lifeline
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-xl px-4 py-16">
        <h1 className="font-serif text-4xl font-semibold">That page is not here</h1>
        <p className="mt-3 leading-relaxed text-muted">The link may be old. Head back to the start.</p>
        <Link className="btn-primary mt-6 px-5" href="/">
          Lab Lifeline home
        </Link>
      </main>
    </>
  );
}
