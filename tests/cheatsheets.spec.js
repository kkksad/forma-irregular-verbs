const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

function collectErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

test("print cheat sheets include all datasets, PDF files and print controls", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/cheatsheets.html", { waitUntil: "networkidle" });

  await expect(page).toHaveTitle(/Шпоры для печати/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Шпоры для печати");
  await expect(page.locator(".sheet")).toHaveCount(5);
  await expect(page.locator(".iv-entry")).toHaveCount(88);
  await expect(page.locator(".ac-entry")).toHaveCount(39);
  await expect(page.locator(".past-rule")).toHaveCount(5);

  await expect(page.locator("#irregular-1")).toContainText("arise");
  await expect(page.locator("#irregular-1")).toContainText("browbeat");
  await expect(page.locator("#irregular-2")).toContainText("write");
  await expect(page.locator("#academic-1")).toContainText("discipline");
  await expect(page.locator("#academic-2")).toContainText("emphasise");
  await expect(page.locator("#past-1")).toContainText("Past Perfect Continuous");

  const hrefs = await page
    .locator(".pdf-list a")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(hrefs).toHaveLength(6);
  for (const href of hrefs) {
    const response = await page.request.get(`/${href}`);
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["content-type"]).toContain("pdf");
  }

  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((violation) => violation.id)).toEqual([]);
  expect(errors).toEqual([]);

  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator('.site-footer a[href="cheatsheets.html"]')).toBeVisible();
});

test("mini cheat sheet keeps all three datasets on one landscape page", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/mini-cheatsheet.html", { waitUntil: "networkidle" });

  await expect(page).toHaveTitle(/Мини-шпора/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Мини-шпора");
  await expect(page.locator(".mini-iv-entry")).toHaveCount(88);
  await expect(page.locator(".mini-ac-entry")).toHaveCount(39);
  await expect(page.locator(".mini-past-rule")).toHaveCount(5);

  const fit = await page.locator(".mini-sheet").evaluate((sheet) => ({
    scrollHeight: sheet.scrollHeight,
    clientHeight: sheet.clientHeight,
  }));
  expect(fit.scrollHeight).toBeLessThanOrEqual(fit.clientHeight + 2);

  const response = await page.request.get(
    "/docs/cheatsheets/forma-mini-cheatsheet.pdf"
  );
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["content-type"]).toContain("pdf");

  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((violation) => violation.id)).toEqual([]);

  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-toolbar")).toBeHidden();
  await expect(page.locator(".mini-screen-note")).toBeHidden();
  expect(errors).toEqual([]);
});

test("pocket cheat sheets cut into six A6 cards for the requested groups", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/pocket-cards.html", { waitUntil: "networkidle" });

  await expect(page).toHaveTitle(/Карманные шпоры/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Карманные шпоры");
  await expect(page.locator(".cut-sheet")).toHaveCount(2);
  await expect(page.locator(".pocket-card")).toHaveCount(6);
  await expect(page.locator(".pocket-card .pc-title")).toHaveText([
    "1–20",
    "21–40",
    "81–100",
    "101–129",
    "Unit 1",
    "Unit 3",
  ]);
  await expect(page.locator('.pocket-card[data-card="irregular-1"] .pc-iv-entry')).toHaveCount(20);
  await expect(page.locator('.pocket-card[data-card="irregular-2"] .pc-iv-entry')).toHaveCount(20);
  await expect(page.locator('.pocket-card[data-card="irregular-3"] .pc-iv-entry')).toHaveCount(19);
  await expect(page.locator('.pocket-card[data-card="irregular-4"] .pc-iv-entry')).toHaveCount(29);
  await expect(page.locator('.pocket-card[data-card="academic-1"] .pc-ac-entry')).toHaveCount(20);
  await expect(page.locator('.pocket-card[data-card="academic-3"] .pc-ac-entry')).toHaveCount(19);
  await expect(page.locator(".pc-iv-entry")).toHaveCount(88);
  await expect(page.locator(".pc-ac-entry")).toHaveCount(39);
  await expect(page.locator("main")).not.toContainText("Past Tenses");

  const fits = await page.locator(".pocket-card").evaluateAll((cards) =>
    cards.every((card) => {
      const list = card.querySelector(".pc-list");
      const lastEntry = [...card.querySelectorAll(".pc-iv-entry, .pc-ac-entry")].at(-1);
      return (
        list &&
        lastEntry &&
        lastEntry.getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom + 1
      );
    })
  );
  expect(fits).toBe(true);

  for (const file of [
    "forma-pocket-cards.pdf",
    "forma-pocket-irregular.pdf",
    "forma-pocket-academic.pdf",
  ]) {
    const response = await page.request.get(`/docs/cheatsheets/${file}`);
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["content-type"]).toContain("pdf");
  }

  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((violation) => violation.id)).toEqual([]);

  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-toolbar")).toBeHidden();
  await expect(page.locator(".sheet-label").first()).toBeHidden();
  expect(errors).toEqual([]);
});

test("individual sheet filter and print mode hide screen chrome", async ({ page }) => {
  await page.goto("/cheatsheets.html?sheet=irregular", { waitUntil: "networkidle" });
  await expect(page.locator(".sheet")).toHaveCount(2);
  await expect(page.locator(".iv-entry")).toHaveCount(88);
  await expect(page.locator(".ac-entry")).toHaveCount(0);
  await expect(page.locator(".past-rule")).toHaveCount(0);
  await expect(page.locator(".print-toolbar")).toBeVisible();
  await expect(page.locator("[data-print]")).toBeVisible();

  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-toolbar")).toBeHidden();
  await expect(page.locator(".screen-intro")).toBeHidden();
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("cheat sheet hub stays within the phone viewport", async ({ page }) => {
    await page.goto("/cheatsheets.html", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".print-toolbar")).toBeVisible();
    await expect(page.locator("#irregular-1 .iv-entry").first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
    ).toBe(0);
  });
});
