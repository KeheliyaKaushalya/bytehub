// Build-time checks only. Supabase verifies credentials and enforces permissions.
function publicKey(key) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  const pieces = key.split(".");
  if (pieces.length !== 3) return false;
  try {
    return (
      JSON.parse(Buffer.from(pieces[1], "base64url").toString()).role === "anon"
    );
  } catch {
    return false;
  }
}

export function configuration(env, build = true) {
  const vite = env.VITE_SUPABASE_URL || env.VITE_SUPABASE_ANON_KEY;
  const url = (
    (vite ? env.VITE_SUPABASE_URL : env.NEXT_PUBLIC_SUPABASE_URL) || ""
  ).trim();
  const key = (
    (vite
      ? env.VITE_SUPABASE_ANON_KEY
      : env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) || ""
  ).trim();
  const fixture =
    !build && url === "https://fixture.supabase.co" && key === "test-only";
  if (!fixture && !publicKey(key))
    throw Error(
      "Set a Supabase publishable or legacy anon key in .env. Private keys are not allowed.",
    );
  let origin;
  try {
    const u = new URL(url);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    if (
      (u.protocol !== "https:" && !(local && u.protocol === "http:")) ||
      u.username ||
      u.password ||
      u.pathname !== "/" ||
      u.search ||
      u.hash ||
      !/^[a-z0-9.:[\]-]+$/i.test(u.host)
    )
      throw Error();
    origin = u.origin;
  } catch {
    throw Error(
      "Set a valid Supabase HTTPS project origin in .env. HTTP is limited to local development.",
    );
  }
  return { origin, key };
}
export function responseHeaders(origin, dev = false) {
  return {
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' https: data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' " +
        origin +
        " " +
        origin.replace(/^http/, "ws") +
        (dev ? " ws: wss:" : ""),
    ].join("; "),
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
}
