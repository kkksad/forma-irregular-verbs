const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

const STORAGE_KEY = "forma-irregular-verbs-v1";

function collectErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function startTriples(page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator("#tab-triples").click();
  await expect(page.locator("#panel-triples .practice-start")).toBeVisible();
  await page.locator('#panel-triples [data-action="triple-start"]').click();
  await expect(page.locator("#panel-triples .triple-option")).toHaveCount(6);
}

async function currentVerb(page) {
  return page.evaluate(() => {
    const translation = document
      .querySelector("#panel-triples .triple-prompt-word")
      .textContent.trim();
    const verb = window.FORMA_VERBS.find((item) => item.translation === translation);
    if (!verb) return null;
    return { number: verb.number, inf: verb.inf, past: verb.past, pp: verb.pp };
  });
}

async function pickForm(page, roleKey, form) {
  const options = page.locator(`#panel-triples .triple-option[data-role-key="${roleKey}"]`);
  const count = await options.count();
  for (let index = 0; index < count; index += 1) {
    const text = (await options.nth(index).locator(".triple-form").textContent()).trim();
    if (text === form) {
      await options.nth(index).click();
      return true;
    }
  }
  return false;
}

async function pickCorrectForms(page, verb) {
  expect(await pickForm(page, "inf", verb.inf)).toBe(true);
  expect(await pickForm(page, "past", verb.past)).toBe(true);
  expect(await pickForm(page, "pp", verb.pp)).toBe(true);
}

async function checkAnswer(page) {
  const check = page.locator('#panel-triples [data-action="triple-check"]');
  await expect(check).toBeEnabled();
  await check.click();
  await expect(page.locator("#panel-triples .feedback")).toBeVisible();
}

async function startEndless(page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator("#tab-triples").click();
  await expect(page.locator('#panel-triples [data-action="triple-start-endless"]')).toBeVisible();
  await page.locator('#panel-triples [data-action="triple-start-endless"]').click();
  await expect(page.locator("#panel-triples .triple-option")).toHaveCount(6);
  await expect(page.locator("#panel-triples .endless-stats")).toBeVisible();
}

async function pickIncorrectForms(page, verb) {
  const correct = { inf: verb.inf, past: verb.past, pp: verb.pp };
  for (const roleKey of ["inf", "past", "pp"]) {
    const options = page.locator(`#panel-triples .triple-option[data-role-key="${roleKey}"]`);
    const count = await options.count();
    let picked = false;
    for (let index = 0; index < count; index += 1) {
      const text = (await options.nth(index).locator(".triple-form").textContent()).trim();
      if (text !== correct[roleKey]) {
        await options.nth(index).click();
        picked = true;
        break;
      }
    }
    expect(picked).toBe(true);
  }
}

test("shows a Russian word, offers six forms and requires exactly three choices", async ({ page }) => {
  const errors = collectErrors(page);
  await startTriples(page);

  await expect(page.locator("#panel-triples .triple-prompt-label")).toHaveText("Русское слово");
  await expect(page.locator("#panel-triples .triple-role")).toHaveCount(6);
  await expect(page.locator('#panel-triples .triple-option[data-role-key="inf"]')).toHaveCount(2);
  await expect(page.locator('#panel-triples .triple-option[data-role-key="past"]')).toHaveCount(2);
  await expect(page.locator('#panel-triples .triple-option[data-role-key="pp"]')).toHaveCount(2);

  const check = page.locator('#panel-triples [data-action="triple-check"]');
  await expect(check).toBeDisabled();
  await expect(page.locator("#panel-triples .triple-counter")).toHaveText("Выбрано 0 из 3");

  const verb = await currentVerb(page);
  expect(verb).not.toBeNull();
  expect(await pickForm(page, "inf", verb.inf)).toBe(true);
  await expect(page.locator("#panel-triples .triple-counter")).toHaveText("Выбрано 1 из 3");
  await expect(page.locator("#panel-triples .triple-option.is-selected")).toHaveCount(1);
  await expect(check).toBeDisabled();

  await pickForm(page, "past", verb.past);
  await pickForm(page, "pp", verb.pp);
  await expect(page.locator("#panel-triples .triple-option.is-selected")).toHaveCount(3);
  await expect(page.locator("#panel-triples .triple-option:not(.is-selected)")).toHaveCount(3);
  const unselectedAreDisabled = await page
    .locator("#panel-triples .triple-option:not(.is-selected)")
    .evaluateAll((options) => options.every((option) => option.disabled));
  expect(unselectedAreDisabled).toBe(true);
  await expect(check).toBeEnabled();

  expect(errors).toEqual([]);
});

