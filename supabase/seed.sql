-- Seed data awal (placeholder, aman diedit di menu Pengaturan).
--
-- Akun demo — JANGAN dipakai di produksi, ganti password sebelum go-live.
-- Password semua akun: Klinik123!
--
-- Bila insert ke auth.users gagal karena perbedaan versi Supabase,
-- buat user lewat Dashboard > Authentication, lalu isi tabel staff manual.

do $$
declare
  v_owner   uuid := '11111111-1111-4111-8111-111111111111';
  v_admin   uuid := '22222222-2222-4222-8222-222222222222';
  v_vet     uuid := '33333333-3333-4333-8333-333333333333';
  v_recep   uuid := '44444444-4444-4444-8444-444444444444';
  v_paramed uuid := '55555555-5555-4555-8555-555555555555';
  v_client  uuid := '66666666-6666-4666-8666-666666666666';
  v_pass    text := crypt('Klinik123!', gen_salt('bf'));
  r         record;
begin
  for r in
    select * from (values
      (v_owner,   'owner@klinik.test',   'drh. Ayu Prameswari'),
      (v_admin,   'admin@klinik.test',   'Rina Kusuma'),
      (v_vet,     'dokter@klinik.test',  'drh. Sari Wulandari'),
      (v_recep,   'resepsi@klinik.test', 'Dewi Lestari'),
      (v_paramed, 'paramedis@klinik.test','Bagas Pratama'),
      (v_client,  'klien@klinik.test',   'Budi Santoso')
    ) as t(id, email, full_name)
  loop
    -- GoTrue memindai kolom token ini sebagai string. Kalau NULL, login gagal
    -- dengan pesan "Database error querying schema". Harus string kosong.
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data
    )
    values (
      '00000000-0000-0000-0000-000000000000', r.id, 'authenticated', 'authenticated',
      r.email, v_pass, now(), now(), now(),
      '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', r.full_name)
    )
    on conflict (id) do nothing;

    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    )
    values (
      gen_random_uuid(), r.id,
      jsonb_build_object('sub', r.id::text, 'email', r.email),
      'email', r.email, now(), now(), now()
    )
    on conflict do nothing;
  end loop;
end;
$$;

-- ── Staf ────────────────────────────────────────────────────────────────────

insert into public.staff (id, full_name, role, title, phone) values
  ('11111111-1111-4111-8111-111111111111', 'drh. Ayu Prameswari',  'admin',       'drh.', '6281200000001'),
  ('22222222-2222-4222-8222-222222222222', 'Rina Kusuma',          'admin',       null,   '6281200000002'),
  ('33333333-3333-4333-8333-333333333333', 'drh. Sari Wulandari',  'vet',         'drh.', '6281200000003'),
  ('44444444-4444-4444-8444-444444444444', 'Dewi Lestari',         'receptionist',null,   '6281200000004'),
  ('55555555-5555-4555-8555-555555555555', 'Bagas Pratama',        'paramedic',   null,   '6281200000005')
on conflict (id) do nothing;

-- ── Pengaturan klinik ───────────────────────────────────────────────────────

insert into public.clinic_settings (id, name, tagline, address, phone, receipt_footer)
values (
  1,
  'Klinik Hewan',
  'Sehat, tenang, terpercaya.',
  'Jl. Contoh No. 1, Jakarta',
  '6281200000000',
  'Terima kasih telah mempercayakan kesehatan hewan Anda kepada kami.'
)
on conflict (id) do nothing;

-- ── Klien & hewan ───────────────────────────────────────────────────────────

insert into public.clients (id, full_name, phone, email, address) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'Budi Santoso', '6281234567890', 'klien@klinik.test', 'Jl. Melati No. 7, Jakarta'),
  ('aaaaaaaa-2222-4222-8222-222222222222', 'Siti Rahmawati', '6281298765432', 'siti@klinik.test', 'Jl. Kenanga No. 12, Jakarta')
on conflict (id) do nothing;

insert into public.client_users (user_id, client_id) values
  ('66666666-6666-4666-8666-666666666666', 'aaaaaaaa-1111-4111-8111-111111111111')
on conflict (user_id) do nothing;

