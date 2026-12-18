import "./script.js";
import { supabase } from "./client";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";

type Category = { id: string; name: string; image_url: string };
const blank = { id: "", name: "", image_url: "" };

function Categories() {
  const [list, setList] = useState<Category[]>([]);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("Loading categories…");
  async function refresh(status = "") {
    const { data, error } = await supabase
      .from("categories")
      .select("id,name,image_url")
      .order("name");
    if (!error) setList(data);
    setMessage(
      error ? "Could not load categories. Reload to try again." : status,
    );
    setBusy(false);
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function save(remove?: Category) {
    if (busy || (remove && !confirm("Delete " + remove.name + "?"))) return;
    const values = { name: form.name.trim(), image_url: form.image_url.trim() };
    if (!remove && !values.name) return setMessage("Enter a category name.");
    setBusy(true);
    const table = supabase.from("categories");
    const query = remove
      ? table.delete().eq("id", remove.id)
      : form.id
        ? table.update(values).eq("id", form.id)
        : table.insert(values);
    const { error } = await query.select("id").single();
    if (error) {
      setMessage(
        error.code === "23503"
          ? "Move the products in this category before deleting it."
          : error.code === "23505"
            ? "That name already exists."
            : "Change failed. Check your access and try again.",
      );
      setBusy(false);
      return;
    }
    if (!remove || remove.id === form.id) setForm(blank);
    await refresh(remove ? "Category deleted." : "Category saved.");
  }
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="form-group">
          <label>
            Name
            <input
              required
              maxLength={80}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
        </div>
        <div className="form-group">
          <label>
            Image URL (optional)
            <input
              type="url"
              value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
            />
          </label>
        </div>
        <button className="btn btn-primary" disabled={busy}>
          {form.id ? "Save changes" : "Add category"}
        </button>
        {form.id && (
          <button type="button" className="btn" onClick={() => setForm(blank)}>
            Cancel
          </button>
        )}
      </form>
      <p role="status">{message}</p>
      {list.map((c) => (
        <div className="category-row" key={c.id}>
          <strong>{c.name}</strong>
          <button
            disabled={busy}
            className="btn"
            onClick={() => {
              setForm(c);
              setMessage("");
              document
                .querySelector<HTMLInputElement>("#categories input")
                ?.focus();
            }}
          >
            Edit
          </button>
          <button
            disabled={busy}
            className="btn btn-danger"
            onClick={() => void save(c)}
          >
            Delete
          </button>
        </div>
      ))}
    </>
  );
}
async function start() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return location.replace("index.html");
  const { data } = await supabase
    .from("user_profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();
  if (!data?.is_admin) return location.replace("index.html");
  document.getElementById("admin-logout-btn")!.onclick = async () => {
    await supabase.auth.signOut();
    location.replace("index.html");
  };
  createRoot(document.getElementById("categories")!).render(<Categories />);
}
void start();
