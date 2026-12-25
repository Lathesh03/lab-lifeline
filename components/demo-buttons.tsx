export function DemoButtons({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "flex flex-wrap gap-3" : "grid gap-3 sm:grid-cols-2"}>
      <form action="/api/auth/demo" method="post">
        <input type="hidden" name="role" value="learner" />
        <button className="btn-primary w-full px-5 py-3 text-base" type="submit">
          Learner demo
        </button>
      </form>
      <form action="/api/auth/demo" method="post">
        <input type="hidden" name="role" value="instructor" />
        <button className="btn-secondary w-full px-5 py-3 text-base" type="submit">
          Instructor demo
        </button>
      </form>
    </div>
  );
}
