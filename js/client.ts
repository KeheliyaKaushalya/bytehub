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
