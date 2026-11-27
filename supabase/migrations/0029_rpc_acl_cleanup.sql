-- 0029 — cabut EXECUTE default dari implementation internal
-- Wrapper public tetap dipakai aplikasi; implementation app hanya dipanggilnya.

revoke execute on function app.create_invoice_from_visit(uuid) from public, anon;
revoke execute on function app._adjust_stock(uuid, integer, smallint, text) from public, anon;
revoke execute on function app._receive_drug_batch(uuid, text, date, integer, bigint, text) from public, anon;
revoke execute on function app._dispense_prescription(uuid) from public, anon;
revoke execute on function app._record_invoice_payment(uuid, bigint, text, text, text) from public, anon;
revoke execute on function app._create_invoice_from_visit_legacy(uuid) from public, anon, authenticated;
