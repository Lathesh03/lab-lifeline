export function DemoButtons({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "flex flex-wrap gap-3" : "grid gap-3 sm:grid-cols-2"}>
      <form action="/api/auth/demo" method="post">
        <input type="hidden" name="role" value="learner" />
        <button
          className="min-h-12 w-full rounded-full bg-teal px-5 py-3 text-base font-semibold text-white hover:bg-teal-dark"
          type="submit"
        >
          Learner demo
        </button>
      </form>
      <form action="/api/auth/demo" method="post">
        <input type="hidden" name="role" value="instructor" />
        <button
          className="min-h-12 w-full rounded-full border border-teal bg-card px-5 py-3 text-base font-semibold text-teal-dark hover:bg-paper"
          type="submit"
        >
          Instructor demo
        </button>
      </form>
    </div>
  );
}
