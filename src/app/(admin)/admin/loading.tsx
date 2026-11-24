export default function AdminLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 w-48 rounded-md bg-[var(--muted)]" />
        <div className="h-4 w-96 rounded-md bg-[var(--muted)]" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-2"
          >
            <div className="h-4 w-24 rounded bg-[var(--muted)]" />
            <div className="h-7 w-16 rounded bg-[var(--muted)]" />
            <div className="h-3 w-32 rounded bg-[var(--muted)]" />
          </div>
        ))}
      </div>

      <div className="h-64 rounded-xl border border-[var(--border)] bg-[var(--card)]" />
    </div>
  );
}