insert into public.pets (id, client_id, name, species, breed, sex, birth_date, weight_kg, color) values
  ('bbbbbbbb-1111-4111-8111-111111111111', 'aaaaaaaa-1111-4111-8111-111111111111', 'Milo',  'kucing', 'Domestic Shorthair', 'jantan', '2022-03-15', 4.2, 'Oren'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'aaaaaaaa-1111-4111-8111-111111111111', 'Luna',  'kucing', 'Persian',            'betina', '2021-08-01', 3.6, 'Putih'),
  ('bbbbbbbb-3333-4333-8333-333333333333', 'aaaaaaaa-2222-4222-8222-222222222222', 'Rocky', 'anjing', 'Golden Retriever',   'jantan', '2020-01-20', 28.5, 'Emas')
on conflict (id) do nothing;

insert into public.pet_weights (pet_id, weight_kg, recorded_by) values
  ('bbbbbbbb-1111-4111-8111-111111111111', 4.2, '33333333-3333-4333-8333-333333333333'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 3.6, '33333333-3333-4333-8333-333333333333'),
  ('bbbbbbbb-3333-4333-8333-333333333333', 28.5, '33333333-3333-4333-8333-333333333333');

insert into public.pet_allergies (pet_id, allergen, reaction, severity, recorded_by) values
  ('bbbbbbbb-1111-4111-8111-111111111111', 'Ayam', 'Gatal dan bulu rontok', 'sedang', '33333333-3333-4333-8333-333333333333')
on conflict do nothing;

-- ── Layanan & harga ─────────────────────────────────────────────────────────

insert into public.services (id, code, name, category, duration_minutes) values
  ('cccccccc-0001-4001-8001-000000000001', 'EXAM',     'Periksa umum',        'konsultasi', 20),
  ('cccccccc-0002-4002-8002-000000000002', 'VAC-F4',   'Vaksin F4',           'vaksin',     15),
  ('cccccccc-0003-4003-8003-000000000003', 'VAC-RAB',  'Vaksin rabies',       'vaksin',     15),
  ('cccccccc-0004-4004-8004-000000000004', 'GROOM-C',  'Grooming kucing',     'grooming',   60),
  ('cccccccc-0005-4005-8005-000000000005', 'GROOM-D',  'Grooming anjing',     'grooming',   60),
  ('cccccccc-0006-4006-8006-000000000006', 'NEUT-M',   'Steril jantan',       'bedah',      90),
  ('cccccccc-0007-4007-8007-000000000007', 'NEUT-F',   'Steril betina',       'bedah',      120),
  ('cccccccc-0008-4008-8008-000000000008', 'BOARD-D',  'Rawat inap per hari', 'rawat_inap', 1440),
  ('cccccccc-0009-4009-8009-000000000009', 'PET-D',    'Penitipan per hari',  'penitipan',  1440)
on conflict (id) do nothing;

insert into public.service_prices (service_id, price, valid_from) values
  ('cccccccc-0001-4001-8001-000000000001',  90000, current_date),
  ('cccccccc-0002-4002-8002-000000000002', 150000, current_date),
  ('cccccccc-0003-4003-8003-000000000003', 175000, current_date),
  ('cccccccc-0004-4004-8004-000000000004',  85000, current_date),
  ('cccccccc-0005-4005-8005-000000000005', 120000, current_date),
  ('cccccccc-0006-4006-8006-000000000006', 750000, current_date),
  ('cccccccc-0007-4007-8007-000000000007', 1200000, current_date),
  ('cccccccc-0008-4008-8008-000000000008', 250000, current_date),
  ('cccccccc-0009-4009-8009-000000000009', 150000, current_date)
on conflict (service_id, valid_from) do nothing;

-- Senin–Sabtu, 09.00–16.00, slot 30 menit.
insert into public.doctor_schedules (staff_id, weekday, start_time, end_time, slot_minutes)
select '33333333-3333-4333-8333-333333333333', d, '09:00', '16:00', 30
from generate_series(1, 6) as d
on conflict do nothing;

-- ── Program vaksin ──────────────────────────────────────────────────────────

insert into public.vaccine_programs (code, name, species, booster_interval_days, is_core, notes) values
  ('F4',     'Vaksin F4 (Feline)',        'kucing', 365, true,  'Rinotrakeitis, kalisivirus, panleukopenia, chlamydia'),
  ('RABIES', 'Vaksin rabies',             null,     365, true,  'Wajib diperbarui setiap tahun'),
  ('DHPP',   'Vaksin DHPP (Canine)',      'anjing', 365, true,  'Distemper, hepatitis, parainfluenza, parvovirus')
