import { createClient } from "@supabase/supabase-js";

// Values come from the .env file locally, or from Vercel Environment Variables.
// The public key is safe in the browser because Row Level Security protects the data.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
