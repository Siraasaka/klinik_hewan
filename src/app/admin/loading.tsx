// Kerangka saat data halaman admin masih diambil. Tanpa boundary ini,
// klik menu menunggu render server selesai (halaman terasa kosong).
export default function AdminLoading() {
  return (
    <div
      className="mx-auto w-full max-w-7xl space-y-6"
      role="status"
      aria-label="Memuat halaman"
      data-tour-loading
    >
      <div className="space-y-2">
        <div className="bg-muted h-3 w-32 animate-pulse rounded" />
        <div className="bg-muted h-7 w-64 animate-pulse rounded" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <div key={card} className="bg-card h-28 animate-pulse rounded-xl ring-1 ring-foreground/10" />
        ))}
      </div>
      <div className="bg-card h-72 animate-pulse rounded-xl ring-1 ring-foreground/10" />
      <span className="sr-only">Memuat…</span>
    </div>
  );
}
