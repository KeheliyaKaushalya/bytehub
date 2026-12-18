import { useState } from "react";

export function Password({
  id = "password",
  label = "Password",
  fresh = false,
}: {
  id?: string;
  label?: string;
  fresh?: boolean;
}) {
  const [visible, toggle] = useState(false);
  const [value, setValue] = useState("");
  const score =
    Number(value.length >= 10) +
    Number(value.length >= 14) +
    Number(/[A-Z]/.test(value) && /[a-z]/.test(value)) +
    Number(/\d/.test(value) && /[^a-zA-Z0-9]/.test(value));
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="pw">
        <input
          name={id}
          id={id}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete={fresh ? "new-password" : "current-password"}
          required
          minLength={fresh ? 10 : 1}
          type={visible ? "text" : "password"}
        />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => toggle(!visible)}
        >
          <i className={"fa fa-eye" + (visible ? "-slash" : "")} />
        </button>
      </div>
      {fresh && id === "password" && (
        <div className="hint" aria-live="polite">
          <meter min={0} max={4} value={value.length < 10 ? 0 : score} />
          {value.length < 10
            ? "Use at least 10 characters"
            : score >= 4
              ? "Strong"
              : score >= 2
                ? "Fair"
                : "Try a longer passphrase"}
        </div>
      )}
    </div>
  );
}
export function NewPassword() {
  return (
    <>
      <Password fresh label="New password" />
      <Password fresh label="Confirm password" id="confirm" />
    </>
  );
}
export function validate(data: FormData) {
  const pw = String(data.get("password"));
  if (pw.length < 10) throw Error("Use at least 10 characters.");
  if (pw !== data.get("confirm")) throw Error("Passwords do not match.");
  return pw;
}
export function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please retry.";
}
