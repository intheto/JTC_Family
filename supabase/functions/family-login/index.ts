const url = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const pepper = Deno.env.get("FAMILY_PEPPER");
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { headers, status });
async function attempt(account: number, reset_count = false) {
  const res = await fetch(url + "/rest/v1/rpc/reserve_attempt", {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ account, reset_count }),
  });
  if (!res.ok) throw Error("Limit check failed");
  return (await res.json()) === true;
}
// Public entry point. Authenticate only after reserving an attempt atomically.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST" || !pepper) return reply({}, 405);
  try {
    const { slot, pin } = await req.json();
    if (
      !Number.isInteger(slot) ||
      slot < 0 ||
      slot > 4 ||
      typeof pin !== "string" ||
      !/^\d{4}$/.test(pin)
    )
      return reply({}, 400);
    if (!(await attempt(slot))) return reply({ error: "limited" }, 429);
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(pepper),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign(
      "HMAC",
      key,
      enc.encode(slot + ":" + pin),
    );
    const password = Array.from(new Uint8Array(sig), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const res = await fetch(url + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: {
        apikey: Deno.env.get("SUPABASE_ANON_KEY")!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "member" + slot + "@family.invalid",
        password,
      }),
    });
    if (!res.ok) return reply({}, res.status === 400 ? 401 : res.status);
    const { access_token, refresh_token } = await res.json();
    await attempt(slot, true);
    return reply({ access_token, refresh_token });
  } catch {
    return reply({}, 503);
  }
});
