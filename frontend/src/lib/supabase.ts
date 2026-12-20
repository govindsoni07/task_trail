import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error("VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is missing from frontend/.env.local");
}

// Browser client: uses the public anon key only. Never put the service role key here.
export const supabase = createClient(url, anonKey);
