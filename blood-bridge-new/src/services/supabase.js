import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// null until the two values are set, so the site still loads
export const supabase = url && key ? createClient(url, key, { global: { fetch: (input, init = {}) =>
  fetch(input, { ...init, signal: init.signal ?? AbortSignal.timeout?.(20000) }) } }) : null;
