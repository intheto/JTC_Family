import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
const db = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const profiles = JSON.parse(readFileSync(0, "utf8"));
if (
  profiles.length !== 5 ||
  !profiles.every(
    ([name, pin]) => name && typeof pin === "string" && /^\d{4}$/.test(pin),
  )
)
  throw Error("Expected five [name, PIN] pairs");
for (const [slot, [display_name, pin]] of profiles.entries()) {
  const email = "member" + slot + "@family.invalid";
  const password = createHmac("sha256", process.env.FAMILY_PEPPER)
    .update(slot + ":" + pin)
    .digest("hex");
  const { data: member, error: readError } = await db
    .from("members")
    .select("uid")
    .eq("slot", slot)
    .maybeSingle();
  if (readError) throw readError;
  const { data, error } = member
    ? await db.auth.admin.updateUserById(member.uid, { password })
    : await db.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { family: "provisioned" },
      });
  if (error) throw error;
  if (!member)
    await db.from("members").insert({ uid: data.user.id, slot }).throwOnError();
  await db.from("directory").upsert({ slot, display_name }).throwOnError();
  console.log(slot, "등록 완료");
}
