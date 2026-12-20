import { supabase } from "./client";
import { manage } from "./admin-shell";
import { approve, notice } from "./feedback";
import { records, button, el, modal } from "./records";
function editor(reload, item = {}) {
  const d = modal(item.id ? "Edit FAQ" : "New FAQ"),
    form = el("form");
  function field(label, tag, value) {
    const line = el("label", label),
      input = el(tag);
    input.value = value ?? "";
    input.required = true;
    line.append(input);
    form.append(line);
    return input;
  }
  const q = field("Question", "input", item.question),
    a = field("Answer", "textarea", item.answer),
    order = field("Display order", "input", item.sort_order ?? 1);
  a.rows = 5;
  order.type = "number";
  order.min = 0;
  const error = el("p"),
    save = el("button", "Save FAQ", "solid"),
    buttons = el("div", "", "actions");
  error.setAttribute("role", "alert");
  buttons.append(
    button("Cancel", () => d.close()),
    save,
  );
  form.append(error, buttons);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = {
      question: q.value.trim(),
      answer: a.value.trim(),
      sort_order: order.valueAsNumber,
    };
    if (!data.question || !data.answer) {
      error.textContent = "Enter a question and answer.";
      return;
    }
    save.disabled = true;
    const table = supabase.from("faqs");
    const result = await (
      item.id ? table.update(data).eq("id", item.id) : table.insert(data)
    )
      .select("id")
      .single();
    save.disabled = false;
    if (result.error) {
      error.textContent = "Could not save this FAQ. Try again.";
      return;
    }
    d.close();
    notice("FAQ saved.");
    await reload();
  };
  d.append(form);
  d.showModal();
}
async function load() {
  document
    .getElementById("actions")
    .replaceChildren(button("+ Add FAQ", () => editor(load), "solid"));
  await records(
    "FAQs",
    (start) =>
      supabase
        .from("faqs")
        .select("*", { count: "exact" })
        .order("sort_order")
        .order("id")
        .range(start, start + 149),
    (faq, reload) => ({
      key: faq.question + " " + faq.answer,
      render() {
        const row = el("div", "", "faqRow"),
          actions = el("div", "", "actions");
        actions.append(
          button("Edit", () => editor(reload, faq)),
          button(
            "Delete",
            async () => {
              if (
                !(await approve(
                  faq.question,
                  "Delete FAQ",
                  "Remove this question?",
                ))
              )
                return;
              const { error } = await supabase
                .from("faqs")
                .delete()
                .eq("id", faq.id)
                .select("id")
                .single();
              if (error) notice("This question could not be deleted.", "error");
              else notice("FAQ deleted.");
              await reload();
            },
            "danger",
          ),
        );
        row.append(
          el("small", "Position " + faq.sort_order),
          el("h2", faq.question),
          el("p", faq.answer),
          actions,
        );
        return row;
      },
    }),
  );
}
manage(load);
