const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi.");
const date = process.argv[2];
const response = await fetch(`${url}/rest/v1/rpc/enqueue_daily_notifications`, {
  method: "POST",
  headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({ p_run_date: date }),
});
if (!response.ok) throw new Error(await response.text());
console.log(`Notification outbox diisi: ${await response.json()}`);
