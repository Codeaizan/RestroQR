import { expect, test } from "@playwright/test";

test("a waiter seats a party and a guest order reaches checkout", async ({ browser, baseURL }) => {
  const counterContext = await browser.newContext({ baseURL });
  const kitchenContext = await browser.newContext({ baseURL });
  const waiterContext = await browser.newContext({ baseURL, viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const guestContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const counter = await counterContext.newPage();
    const kitchen = await kitchenContext.newPage();
    const waiter = await waiterContext.newPage();
    const guest = await guestContext.newPage();
    await counter.goto("/staff/sign-in");
    await counter.getByRole("button", { name: "Counter manager" }).click();
    await expect(counter.getByRole("heading", { name: "Floor plan", exact: true })).toBeVisible();

    const suffix = Date.now().toString(36);
    const id = "qa-" + suffix;
    const label = "Table " + id;
    await counter.getByRole("link", { name: "Edit floor plan" }).click();
    await counter.getByRole("button", { name: "Add table" }).click();
    await counter.getByLabel(/^Table ID/).fill("QA " + suffix);
    await counter.getByLabel("Display label").fill(label);
    await counter.getByLabel("Section").fill("Test Veranda");
    await counter.getByLabel("Maximum seats").fill("6");
    await counter.getByRole("button", { name: "Publish layout" }).click();
    await expect(counter.getByRole("link", { name: "Reprint table QR" })).toHaveAttribute("href", "/api/qr?table=" + id);
    const sticker = await counter.request.get("/api/qr?table=" + id);
    expect(sticker.headers()["content-type"]).toBe("image/png");

    await counter.getByRole("button", { name: "Add table" }).click();
    await counter.getByLabel(/^Table ID/).fill(id);
    await expect(counter.getByLabel(/^Table ID/)).toBeEnabled();
    await counter.getByLabel("Display label").fill("Duplicate table");
    await counter.getByRole("button", { name: "Publish layout" }).click();
    await expect(counter.getByText("That table ID is already in use. Choose a different ID.")).toBeVisible();
    await expect(counter.getByRole("button", { name: label, exact: true })).toBeVisible();

    await counter.goto("/counter/menu");
    await expect(counter.getByLabel("Inventory type")).toHaveCount(0);
    await counter.getByLabel(/Featured dish/).selectOption("dal");
    await counter.getByRole("button", { name: "Save featured dish" }).click();
    await expect(counter.getByText("Guest menu banner saved.")).toBeVisible();

    await waiter.goto("/staff/sign-in");
    await waiter.getByRole("button", { name: "Waiter", exact: true }).click();
    await expect(waiter.getByRole("heading", { name: "Tables", exact: true })).toBeVisible();
    await waiter.getByLabel(new RegExp(label)).check();
    await waiter.getByRole("button", { name: "Open visit" }).click();
    await expect(waiter.locator(".code-card strong")).toBeVisible();
    const code = (await waiter.locator(".code-card strong").innerText()).replace(/\s/g, "");
    await expect(waiter.getByRole("button", { name: /issue new code/i })).toHaveCount(0);
    const duplicateVisit = await waiter.request.post("/api/service", { data: { action: "seat", tables: [id], party: 2 } });
    expect(duplicateVisit.status()).toBe(409);
    await expect(waiter.locator(".code-card strong")).toHaveText(code.slice(0, 3) + " " + code.slice(3));

    await guest.goto("/t/" + id + "/menu");
    await expect(guest.getByRole("heading", { name: "Enter your table code" })).toBeVisible();
    await expect(guest.getByRole("navigation", { name: "Guest navigation" })).toHaveCount(0);
    const unjoined = await (await guest.request.get("/api/service?mode=guest&table=" + id)).json();
    expect(unjoined.menu).toEqual([]);
    await guest.getByLabel("Code from your waiter").fill("000000");
    await guest.getByRole("button", { name: "Open menu", exact: true }).click();
    await expect(guest.getByText(/That code didn’t work/)).toBeVisible();
    await guest.getByLabel("Code from your waiter").fill(code);
    await guest.getByRole("button", { name: "Open menu", exact: true }).click();
    await expect(guest.getByRole("heading", { name: "Dal makhani" })).toBeVisible();
    await guest.setViewportSize({ width: 320, height: 760 });
    await expect.poll(() => guest.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await guest.goto("/t/" + id + "/item/paneer");
    await guest.getByRole("radio", { name: /Full/ }).check();
    await guest.getByRole("checkbox", { name: /Extra mint dip/ }).check();
    await guest.getByLabel(/Note for the chef/).fill("No onions");
    await guest.getByRole("button", { name: "Increase Paneer tikka quantity" }).click();
    await expect(guest.getByRole("status", { name: "Paneer tikka quantity" })).toHaveText("2");
    await guest.getByRole("button", { name: /Add to cart/ }).click();
    await guest.getByRole("link", { name: /Cart/ }).click();
    await guest.getByRole("button", { name: "Decrease Paneer tikka quantity" }).click();
    await expect(guest.getByRole("status", { name: "Paneer tikka quantity" })).toHaveText("1");
    await expect.poll(() => guest.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await guest.getByRole("button", { name: /Place order/ }).click();
    await expect(guest.getByRole("heading", { name: "Order sent" })).toBeVisible();

    await kitchen.goto("/staff/sign-in");
    await kitchen.getByRole("button", { name: "Kitchen", exact: true }).click();
    const kitchenTicket = kitchen.locator(".ticket").filter({ has: kitchen.getByRole("heading", { name: label, exact: true }) });
    await expect(kitchenTicket.getByText("Chef note · No onions")).toBeVisible();
    await kitchenTicket.getByRole("button", { name: "Start" }).click();
    await kitchenTicket.getByRole("button", { name: "Mark ready" }).click();

    await waiter.goto("/waiter/pickups");
    const pickup = waiter.locator(".pickup").filter({ has: waiter.getByRole("heading", { name: label, exact: true }) });
    await pickup.getByRole("button", { name: "Mark served" }).click();
    await expect(pickup).toHaveCount(0);

    await guest.getByRole("link", { name: "Bill", exact: true }).click();
    await guest.getByRole("button", { name: "Request bill" }).click();
    await expect(waiter.getByText("1 new request", { exact: true })).toBeVisible();
    await waiter.getByRole("link", { name: "View requests", exact: true }).click();
    await expect(waiter.getByRole("button", { name: "Bill 1", exact: true })).toBeVisible();
    await expect(waiter.getByRole("option", { name: "Test Veranda (1)" })).toBeAttached();
    await expect.poll(() => waiter.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const request = waiter.locator("article").filter({ has: waiter.getByRole("heading", { name: label, exact: true }) });
    await request.getByRole("button", { name: /Review bill/ }).click();
    await waiter.getByRole("button", { name: "Finalize bill", exact: true }).click();
    await expect(guest.getByRole("link", { name: "Choose payment" })).toBeVisible();
    await expect(waiter.getByRole("button", { name: "Bill 0", exact: true })).toBeVisible();

    const staffState = await (await counter.request.get("/api/service")).json();
    const visit = staffState.state.visits.find((entry: { tables: string[] }) => entry.tables.includes(id));
    await counter.goto("/counter/payments?visit=" + visit.id);
    await counter.getByRole("combobox", { name: "Method", exact: true }).selectOption("Cash");
    await counter.getByLabel("Cash receipt or drawer reference").fill("cash-" + id);
    await counter.getByRole("checkbox", { name: /Verified the full amount/ }).check();
    await counter.getByRole("button", { name: "Confirm payment", exact: true }).click();
    await expect(counter.getByRole("button", { name: "Close paid visit" })).toBeVisible();
    await counter.getByRole("button", { name: "Close paid visit" }).click();
    await expect(counter.getByText("Closed", { exact: true }).last()).toBeVisible();
    await waiter.goto("/waiter");
    const cleaning = waiter.locator(".list-row").filter({ hasText: label });
    await cleaning.getByRole("button", { name: "Mark clean and available" }).click();
    await expect(waiter.getByLabel(new RegExp(label))).toBeVisible();
    await guest.goto("/t/" + id + "/bill");
    await guest.getByRole("link", { name: "View paid receipt" }).click();
    await expect(guest.getByText("Balance due ₹0")).toBeVisible();
  } finally {
    await Promise.all([counterContext.close(), kitchenContext.close(), waiterContext.close(), guestContext.close()]);
  }
});
