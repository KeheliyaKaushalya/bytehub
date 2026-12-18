export const slots = {
  cpu: ["Processor", "microchip", "socket", "memory"],
  board: ["Motherboard", "th-large", "socket", "memory", "size", "drives"],
  ram: ["Memory", "tasks", "memory"],
  gpu: ["Graphics card", "gamepad", "length", "minimum"],
  ssd: ["Storage", "hdd-o", "drive"],
  psu: ["Power supply", "bolt", "watts"],
  case: ["Case", "server", "boards", "clearance"],
  cooler: ["CPU cooler", "snowflake-o", "sockets"],
};
export const fields = {
  socket: "CPU socket",
  memory: "Memory types (e.g. DDR4, DDR5)",
  size: "Board size (e.g. Micro-ATX)",
  drives: "Drive interfaces (comma separated)",
  drive: "Drive interface",
  boards: "Supported board sizes (comma separated)",
  sockets: "Supported sockets (comma separated)",
  length: "Card length (mm)",
  clearance: "GPU clearance (mm)",
  minimum: "Recommended system PSU (W)",
  watts: "Rated power (W)",
};
export function editSpecs(root, product = {}) {
  const type = document.createElement("select");
  type.id = "part-type";
  type.add(new Option("Exclude from builder", ""));
  for (const [id, [label]] of Object.entries(slots))
    type.add(new Option(label, id));
  const label = document.createElement("label");
  label.htmlFor = type.id;
  label.textContent = "PC builder component";
  const group = document.createElement("div");
  root.replaceChildren(label, type, group);
  type.value = product.builder_slot || "";
  function render() {
    group.replaceChildren();
    for (const key of slots[type.value]?.slice(2) || []) {
      const input = document.createElement("input"),
        caption = document.createElement("label");
      input.id = "spec-" + key;
      input.dataset.spec = key;
      input.maxLength = 100;
      if (["minimum", "watts", "length", "clearance"].includes(key)) {
        input.type = "number";
        input.min = 1;
        input.max = 9999;
      } else input.type = "text";
      caption.htmlFor = input.id;
      caption.textContent = fields[key];
      input.placeholder = "Unknown";
      if (type.value === product.builder_slot)
        input.value = product.builder_specs?.[key] ?? "";
      group.append(caption, input);
    }
  }
  type.onchange = render;
  render();
  return () => ({
    builder_slot: type.value || null,
    builder_specs: Object.fromEntries(
      [...group.querySelectorAll("input")]
        .filter((i) => i.value.trim())
        .map((i) => [i.dataset.spec, i.value.trim()]),
    ),
  });
}
const list = (v) =>
  String(v ?? "")
    .toLowerCase()
    .split(",")
    .map((s) => s.replace(/[\s-]/g, ""))
    .filter(Boolean);
export function inspect(build) {
  const issues = [];
  function check(a, b, x, y, label, numeric = false) {
    if (!build[a] || !build[b]) return;
    const v = build[a].builder_specs?.[x],
      w = build[b].builder_specs?.[y];
    const known = numeric
      ? Number(v) > 0 && Number(w) > 0
      : list(v).length && list(w).length;
    const ok = numeric
      ? Number(v) <= Number(w)
      : list(v).some((t) => list(w).includes(t));
    if (!known || !ok)
      issues.push({
        pair: [a, b],
        conflict: !!known,
        message: known
          ? label + " mismatch (" + v + " vs " + w + ")"
          : "Verify " + label + " · missing specifications",
      });
  }
  check("cpu", "board", "socket", "socket", "CPU socket");
  check("cpu", "ram", "memory", "memory", "Processor memory");
  check("board", "ram", "memory", "memory", "Motherboard memory");
  check("board", "case", "size", "boards", "Case support");
  check("gpu", "case", "length", "clearance", "GPU fit in mm", true);
  check("gpu", "psu", "minimum", "watts", "PSU rating in W", true);
  check("cpu", "cooler", "socket", "sockets", "Cooler mount");
  check("ssd", "board", "drive", "drives", "Storage interface");
  return issues;
}
