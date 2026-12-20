import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = createClient(
  url,
  key,
  location.pathname.endsWith("/reset-password.html")
    ? {
        auth: {
          persistSession: false,
          storageKey: "bytehub-reset",
          autoRefreshToken: false,
        },
      }
    : {},
);

// Recovery is accepted only on a fresh return from Supabase.
// An ordinary signed-in session must use the account password form.
export let recoveryReady = false;
supabase.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") recoveryReady = true;
  if (event === "SIGNED_OUT") recoveryReady = false;
});
if (location.pathname.endsWith("/reset-password.html")) {
  window.addEventListener("hashchange", () => {
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (fragment.get("type") === "recovery" && fragment.has("access_token"))
      location.reload();
  });
}
