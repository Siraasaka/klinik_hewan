-- Hapus data demo (klien fiktif untuk presentasi). Jalankan sebelum klinik pakai sungguhan.
-- Semua klien demo ditandai notes = 'DATA DEMO'.
delete from public.visits where client_id in (select id from public.clients where notes = 'DATA DEMO');
delete from public.pets where client_id in (select id from public.clients where notes = 'DATA DEMO');
delete from public.clients where notes = 'DATA DEMO';
