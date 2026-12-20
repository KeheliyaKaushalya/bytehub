import "../css/feedback.css";
export function notice(message: string, type = "success") {
  document.getElementById("feedbackToast")?.remove();
  const box = document.createElement("div");
  box.id = "feedbackToast";
  box.dataset.type = type;
  box.setAttribute("role", type === "error" ? "alert" : "status");
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", "Dismiss notification");
  close.onclick = () => box.remove();
  box.append(message, close);
  document.body.append(box);
  window.setTimeout(() => box.remove(), type === "error" ? 8500 : 4500);
}
export function ask(
  message: string,
  accept = "Delete",
  title = "Confirm deletion",
  inputLabel = "",
) {
  return new Promise<string | null>((resolve) => {
    const d = document.createElement("dialog");
    d.className = "bhDialog";
    d.setAttribute("aria-labelledby", "decisionTitle");
    d.innerHTML =
      '<form method="dialog"><h2 id="decisionTitle"></h2><p></p><div class="choices"><button type="button" autofocus>Go back</button><button value="yes" class="accept"></button></div></form>';
    d.querySelector("h2")!.textContent = title;
    d.querySelector("p")!.textContent = message;
    d.querySelector(".accept")!.textContent = accept;
    d.querySelector("button")!.onclick = () => d.close();
    const input = document.createElement("input");
    if (inputLabel) {
      const label = document.createElement("label");
      label.append(inputLabel, input);
      d.querySelector(".choices")!.before(label);
    }
    d.onclose = () => {
      d.remove();
      resolve(d.returnValue === "yes" ? input.value.trim() : null);
    };
    document.body.append(d);
    d.showModal();
    if (inputLabel) input.focus();
  });
}
export async function approve(
  message: string,
  accept = "Delete",
  title = "Confirm deletion",
) {
  return (await ask(message, accept, title)) !== null;
}
