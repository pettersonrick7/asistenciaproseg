export default function ReportsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando reportes">
      <div className="h-10 w-64 animate-pulse rounded-lg bg-[var(--muted)]" />
      <div className="h-12 animate-pulse rounded-lg bg-[var(--muted)]" />
      <div className="h-80 animate-pulse rounded-lg bg-[var(--muted)]" />
    </div>
  );
}
