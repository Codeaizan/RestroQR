import { createClient } from "@supabase/supabase-js";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

export const supabaseAdmin = supabaseUrl && secretKey
  ? createClient(supabaseUrl, secretKey, options)
  : null;

export function createPasswordClient() {
  if (!supabaseUrl || !publishableKey) throw new Error("Configure the Supabase project URL and publishable key.");
  return createClient(supabaseUrl, publishableKey, options);
}
