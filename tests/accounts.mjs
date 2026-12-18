import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-only";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5199 },
  envDir: false,
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 930 },
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.error(e.message);
  });
  page.setDefaultTimeout(18000);
  const user = {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    email: "amal@example.test",
    email_confirmed_at: "2026-12-14T08:00:00Z",
    last_sign_in_at: "2026-12-18T04:55:00Z",
  };
  const profile = {
    id: user.id,
    full_name: "Amal Silva",
    phone: "",
    address: "",
    is_admin: false,
  };
  let addresses = [],
    updated = 0,
    recover = 0,
    resend = 0;
  const orders = ["shipped", "processing", "delivered"].map((status, i) => ({
    id: 47852643 + i + "-example",
    status,
    total_amount: [59900, 38900, 54900][i],
    created_at: "2026-12-" + (17 - i) + "T06:00:00Z",
    tracking_number: i === 0 ? "BH1023" : null,
    order_items: [
      {
        id: String(i),
        quantity: 1,
        unit_price: [59900, 38900, 54900][i],
        product_name: ["AMD Ryzen 5 7600", "Corsair Vengeance", "AOC 24G4"][i],
      },
    ],
  }));
  await page.route("https://fixture.supabase.co/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      table = url.pathname.split("/").pop();
    const method = req.method(),
      body = req.postData() ? req.postDataJSON() : {};
    let json = [];
    if (table === "signup") json = { ...user, email_confirmed_at: null };
    if (table === "token")
      json = {
        access_token: "test-session",
        refresh_token: "test-refresh",
        expires_in: 3600,
        token_type: "bearer",
        user,
      };
    if (table === "user") {
      json = user;
      if (method === "PUT") updated++;
    }
    if (table === "recover") {
      recover++;
      json = {};
    }
    if (table === "resend") {
      resend++;
      json = {};
    }
    if (table === "user_profiles") {
      if (method === "PATCH") Object.assign(profile, body);
      json = profile;
    }
    if (table === "orders") json = orders;
    if (table === "saved_addresses") {
      if (method === "GET") json = addresses;
      else {
        json = { id: "addr1", ...body };
        addresses = method === "DELETE" ? [] : [json];
      }
    }
    await route.fulfill({ json });
  });
  const go = (p) => page.goto(server.resolvedUrls.local[0] + p);
  const member = page.locator("#member");
  const fill = (name, v) => member.locator('[name="' + name + '"]').fill(v);
  const button = (name) =>
    member.getByRole("button", { name, exact: true }).click();
  const wait = (t) => member.getByText(t, { exact: false }).first().waitFor();
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: "../" + name + ".png", fullPage: true });
    }
  };
  const pwd = "Example-long-34!";
  await go("dashboard.html");
  await page.waitForURL("**/login.html?next=overview");
  await wait("Welcome back");
  await shot("ByteHub-Login");
  await go("register.html");
  await fill("email", user.email);
  await fill("full_name", profile.full_name);
  await fill("password", pwd);
  await fill("confirm", pwd + "x");
  await button("Create account");
  await wait("Passwords do not match");
  await fill("confirm", pwd);
  await button("Create account");
  await wait("Check your inbox");
  await button("Resend confirmation");
  await wait("If confirmation is pending");
  assert.equal(resend, 1);
  await go("forgot-password.html");
  await fill("email", user.email);
  await button("Send reset link");
  await wait("Check your inbox");
  assert.equal(recover, 1);
  await go("reset-password.html");
  await wait("invalid or expired");
  await go(
    "reset-password.html#access_token=sample&refresh_token=refresh&expires_in=3600&token_type=bearer&type=recovery",
  );
  await fill("password", pwd);
  await fill("confirm", pwd);
  await button("Save password");
  await wait("Password updated");
  assert.equal(updated, 1);
  console.log(
    "Guest protection, registration, confirmation resend and password recovery passed",
  );
  await go("login.html");
  await fill("email", user.email);
  await fill("password", pwd);
  await button("Sign in");
  await wait("Welcome, Amal");
  await shot("ByteHub-Dashboard");
  assert.equal(await member.getByText("Admin panel").count(), 0);
  await go("dashboard.html#profile");
  await fill("phone", "0770000000");
  await button("Save profile");
  await wait("Profile saved");
  assert.equal(profile.phone, "0770000000");
  await go("dashboard.html#addresses");
  await fill("label", "Home");
  await fill("address", "Colombo 07");
  await button("Save address");
  await button("Use for delivery");
  await wait("Checkout address updated");
  assert.equal(profile.address, "Colombo 07");
  await button("Edit");
  await fill("address", "Colombo 03");
  await button("Save address");
  await wait("Colombo 03");
  page.once("dialog", (d) => d.accept());
  await button("Delete");
  await wait("Saved address deleted");
  assert.equal(addresses.length, 0);
  await go("dashboard.html#security");
  await fill("current", pwd);
  await fill("password", pwd + "a");
  await fill("confirm", pwd + "a");
  await button("Update password");
  await wait("Password updated");
  assert.equal(updated, 2);
  await button("Sign out other devices");
  await wait("Other sessions");
  await go("verify.html");
  await wait("Email verified");
  await go("reset-password.html");
  await wait("invalid or expired");
  await page.setViewportSize({ width: 390, height: 844 });
  await go("orders.html");
  await wait("Order history");
  await member.locator("summary").first().click();
  await wait("BH1023");
  await shot("ByteHub-Orders");
  await member.locator("select").selectOption("delivered");
  assert.equal(await member.locator("details").count(), 1);
  assert.ok(await member.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
  await button("Sign out");
  await page.waitForURL("**/login.html");
  assert.deepEqual(errors, []);
  console.log(
    "Profile, addresses, password change, sessions, order filtering and mobile tracking passed",
  );
} finally {
  await browser.close();
  await server.close();
}
