export default function EmployeeLoading() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-4 w-32 rounded bg-[var(--muted)]" />
        <div className="h-8 w-44 rounded bg-[var(--muted)]" />
        <div className="h-4 w-40 rounded bg-[var(--muted)]" />
      </div>

      <div className="h-72 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
        <div className="h-5 w-32 rounded bg-[var(--muted)]" />
        <div className="h-10 w-full rounded-lg bg-[var(--muted)]" />
        <div className="h-24 w-full rounded-lg bg-[var(--muted)]" />
      </div>
    </div>
  );
}