test("completes a perfect round, stores the best score and restores the mode after reload", async ({ page }) => {
  const errors = collectErrors(page);
  await startTriples(page);

  for (let index = 0; index < 10; index += 1) {
    const verb = await currentVerb(page);
    expect(verb).not.toBeNull();
    await pickCorrectForms(page, verb);
    await checkAnswer(page);
    await expect(page.locator("#panel-triples .feedback-title")).toContainText("Верно");
    await page.locator('#panel-triples [data-action="triple-next"]').click();
  }

  await expect(page.locator("#triple-result-title")).toHaveText("Идеально. Три формы на месте.");
  await expect(page.locator("#panel-triples .result-best")).toContainText("10 / 10");

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.mode).toBe("triples");
  expect(stored.tripleBest.part1).toBe(10);

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#tab-triples")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#panel-triples .practice-start")).toBeVisible();
  await expect(page.locator("#panel-triples .practice-best")).toContainText("Лучший результат: 10 / 10");
  expect(errors).toEqual([]);
});

test("shows wrong choices, reveals all three correct forms and counts a failed question", async ({ page }) => {
  const errors = collectErrors(page);
  await startTriples(page);

  const firstVerb = await currentVerb(page);
  expect(firstVerb).not.toBeNull();
  await pickCorrectForms(page, firstVerb);

  const wrongIndex = await page.evaluate((pp) => {
    const options = [...document.querySelectorAll("#panel-triples .triple-option")];
    return options.findIndex(
      (option) =>
        option.dataset.roleKey === "pp" &&
        option.querySelector(".triple-form").textContent.trim() !== pp
    );
  }, firstVerb.pp);

  // Deselect the correct participle and choose the wrong option in that role.
  expect(await wrongIndex).toBeGreaterThanOrEqual(0);
  expect(await pickForm(page, "pp", firstVerb.pp)).toBe(true);
  await page.locator("#panel-triples .triple-option").nth(wrongIndex).click();
  await checkAnswer(page);

  await expect(page.locator("#panel-triples .feedback-title")).toHaveText("Не совсем.");
  await expect(page.locator("#panel-triples .triple-option.is-wrong")).toHaveCount(1);
  await expect(page.locator("#panel-triples .triple-option.is-correct")).toHaveCount(3);
  await expect(page.locator("#panel-triples .feedback-detail")).toContainText(firstVerb.inf);
  await page.locator('#panel-triples [data-action="triple-next"]').click();

  for (let index = 1; index < 10; index += 1) {
    const verb = await currentVerb(page);
    expect(verb).not.toBeNull();
    await pickCorrectForms(page, verb);
    await checkAnswer(page);
    await page.locator('#panel-triples [data-action="triple-next"]').click();
  }

  await expect(page.locator("#triple-result-title")).toBeVisible();
  await expect(page.locator("#panel-triples .result-wrong")).toContainText(firstVerb.inf);
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.tripleBest.part1).toBe(9);
  expect(errors).toEqual([]);
});

test("triple mode and its checked state pass an axe accessibility check", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator("#tab-triples").click();

  const audit = async () => {
    const results = await new AxeBuilder({ page }).analyze();
    const details = results.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    }));
    expect(details).toEqual([]);
  };

  await audit();
  await page.locator('#panel-triples [data-action="triple-start"]').click();
  await audit();
  const verb = await currentVerb(page);
  await pickCorrectForms(page, verb);
  await checkAnswer(page);
  await audit();
  expect(errors).toEqual([]);
});

