-- 0036 — buang RPC invoice lama yang sudah tidak dipanggil
-- 0028 mengganti nama fungsi lama menjadi `_create_invoice_from_visit_legacy`
-- dan menaruhnya di schema app. Sejak itu tidak ada pemanggil.

drop function if exists app._create_invoice_from_visit_legacy(uuid);
