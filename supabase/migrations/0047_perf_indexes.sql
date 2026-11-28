-- 0047 — indeks untuk tiga query daftar terpanas (rekomendasi Index Advisor).
--
-- 1) v_invoice_summary / kasir: order by created_at desc limit n. Tanpa indeks,
--    seluruh tabel invoice dipindai + di-sort tiap kali halaman dibuka.
-- 2) booking_requests: daftar booking terbaru, order by created_at desc.
-- 3) payments: laporan pendapatan memfilter status = 'confirmed' dan rentang
--    paid_at lalu mengurutkan paid_at desc. Komposit menutup filter + urutan
--    sekaligus (leftmost prefix status tetap melayani filter status saja),
--    sehingga payments_status_idx yang hanya (status) jadi duplikat.

create index invoices_created_idx on public.invoices (created_at desc);
create index booking_requests_created_idx on public.booking_requests (created_at desc);
create index payments_status_paid_at_idx on public.payments (status, paid_at desc);

drop index public.payments_status_idx;
