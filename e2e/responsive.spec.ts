import { expect } from "@playwright/test";
import { test, buildChatSSEBody } from "./fixtures";
import { mockTurnstile, waitForHydration, selectAgent, sendMessage, waitForStreamComplete } from "./helpers";

test.describe("Mobile — site chrome and content pages", () => {
  test.use({ hasTouch: true });
  const MOBILE_PAGES = ["/", "/docs/", "/news/", "/studio/", "/studio/workspaces/"];

  for (const width of [360, 430]) {
    test(`content pages do not overflow horizontally at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const path of MOBILE_PAGES) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const overflows = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflows, `${path} overflows at ${width}px`).toBeFalsy();
      }
    });
  }

  test("navbar controls and drawer rows meet the minimum touch size", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");

    const search = await page.getByRole("button", { name: "Search pages and agents" }).boundingBox();
    const burger = await page.getByRole("button", { name: "Toggle menu" }).boundingBox();
    expect(search!.width).toBeGreaterThanOrEqual(44);
    expect(search!.height).toBeGreaterThanOrEqual(44);
    expect(burger!.width).toBeGreaterThanOrEqual(44);
    expect(burger!.height).toBeGreaterThanOrEqual(44);

    await page.getByRole("button", { name: "Toggle menu" }).click();
    for (const label of ["Home", "Getting started", "Docs", "Academy", "News", "Releases"]) {
      const row = await page.getByRole("link", { name: label, exact: true }).last().boundingBox();
      expect(row!.height, `${label} row is too short`).toBeGreaterThanOrEqual(44);
    }
    const studioRow = await page.getByRole("link", { name: /^Studio/ }).last().boundingBox();
    expect(studioRow!.height, "Studio row is too short").toBeGreaterThanOrEqual(44);
  });

  test("help tips open on tap", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const help = page.getByRole("button", { name: /^Help: All 20 Society members/ });
    const tip = page
      .getByRole("tooltip")
      .filter({ hasText: "All 20 Society members available" })
      .first();
    // A synthetic touch can be swallowed while Mantine attaches its floating
    // tooltip handlers; retry the gesture before treating it as broken.
    await expect(async () => {
      await help.tap();
      await expect(tip).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15000 });
  });

  test("workspace instructions stay reachable after selecting an agent", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/studio/workspaces");
    await page.getByRole("button", { name: /The Reviewer/ }).first().click();

    const instruction = await page.getByLabel("Instruction").boundingBox();
    const start = await page.getByRole("button", { name: "Start Workspace" }).boundingBox();
    expect(instruction!.y + instruction!.height).toBeLessThanOrEqual(740);
    expect(start!.y + start!.height).toBeLessThanOrEqual(740);
  });
});

test.describe("Playground — Responsive Layout", () => {
  async function setup(page: import("@playwright/test").Page, width: number, height: number, clearStorage: () => Promise<void>) {
    await page.setViewportSize({ width, height });
    await page.goto("/studio/playground");
    await mockTurnstile(page);
    await page.reload();
    await waitForHydration(page);
    await clearStorage();
    await page.reload();
    await waitForHydration(page);
  }

  test("config opens in the bottom sheet on mobile, no in-page overlay", async ({ page, clearStorage }) => {
    await setup(page, 375, 812, clearStorage);
    // The desktop sidebar plus its header toggle are desktop-only on mobile.
    await expect(page.getByRole("button", { name: "Open config panel" })).toBeHidden();
    const backdrop = page.locator(".fixed.inset-0.bg-black\\/50");
    await expect(backdrop).toBeHidden();

    const configBtn = page.getByRole("button", { name: "Config", exact: true });
    await expect(configBtn).toBeVisible();
    // next dev's Dev Tools portal overlays the bottom bar and intercepts the click point,
    // so dispatch the click on the element itself
    await configBtn.dispatchEvent("click");
    await expect(page.getByText("Agent Configuration")).toBeVisible({ timeout: 10000 });
  });

  test("mobile agent selector visible when no agent selected", async ({ page, clearStorage }) => {
    await setup(page, 375, 812, clearStorage);
    const mobileSelect = page.getByLabel("Select an agent").first();
    await expect(mobileSelect).toBeVisible({ timeout: 10000 });
  });

  test("composer stays fully visible and usable above the fixed bottom bar", async ({ page, clearStorage }) => {
    await setup(page, 360, 740, clearStorage);
    await page.route("**/api/studio/chat/**", (route) =>
      route.fulfill({
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
        body: buildChatSSEBody(["ok"]),
      }),
    );
    await selectAgent(page, "the-scribe");

    const textarea = page.locator("textarea[placeholder='Type a message...']");
    await expect(textarea).toBeVisible({ timeout: 10000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const bar = page.locator("div.fixed.bottom-0.left-0.right-0");
    const textareaBox = await textarea.boundingBox();
    const barBox = await bar.boundingBox();
    expect(textareaBox).not.toBeNull();
    expect(barBox).not.toBeNull();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    // The composer must sit entirely above the bottom bar so the send button stays tappable.
    expect(textareaBox!.y + textareaBox!.height).toBeLessThanOrEqual(barBox!.y + 1);
  });

  test("long assistant content does not overflow the mobile viewport", async ({ page, clearStorage }) => {
    await setup(page, 375, 812, clearStorage);
    const longCode = "A".repeat(600);
    await page.route("**/api/studio/chat/**", (route) =>
      route.fulfill({
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
        body: buildChatSSEBody([
          'Here is a long code block:\n\n```\n' + longCode + '\n```\nFin.',
        ]),
      }),
    );
    await selectAgent(page, "the-scribe");
    await sendMessage(page, "show the long block");
    await waitForStreamComplete(page);

    const overflowsPage = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowsPage).toBeFalsy();

    // The code block scrolls internally rather than forcing the page wide.
    const pre = page.locator("pre").first();
    await expect(pre).toBeVisible();
    const preBox = await pre.boundingBox();
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    expect(preBox!.width).toBeLessThanOrEqual(viewportWidth);
  });

  test("config panel side-by-side on desktop", async ({ page, clearStorage }) => {
    await setup(page, 1280, 720, clearStorage);
    await expect(page.locator("text=Agent Configuration")).toBeVisible({ timeout: 10000 });
  });

  test("no backdrop overlay on desktop", async ({ page, clearStorage }) => {
    await setup(page, 1280, 720, clearStorage);
    const backdrop = page.locator(".fixed.inset-0.bg-black\\/50");
    await expect(backdrop).toBeHidden();
  });

  test("toggle button opens and closes config panel", async ({ page, clearStorage }) => {
    await setup(page, 1280, 720, clearStorage);
    const toggleBtn = page.locator("button[aria-label='Close config panel']");
    await expect(toggleBtn).toBeVisible({ timeout: 10000 });

    await toggleBtn.click();
    await page.waitForTimeout(500);
    await expect(page.locator("text=Agent Configuration")).not.toBeVisible();
  });
});