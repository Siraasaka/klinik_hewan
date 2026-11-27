/** Dipasang ulang setiap pindah halaman, jadi animasi masuk berjalan lagi. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
