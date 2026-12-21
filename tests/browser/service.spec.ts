import { expect, test } from "@playwright/test";

test("a waiter seats a party and a guest order reaches checkout", async ({ browser, baseURL }) => {
  const counterContext = await browser.newContext({ baseURL });
  const kitchenContext = await browser.newContext({ baseURL });
  const waiterContext = await browser.newContext({ baseURL });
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
    await waiter.goto("/staff/sign-in");
    await waiter.getByRole("button", { name: "Waiter", exact: true }).click();
    await expect(waiter.getByRole("heading", { name: "Tables", exact: true })).toBeVisible();
    await waiter.getByLabel(new RegExp(label)).check();
    await waiter.getByRole("button", { name: "Open visit" }).click();
    await expect(waiter.locator(".code-card strong")).toBeVisible();
    const code = (await waiter.locator(".code-card strong").innerText()).replace(/\s/g, "");

    await guest.goto("/t/" + id + "/join");
    await guest.getByLabel("Code from your waiter").fill(code);
    await guest.getByRole("button", { name: "Join table", exact: true }).click();
    await expect(guest.getByRole("heading", { name: "Butter chicken" })).toBeVisible();
    await guest.goto("/t/" + id + "/item/paneer");
    await guest.getByRole("radio", { name: /Full/ }).check();
    await guest.getByRole("checkbox", { name: /Extra mint dip/ }).check();
    await guest.getByLabel(/Note for the chef/).fill("No onions");
    await guest.getByRole("button", { name: /Add to cart/ }).click();
    await guest.getByRole("link", { name: /View cart/ }).click();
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
    await waiter.goto("/waiter/requests");
    const request = waiter.locator("article").filter({ has: waiter.getByRole("heading", { name: label, exact: true }) });
    await request.getByRole("button", { name: /Review bill/ }).click();
    await waiter.getByRole("button", { name: "Finalize bill", exact: true }).click();
    await expect(guest.getByRole("link", { name: "Choose payment" })).toBeVisible();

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
    await guest.goto("/t/" + id + "/bill");
    await guest.getByRole("link", { name: "View paid receipt" }).click();
    await expect(guest.getByText("Balance due ₹0")).toBeVisible();
  } finally {
    await Promise.all([counterContext.close(), kitchenContext.close(), waiterContext.close(), guestContext.close()]);
  }
});
