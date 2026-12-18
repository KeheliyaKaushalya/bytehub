import { supabase } from "./client";
import "./script.js";

document
  .getElementById("logout-sidebar")
  ?.addEventListener("click", handleLogout);

Object.assign(window, {});