test("endless mode keeps generating questions past ten, stores the best streak and stops with a summary", async ({ page }) => {
  const errors = collectErrors(page);
  await startEndless(page);

  await expect(page.locator("#panel-triples .quiz-progress")).toHaveCount(0);
  await expect(page.locator("#panel-triples .quiz-kicker")).toContainText("Бесконечный");

  for (let index = 0; index < 11; index += 1) {
    const verb = await currentVerb(page);
    expect(verb).not.toBeNull();
    await pickCorrectForms(page, verb);
    await checkAnswer(page);
    await expect(page.locator("#panel-triples .feedback-title")).toContainText("Верно");

    if (index < 10) {
      await page.locator('#panel-triples [data-action="triple-next"]').click();
      await expect(page.locator("#panel-triples .triple-option")).toHaveCount(6);
      await expect(page.locator("#triple-result-title")).toHaveCount(0);
    }
  }

  await expect(page.locator("#panel-triples .endless-stats")).toContainText("Серия: 11");
  await expect(page.locator("#panel-triples .endless-stats")).toContainText("Верно: 11 / 11");
  await page.locator('#panel-triples [data-action="triple-stop"]').click();
  await expect(page.locator("#triple-endless-result-title")).toHaveText("Сильная сессия.");
  await expect(page.locator("#panel-triples .result-score strong")).toHaveText("11");

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.tripleStreakBest.part1).toBe(11);

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#panel-triples .practice-start")).toBeVisible();
  await expect(page.locator("#panel-triples .endless-best")).toContainText("Лучшая серия: 11");
  expect(errors).toEqual([]);
});

test("endless mode resets the current streak after a mistake but keeps the session best", async ({ page }) => {
  const errors = collectErrors(page);
  await startEndless(page);

  for (let index = 0; index < 2; index += 1) {
    const verb = await currentVerb(page);
    expect(verb).not.toBeNull();
    await pickCorrectForms(page, verb);
    await checkAnswer(page);
    await expect(page.locator("#panel-triples .feedback-title")).toContainText("Верно");
    await page.locator('#panel-triples [data-action="triple-next"]').click();
  }

  const failedVerb = await currentVerb(page);
  expect(failedVerb).not.toBeNull();
  await pickIncorrectForms(page, failedVerb);
  await checkAnswer(page);

  await expect(page.locator("#panel-triples .feedback-title")).toHaveText("Не совсем.");
  await expect(page.locator("#panel-triples .endless-stats")).toContainText("Серия: 0");
  await expect(page.locator("#panel-triples .endless-stats")).toContainText("Верно: 2 / 3");

  await page.locator('#panel-triples [data-action="triple-stop"]').click();
  await expect(page.locator("#triple-endless-result-title")).toHaveText("Сессия завершена.");
  await expect(page.locator("#panel-triples .result-score strong")).toHaveText("2");

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.tripleStreakBest.part1).toBe(2);
  expect(errors).toEqual([]);
});

test("endless mode and its summary pass an axe accessibility check", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator("#tab-triples").click();

  const audit = async () => {
    const results = await new AxeBuilder({ page }).analyze();
    const details = results.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    }));
    expect(details).toEqual([]);
  };

  await audit();
  await page.locator('#panel-triples [data-action="triple-start-endless"]').click();
  await audit();
  const verb = await currentVerb(page);
  await pickCorrectForms(page, verb);
  await checkAnswer(page);
  await audit();
  await page.locator('#panel-triples [data-action="triple-stop"]').click();
  await audit();
  expect(errors).toEqual([]);
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("triple and endless modes fit the viewport", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/", { waitUntil: "networkidle" });
    await page.locator("#tab-triples").click();
    await expect(page.locator("#panel-triples .practice-actions .btn")).toHaveCount(2);

    let overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBe(overflow.clientWidth);

    await page.locator('#panel-triples [data-action="triple-start-endless"]').click();
    await expect(page.locator("#panel-triples .triple-option")).toHaveCount(6);
    const verb = await currentVerb(page);
    expect(verb).not.toBeNull();
    await pickCorrectForms(page, verb);
    await checkAnswer(page);

    overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBe(overflow.clientWidth);
    await expect(page.locator('#panel-triples [data-action="triple-stop"]')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
