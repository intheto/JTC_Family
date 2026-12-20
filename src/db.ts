import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db =
  url && key
    ? createClient(url, key, { auth: { detectSessionInUrl: false } })
    : null;
export const roles = ["아빠", "엄마", "큰아들", "작은아들", "막내딸"];
export type Profile = { slot: number; names: string[] };
