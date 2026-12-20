import { approve } from "./feedback";
import { supabase } from "./client";
const el = (tag, value = "", cls = "") => {
  const e = document.createElement(tag);
  e.textContent = value;
  e.className = cls;
  return e;
};
const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
export async function reviews(item, signed, page = 1) {
  const host = document.getElementById("reviews"),
    link = document.getElementById("ratingLink");
  host.setAttribute("aria-busy", "true");
  const { data, error } = await supabase.rpc("read_reviews", {
    item,
    page_no: page,
  });
  host.removeAttribute("aria-busy");
  if (error || !Array.isArray(data?.rows)) {
    host.replaceChildren(el("p", "Reviews are unavailable."));
    return;
  }
  if (page > 1 && !data.rows.length) return reviews(item, signed, 1);
  const summary = data.count
    ? Number(data.score).toFixed(1) +
      " / 5 · " +
      data.count +
      " review" +
      (data.count === 1 ? "" : "s")
    : "No reviews yet";
  link.textContent = "★ " + summary;
  const left = el("div", "", "reviewSummary"),
    right = el("div", "", "reviewList");
  host.replaceChildren(left, right);
  left.append(el("h2", "Customer reviews"), el("strong", summary));
  const note = el("p");
  note.setAttribute("role", "alert");
  const button = (label, handler) => {
    const b = el("button", label);
    b.type = "button";
    b.onclick = handler;
    return b;
  };
  async function remove(id) {
    if (!(await approve("Delete this review?"))) return;
    host.inert = true;
    try {
      const { error } = await supabase.rpc("remove_review", { review_id: id });
      if (error) note.textContent = "Unable to delete this review.";
      else await reviews(item, signed, page);
    } finally {
      host.inert = false;
    }
  }
  if (!signed) {
    const login = el("a", "Sign in to review a delivered purchase →");
    login.href = "login.html";
    left.append(login);
  } else if (!data.eligible)
    left.append(el("p", "You can review this option after delivery."));
  else {
    const form = el("form"),
      label = el("label", "Your rating"),
      select = el("select");
    select.required = true;
    select.add(new Option("Choose a rating", ""));
    for (let i = 5; i >= 1; i--)
      select.add(new Option(i + " / 5  " + stars(i), i));
    label.append(select);
    const body = el("textarea");
    body.rows = 4;
    body.maxLength = 1200;
    body.placeholder = "What worked well? What could be better?";
    body.setAttribute("aria-label", "Review text");
    if (data.own) {
      select.value = data.own.rating;
      body.value = data.own.body;
    }
    const send = el(
      "button",
      data.own ? "Update review" : "Publish review",
      "publish",
    );
    form.append(
      label,
      body,
      el(
        "small",
        "Public review · Optional text, up to 1,200 characters. Leave out personal details.",
      ),
      send,
    );
    if (data.own)
      form.append(button("Delete my review", () => remove(data.own.id)));
    form.onsubmit = async (e) => {
      e.preventDefault();
      send.disabled = true;
      const { error } = await supabase.rpc("rate_product", {
        item,
        stars: Number(select.value),
        comment_text: body.value.trim(),
      });
      if (error) {
        note.textContent =
          "Could not save this review. Check your purchase and try again.";
        send.disabled = false;
      } else await reviews(item, signed);
    };
    left.append(form);
  }
  left.append(note);
  if (!data.count)
    right.append(
      el("h3", "How did this product perform?"),
      el("p", "Ratings and reviews from verified buyers will appear here."),
    );
  for (const r of data.rows) {
    const row = el("article"),
      line = el("div", "", "reviewLine");
    const score = el("span", stars(r.rating), "reviewStars");
    score.setAttribute("aria-label", r.rating + " out of 5");
    line.append(
      score,
      el("b", r.mine ? "Your review" : "Verified buyer"),
      el(
        "time",
        new Date(r.updated_at).toLocaleDateString("en-GB", {
          timeZone: "Asia/Colombo",
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      ),
    );
    row.append(line, el("p", r.body || "Rating only"));
    if (data.admin && !r.mine)
      row.append(button("Remove review", () => remove(r.id)));
    right.append(row);
  }
  if (page > 1)
    right.append(button("Previous", () => reviews(item, signed, page - 1)));
  if (page * 5 < data.count)
    right.append(button("Next reviews", () => reviews(item, signed, page + 1)));
}
