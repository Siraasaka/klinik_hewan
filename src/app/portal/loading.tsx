// Kerangka saat data portal klien masih diambil (navigasi antar menu).
export default function PortalLoading() {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-label="Memuat halaman"
      data-tour-loading
    >
      <div className="bg-muted h-7 w-48 animate-pulse rounded" />
      <div className="bg-card h-32 animate-pulse rounded-xl ring-1 ring-foreground/10" />
      <div className="bg-card h-48 animate-pulse rounded-xl ring-1 ring-foreground/10" />
      <span className="sr-only">Memuat…</span>
    </div>
  );
}
