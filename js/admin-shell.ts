import { supabase } from "./client";
import { notice } from "./feedback";
const side = document.querySelector("aside")!;
function current() {
  if (!location.pathname.endsWith("/admin.html")) return;
  const inventory = ["#inventory", "#alerts", "#out", "#low"].includes(
    location.hash,
  );
  for (const id of ["dashLink", "stockLink"]) {
    const link = document.getElementById(id)!;
    if ((id === "stockLink") === inventory)
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}
current();
addEventListener("hashchange", current);
const active = side.querySelector<HTMLElement>('[aria-current="page"]');
if (active) side.querySelector("nav")!.scrollLeft = active.offsetLeft - 16;
export async function manage(load: (id: string) => void | Promise<void>) {
  const root = document.getElementById("work")!;
  document.getElementById("logout")!.onclick = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) notice("Could not sign out. Try again.", "error");
    else location.replace("index.html");
  };
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return location.replace("login.html");
    const { data } = await supabase
      .from("user_profiles")
      .select("is_admin")
      .eq("id", session.user.id)
      .single()
      .throwOnError();
    if (!data?.is_admin) return location.replace("index.html");
    supabase.auth.onAuthStateChange((_, next) => {
      if (next?.user.id !== session.user.id) location.replace("login.html");
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) location.reload();
    });
    await load(session.user.id);
    root.hidden = false;
    document.getElementById("pending")!.remove();
  } catch {
    document.getElementById("pending")!.className = "";
    document.getElementById("pending")!.textContent =
      "Could not load this page. Check your connection and admin access, then refresh.";
  }
}
