export default function SupervisorLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 w-48 rounded-md bg-[var(--muted)]" />
        <div className="h-4 w-72 rounded-md bg-[var(--muted)]" />
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-[var(--border)] last:border-0">
            <div className="space-y-1">
              <div className="h-4 w-40 rounded bg-[var(--muted)]" />
              <div className="h-3 w-24 rounded bg-[var(--muted)]" />
            </div>
            <div className="h-6 w-20 rounded-full bg-[var(--muted)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
