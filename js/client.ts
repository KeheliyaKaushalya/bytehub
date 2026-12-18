import { createClient } from "@supabase/supabase-js";
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env;
if (!url || !key) {
  const notice = document.createElement("p");
  notice.style.cssText = "padding:2rem;font:18px system-ui";
  notice.textContent =
    "ByteHub setup required. Copy .env.example to .env, add your Supabase URL and public key, then restart Vite.";
  document.body.replaceChildren(notice);
  throw Error("Missing Supabase configuration");
}
export const supabase = createClient(url, key);
