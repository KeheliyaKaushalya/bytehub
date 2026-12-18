import "./script.js";
import { createRoot } from "react-dom/client";
import { useEffect, useState, type FormEvent } from "react";
import { supabase, recoveryReady } from "./client";
import { NewPassword, Password, validate, message } from "./credentials";
const node = document.getElementById("member")!;
const page = node.dataset.page!;
const reset = page === "reset-password",
  signup = page === "register",
  forgot = page === "forgot-password",
  verify = page === "verify";
const target = new URLSearchParams(location.search).get("next");
const next =
  target === "orders"
    ? "orders.html"
    : target === "addresses"
      ? "dashboard.html#addresses"
      : "dashboard.html";
const redirect = location.origin + "/verify.html";
const failed = /(?:#|\?|&)error[=_]/.test(location.href);
function Auth() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(!verify && !reset);
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    if (reset) {
      const allow = () => {
        setReady(true);
        setStatus("");
      };
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY") allow();
      });
      void supabase.auth.getSession().then(() => {
        if (recoveryReady) allow();
        else
          setStatus(
            "This link is invalid or expired. Request a fresh reset link.",
          );
      });
      return () => data.subscription.unsubscribe();
    }
    if (verify)
      void supabase.auth.getUser().then(({ data }) => {
        setConfirmed(!failed && !!data.user?.email_confirmed_at);
        setReady(true);
      });
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fields = new FormData(e.currentTarget);
    const address = email.trim();
    setBusy(true);
    setStatus("");
    try {
      if (reset) {
        if (!recoveryReady) throw Error("Request a fresh reset link.");
        const password = validate(fields);
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        await supabase.auth.signOut();
        setConfirmed(true);
      } else if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo: location.origin + "/reset-password.html",
        });
        if (error)
          throw Error("Could not request a link. Wait a minute and try again.");
        setSent(true);
      } else if (verify || sent) {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email: address,
          options: { emailRedirectTo: redirect },
        });
        if (error)
          throw Error("Wait a minute before requesting another email.");
        setStatus(
          "If confirmation is pending, check your inbox for a new link.",
        );
      } else if (signup) {
        const name = String(fields.get("full_name")).trim();
        if (name.length < 2) throw Error("Enter your full name.");
        const { data, error } = await supabase.auth.signUp({
          email: address,
          password: validate(fields),
          options: { data: { full_name: name }, emailRedirectTo: redirect },
        });
        if (error) throw error;
        if (data.session) location.replace("dashboard.html");
        else setSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: address,
          password: String(fields.get("password")),
        });
        if (error) {
          if (error.code === "email_not_confirmed") {
            setSent(true);
            return;
          }
          throw Error("Sign-in failed. Check your email and password.");
        }
        location.replace(next);
      }
    } catch (err) {
      setStatus(message(err));
    } finally {
      setBusy(false);
    }
  }
  const title = confirmed
    ? reset
      ? "Password updated"
      : "Email verified"
    : sent
      ? "Check your inbox"
      : reset
        ? "Set a new password"
        : forgot
          ? "Forgot your password?"
          : signup
            ? "Create your account"
            : verify
              ? "Email confirmation"
              : "Welcome back";
  return (
    <div className="access">
      <aside>
        <div>
          <small>BYTEHUB / ACCOUNT</small>
          <h2>
            Everything for
            <br />
            your next build.
          </h2>
          <p>Track orders, manage deliveries and pick up where you left off.</p>
        </div>
      </aside>
      <section>
        <h1>{title}</h1>
        {confirmed ? (
          <a className="primary" href={reset ? "login.html" : "dashboard.html"}>
            {reset ? "Sign in again" : "Open dashboard"}
          </a>
        ) : (
          <>
            {sent && (
              <p>
                {forgot
                  ? "If an account exists, a reset link will arrive shortly."
                  : "Use the confirmation link sent to your email to finish registration."}
              </p>
            )}
            {verify && ready && (
              <p>
                Your link may have expired. Enter your email for another
                confirmation link.
              </p>
            )}
            {!ready && !status && <p>Checking your link…</p>}
            {ready && !(forgot && sent) && (
              <form onSubmit={submit}>
                {signup && !sent && (
                  <label>
                    Full name
                    <input
                      name="full_name"
                      required
                      autoComplete="name"
                      maxLength={100}
                    />
                  </label>
                )}
                {!reset && (
                  <label>
                    Email address
                    <input
                      name="email"
                      required
                      autoComplete="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                )}
                {!sent &&
                  (signup || reset ? (
                    <NewPassword />
                  ) : (
                    !forgot &&
                    !verify && (
                      <>
                        <Password />
                        <a href="forgot-password.html">Forgot password?</a>
                      </>
                    )
                  ))}
                <button disabled={busy} className="primary">
                  {busy
                    ? "Please wait…"
                    : sent || verify
                      ? "Resend confirmation"
                      : signup
                        ? "Create account"
                        : reset
                          ? "Save password"
                          : forgot
                            ? "Send reset link"
                            : "Sign in"}
                </button>
              </form>
            )}
            <p role="status">{status}</p>
            {reset && !ready && (
              <a href="forgot-password.html">Request another link</a>
            )}
            <p>
              {page === "login" ? (
                <>
                  New to ByteHub? <a href="register.html">Create account</a>
                </>
              ) : (
                <a href="login.html">Back to sign in</a>
              )}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
createRoot(node).render(<Auth />);
