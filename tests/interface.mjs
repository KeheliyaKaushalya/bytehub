import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-only";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5200, strictPort: true },
  envDir: false,
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const user = {
    id: "12345678-1234-1234-1234-123456789123",
    email: "admin@example.test",
    is_admin: true,
    full_name: "Store manager",
    created_at: "2026-01-02",
  };
  const client = {
    id: "22345678-1234-1234-1234-123456789123",
    is_admin: false,
    full_name: "Amal Silva",
    phone: "0771234567",
    created_at: "2026-10-12",
  };
  const orders = [
    "processing",
    "pending",
    "shipped",
    "delivered",
    "cancelled",
  ].map((status, i) => ({
    id: "ab129cd" + i + "-1234-1234-1234-123456789123",
    recipient_name: [
      "Amal Silva",
      "Nimali Perera",
      "Naveen Fernando",
      "Kamal Silva",
      "Tharini De Silva",
    ][i],
    created_at: "2026-12-1" + (8 - i),
    total_amount: [59900, 22900, 32900, 61900, 84900][i],
    status,
    delivery_address: "14 Lake Road, Colombo 07",
    order_items: [
      { product_name: "Desktop component", quantity: 1, unit_price: 59900 },
    ],
  }));
  let faqs = [
    [
      "How can I check if two parts work together?",
      "Open PC Builder and select your components. It checks available specifications and flags conflicts. Confirm anything marked for manual review before ordering.",
    ],
    [
      "Can I cancel my order?",
      "Go to My orders and select a pending order. Choose Cancel order to confirm.",
    ],
    [
      "Where can I find my tracking number?",
      "Open the order in your account to see the tracking reference when one is available.",
    ],
    ["How do I save a build?", "Your selections are saved in this browser."],
    [
      "Can I change a delivery address?",
      "You can edit the delivery address before placing your order.",
    ],
  ].map(([question, answer], i) => ({
    id: i + 1,
    question,
    answer,
    sort_order: i + 1,
  }));
  let contact;
  await p.addInitScript(
    (user) =>
      localStorage.setItem(
        "sb-fixture-auth-token",
        JSON.stringify({
          user,
          access_token: "test-session",
          refresh_token: "refresh",
          expires_at: Date.now() / 1000 + 3600,
        }),
      ),
    user,
  );
  await p.route("https://fixture.supabase.co/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      name = url.pathname.split("/").pop(),
      method = req.method(),
      args = req.postDataJSON(),
      id = url.searchParams.get("id")?.slice(3);
    let json = [];
    if (name === "user_profiles") json = id ? user : [user, client];
    if (name === "user") json = user;
    if (name === "contacts") contact = args[0];
    if (name === "set_admin") client.is_admin = args.enabled;
    if (name === "categories")
      json = [{ name: "Memory", id: "1", image_url: "" }];
    if (name === "orders") {
      json = orders;
      if (method === "PATCH") {
        json = orders.find((o) => o.id === id);
        Object.assign(json, args);
      }
    }
    if (name === "faqs") {
      if (method === "POST") faqs.push({ ...args, id: 10 });
      if (method === "DELETE") faqs = faqs.filter((f) => String(f.id) !== id);
      if (method === "PATCH")
        Object.assign(
          faqs.find((f) => String(f.id) === id),
          args,
        );
      json = method === "GET" ? faqs : { id: id || 10 };
    }
    await route.fulfill({ json });
  });
  const go = (name) => p.goto("http://127.0.0.1:5200/" + name + ".html");
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await p.evaluate(() => {
        scrollTo(0, 0);
        return document.fonts.ready;
      });
      await p.screenshot({
        path: "../ByteHub-" + name + ".png",
        fullPage: true,
      });
    }
  };
  async function widths(name) {
    for (const width of [1440, 390, 320]) {
      await p.setViewportSize({ width, height: width === 1440 ? 920 : 844 });
      const delta = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert(delta <= 1, name + " overflow at " + width + " by " + delta);
    }
    await p.setViewportSize({ width: 1440, height: 920 });
  }
  for (const name of ["about", "privacy", "terms", "contact", "faq"]) {
    await go(name);
    await p.waitForSelector("#siteLinks");
    await widths(name);
    if (name === "about") await shot("About");
    if (name === "contact") {
      await shot("Contact");
      for (const [id, value] of Object.entries({
        name: "Test Buyer",
        email: "buyer@example.test",
        subject: " Order ",
        message: "Please check the order.",
      }))
        await p.fill("#contact-" + id, value);
      await p.fill("#contact-message", "             ");
      await p.click("#contact-form button");
      await p.waitForSelector("#feedbackToast[data-type=error]");
      assert.equal(contact, undefined);
      await p.fill("#contact-message", "Please check the order.");
      await p.click("#contact-form button");
      await p.waitForSelector("#feedbackToast[data-type=success]");
      assert.equal(contact.subject, "Order");
    }
  }
  await p.locator("#answers summary").first().click();
  await shot("Help");
  await p.fill("#faqSearch", "tracking");
  assert.equal(await p.locator("#answers details").count(), 1);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click("#explore");
  await p.waitForSelector("#siteLinks.expanded");
  await shot("Mobile-Menu");
  await p.keyboard.press("Escape");
  assert.equal(await p.getAttribute("#explore", "aria-expanded"), "false");
  for (const name of [
    "admin-categories",
    "admin-users",
    "admin-faqs",
    "admin-orders",
  ]) {
    await go(name);
    await p.waitForSelector("#work");
    await widths(name);
    if (name === "admin-users") {
      await p.getByText("Make admin").click();
      await p.keyboard.press("Escape");
      assert.equal(client.is_admin, false);
      await p.getByText("Make admin").click();
      await p.click(".bhDialog .accept");
      await p.getByText("Remove admin").waitFor();
    }
    if (name === "admin-faqs") {
      await p.click("#actions button");
      await p.getByLabel("Question", { exact: true }).fill("A test question");
      await p.getByLabel("Answer", { exact: true }).fill("Example answer");
      await p.getByText("Save FAQ").click();
      const item = p.locator(".faqRow").filter({ hasText: "A test question" });
      await item.getByText("Edit").click();
      await p.getByLabel("Answer", { exact: true }).fill("Updated answer");
      await p.getByText("Save FAQ").click();
      await item.getByText("Updated answer").waitFor();
      await item.getByText("Delete").click();
      await p.click(".bhDialog .accept");
      await item.waitFor({ state: "detached" });
    }
  }
  await shot("Order-Management");
  await p.locator(".entry button").first().click();
  await p.getByText("Order details").waitFor();
  await p.keyboard.press("Escape");
  await p.locator(".entry select").first().selectOption("shipped");
  await p.getByLabel("Carrier tracking reference").fill("TEST-123");
  await p.click(".bhDialog .accept");
  await p.getByText("Order status updated.").waitFor();
  assert.equal(orders[0].tracking_number, "TEST-123");
  assert.deepEqual(errors, []);
  console.log(
    "Passed desktop and mobile layout, menu, support, FAQ management, user roles and order tracking.",
  );
} finally {
  await browser.close();
  await server.close();
}