on conflict (code) do nothing;

-- ── Obat & stok awal ────────────────────────────────────────────────────────

insert into public.drugs (id, name, generic, form, strength, unit, min_stock) values
  ('dddddddd-0001-4001-8001-000000000001', 'Amoxicillin',  'Amoxicillin',  'tablet',  '250 mg',   'tablet', 20),
  ('dddddddd-0002-4002-8002-000000000002', 'Meloxicam',    'Meloxicam',    'injeksi', '5 mg/ml',  'vial',   5),
  ('dddddddd-0003-4003-8003-000000000003', 'Dexamethasone','Dexamethasone','injeksi', '2 mg/ml',  'vial',   5),
  ('dddddddd-0004-4004-8004-000000000004', 'Ivermectin',   'Ivermectin',   'injeksi', '10 mg/ml', 'vial',   3),
  ('dddddddd-0005-4005-8005-000000000005', 'Cetirizine',   'Cetirizine',   'tablet',  '10 mg',    'tablet', 15)
on conflict (id) do nothing;

insert into public.drug_batches (id, drug_id, batch_number, expiry_date, quantity_received, unit_cost, created_by) values
  ('eeeeeeee-0001-4001-8001-000000000001', 'dddddddd-0001-4001-8001-000000000001', 'AMX-2401', current_date + 240, 100, 800,  '33333333-3333-4333-8333-333333333333'),
  ('eeeeeeee-0002-4002-8002-000000000002', 'dddddddd-0002-4002-8002-000000000002', 'MLX-2402', current_date + 180,  10, 45000,'33333333-3333-4333-8333-333333333333'),
  ('eeeeeeee-0003-4003-8003-000000000003', 'dddddddd-0003-4003-8003-000000000003', 'DEX-2403', current_date + 300,  10, 25000,'33333333-3333-4333-8333-333333333333'),
  ('eeeeeeee-0004-4004-8004-000000000004', 'dddddddd-0004-4004-8004-000000000004', 'IVM-2404', current_date + 120,   5, 60000,'33333333-3333-4333-8333-333333333333'),
  ('eeeeeeee-0005-4005-8005-000000000005', 'dddddddd-0005-4005-8005-000000000005', 'CTR-2405', current_date + 45,   50, 1200, '33333333-3333-4333-8333-333333333333')
on conflict (id) do nothing;

insert into public.stock_movements (drug_id, batch_id, type, quantity, reason, ref_type, created_by)
select b.drug_id, b.id, 'in', b.quantity_received, 'Stok awal', 'seed', b.created_by
from public.drug_batches b
where not exists (
  select 1 from public.stock_movements m where m.batch_id = b.id
);

-- ── Kandang ─────────────────────────────────────────────────────────────────

insert into public.kennels (code, kind, capacity) values
  ('K01', 'inap', 1),
  ('K02', 'inap', 1),
  ('P01', 'penitipan', 1),
  ('P02', 'penitipan', 1),
  ('ISO1', 'isolasi', 1)
on conflict (code) do nothing;

-- ── Template pesan ──────────────────────────────────────────────────────────

insert into public.notification_templates (key, title, body, description) values
  ('booking_confirmed', 'Booking dikonfirmasi',
   'Halo {{client_name}}, booking {{pet_name}} pada {{date}} pukul {{time}} sudah kami terima. Sampai jumpa di klinik.',
   'Dikirim saat booking dikonfirmasi'),
  ('visit_reminder_h1', 'Pengingat H-1',
   'Halo {{client_name}}, jadwal {{pet_name}} besok pukul {{time}}. Balas pesan ini bila perlu menjadwalkan ulang.',
   'Dikirim sehari sebelum kunjungan'),
  ('vaccine_due', 'Pengingat vaksin',
   'Halo {{client_name}}, vaksin {{vaccine_name}} untuk {{pet_name}} jatuh tempo pada {{due_date}}.',
   'Dikirim dari jadwal booster'),
  ('boarding_update', 'Kabar rawat inap',
   'Halo {{client_name}}, kabar hari ini untuk {{pet_name}}: {{note}}',
   'Dikirim dari catatan harian'),
  ('invoice_due', 'Pengingat tagihan',
   'Halo {{client_name}}, tagihan {{invoice_number}} sebesar {{amount}} masih terbuka. Terima kasih.',
   'Dikirim untuk invoice yang belum lunas')
on conflict (key) do nothing;
