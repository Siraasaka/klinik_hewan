const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const waUrl = process.env.WA_WORKER_URL;
const waToken = process.env.WA_WORKER_TOKEN;
const worker = process.env.WA_WORKER_ID ?? `worker-${process.pid}`;
const limit = Number(process.env.OUTBOX_LIMIT ?? 20);

if (!url || !key || !waUrl || !waToken) throw new Error("SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, WA_WORKER_URL, dan WA_WORKER_TOKEN wajib diisi.");

async function rpc(name, body) {
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status} ${await response.text()}`);
  return response.json();
}

const messages = await rpc("claim_notification_outbox", { p_worker: worker, p_limit: limit });
let sent = 0;
for (const message of messages) {
  try {
    const response = await fetch(`${waUrl.replace(/\/$/, "")}/messages/text`, {
      method: "POST",
      headers: { Authorization: `Bearer ${waToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to: message.to_phone, body: message.body, idempotency_key: message.idempotency_key }),
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.id) throw new Error(result.error ?? `OpenWA HTTP ${response.status}`);
    await rpc("complete_notification_outbox", { p_id: message.id, p_provider: "openwa", p_provider_message_id: result.id });
    sent += 1;
  } catch (error) {
    const attempts = Number(message.attempts ?? 0) + 1;
    const dead = attempts >= Number(message.max_attempts ?? 5);
    const delay = [60, 300, 900, 3600][attempts - 1] ?? 3600;
    const retry = dead ? null : new Date(Date.now() + delay * 1000).toISOString();
    await rpc("fail_notification_outbox", { p_id: message.id, p_error: String(error), p_retry_at: retry, p_dead: dead });
  }
}
console.log(JSON.stringify({ claimed: messages.length, sent }));
