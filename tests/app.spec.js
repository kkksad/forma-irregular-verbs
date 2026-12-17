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

async function seedStorage(page, overrides) {
  const seed = {
    range: "part1",
    mode: "cards",
    known: [],
    quizBest: {},
    tripleBest: {},
    tripleStreakBest: {},
    writeBest: {},
    writeStreakBest: {},
    errorData: {},
    errorFormat: "write",
    errorTargets: { part1: 10, part2: 10, all: 10 },
    ...overrides,
  };
  await page.evaluate(
    ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
    { key: STORAGE_KEY, value: seed }
  );
  await page.reload({ waitUntil: "domcontentloaded" });
}

async function verbFromPrompt(page, panel = "#panel-write") {
  const translation = (await page.locator(`${panel} .writing-prompt-word`).innerText()).trim();
  return page.evaluate((needle) => {
    const verb = window.FORMA_VERBS.find((item) => item.translation === needle);
    if (!verb) return null;
    const first = (value) => value.split("/")[0].split(",")[0].trim();
    return {
      number: verb.number,
      inf: first(verb.inf),
      past: first(verb.past),
      pp: first(verb.pp),
      translation: verb.translation,
    };
  }, translation);
}

async function startEndlessWriting(page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator("#tab-write").click();
  await expect(page.locator('#panel-write [data-action="write-start-endless"]')).toBeVisible();
  await page.locator('#panel-write [data-action="write-start-endless"]').click();
  await expect(page.locator("#write-inf")).toBeVisible();
  await expect(page.locator("#panel-write .endless-stats")).toBeVisible();
}

async function fillWritingForms(page, verb, prefix = "write") {
  await page.locator(`#${prefix}-inf`).fill(verb.inf);
  await page.locator(`#${prefix}-past`).fill(verb.past);
  await page.locator(`#${prefix}-pp`).fill(verb.pp);
}

async function selectErrorTriple(page, { correct = true } = {}) {
  const data = await page.evaluate(() => {
    const translation = document
      .querySelector("#panel-errors .triple-prompt-word")
      ?.textContent.trim();
    const verb = window.FORMA_VERBS.find((item) => item.translation === translation);
    if (!verb) return null;
    return {
      number: verb.number,
      translation: verb.translation,
      inf: verb.inf,
      past: verb.past,
      pp: verb.pp,
      options: [...document.querySelectorAll("#panel-errors .triple-option")].map(
        (element, index) => ({
          index,
          role: element.querySelector(".triple-role")?.textContent.trim(),
          text: element.querySelector(".triple-form")?.textContent.trim(),
        })
      ),
    };
  });
  expect(data).not.toBeNull();
  const targets = [
    { role: "Infinitive", text: data.inf, matching: true },
    { role: "Past Simple", text: data.past, matching: true },
    { role: "Participle II", text: data.pp, matching: correct },
  ];
  for (const target of targets) {
    const option = data.options.find(
      (item) =>
        item.role === target.role &&
        (target.matching ? item.text === target.text : item.text !== target.text)
    );
    expect(option).toBeDefined();
    await page.locator(`#panel-errors .triple-option[data-option="${option.index}"]`).click();
  }
  return data;
}

test("loads the complete 88-verb dataset and core UI", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });

  await expect(page).toHaveTitle(/FORMA/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Учите формы");
  await expect(page.locator("#trainer-irregular .range-card")).toHaveCount(3);
  await expect(page.locator("#panel-cards .study-count strong")).toContainText("01");
  await expect(page.locator("#panel-cards .study-count strong")).toContainText("40");

  const data = await page.evaluate(() => window.FORMA_VERBS);
  expect(data).toHaveLength(88);
  expect(data.filter((verb) => verb.part === "part1")).toHaveLength(40);
  expect(data.filter((verb) => verb.part === "part2")).toHaveLength(48);
  expect(data.some((verb) => verb.number === 90)).toBe(false);
  expect(data.find((verb) => verb.number === 18)).toMatchObject({
    inf: "browbeat",
    past: "browbeat",
    pp: "browbeaten",
  });
  expect(data.find((verb) => verb.number === 82)).toMatchObject({
    infTr: "[rʌn]",
    pastTr: "[ræn]",
    ppTr: "[rʌn]",
  });
  expect(data.find((verb) => verb.number === 114).pastTr).toBe("[swæm]");

  expect(errors).toEqual([]);
});

test("switches range, explains the missing #90, and survives a reload", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");

  await page.locator('[data-range="part2"]').click();
  await expect(page.locator("#missingNote")).toBeVisible();
  await expect(page.locator("#missingNote")).toContainText("№ 90");
  await expect(page.locator('[data-range="part2"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#missingNote")).toContainText("48 глаголов");

  await page.locator('#panel-cards [data-action="study-flip"]').click();
  await page.locator('#panel-cards [data-action="study-know"]').click();
  await expect(page.locator(".header-progress-text strong")).toHaveText("1");

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".header-progress-text strong")).toHaveText("1");
  await expect(page.locator('[data-range="part2"]')).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("flips cards by clicking the surface, supports keyboard shortcuts and persists knowledge", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");

  // Space from the page background should not hijack normal page scrolling.
  await page.keyboard.press("Space");
  await expect(page.locator("#panel-cards .flashcard")).not.toHaveClass(/is-flipped/);

  const front = page.locator("#panel-cards .flashcard-front");
  await front.click({ position: { x: 24, y: 24 } });
  await expect(page.locator("#panel-cards .flashcard")).toHaveClass(/is-flipped/);
  await expect(front).toHaveAttribute("aria-hidden", "true");

  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".header-progress-text strong")).toHaveText("1");
  await expect(page.locator("#panel-cards .study-count strong")).toContainText("02");

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.known).toHaveLength(1);

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".header-progress-text strong")).toHaveText("1");
  expect(errors).toEqual([]);
});

test("completes the flashcard round and shows the final state", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");

  const allNumbers = await page.evaluate(() => window.FORMA_VERBS.map((verb) => verb.number));
  const onlyMissing = allNumbers.filter((number) => number !== 129);
  await seedStorage(page, { range: "all", mode: "cards", known: onlyMissing });

  await page.locator('#panel-cards [data-action="study-flip"]').click();
  await page.locator('#panel-cards [data-action="study-know"]').click();

  await expect(page.locator("#panel-cards .completion-card h3")).toHaveText("Весь список пройден.");
  await expect(page.locator(".header-progress-text strong")).toHaveText("88");
  await expect(page.locator("#panel-cards .completion-actions")).toContainText("Пройти тест");
  expect(errors).toEqual([]);
});

test("answers a full quiz round and stores the best score", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await page.locator("#tab-quiz").click();
  await page.locator('[data-action="quiz-start"]').click();

  for (let index = 0; index < 10; index += 1) {
    await page.locator("#panel-quiz .quiz-option").first().click();
    await expect(page.locator("#panel-quiz .feedback")).toBeVisible();
    await page.locator('[data-action="quiz-next"]').click();
  }

  await expect(page.locator("#quiz-result-title")).toBeVisible();
  const resultHeading = await page.locator("#quiz-result-title").innerText();
  expect(resultHeading.length).toBeGreaterThan(3);

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  const score = Number(await page.locator("#panel-quiz .result-score strong").innerText());
  expect(stored.quizBest.part1).toBe(score);

  await page.locator('[data-mode="cards"][data-scroll="true"]').click();
  await expect(page.locator("#panel-cards")).toBeVisible();
  expect(errors).toEqual([]);
});

test("checks a full writing round with three forms and stores the best score", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await page.locator("#tab-write").click();
  await page.locator('[data-action="write-start"]').click();

  for (let index = 0; index < 10; index += 1) {
    const verb = await verbFromPrompt(page);
    expect(verb).not.toBeNull();
    await page.locator("#write-inf").fill(verb.inf);
    await page.locator("#write-past").fill(verb.past);
    await page.locator("#write-pp").fill(verb.pp);
    await page.locator("#write-check").click();
    await expect(page.locator("#panel-write .writing-feedback")).toContainText("Все три формы верны");
    await page.locator('[data-action="write-next"]').click();
  }

  await expect(page.locator("#writing-result-title")).toHaveText("Идеально. Формы на месте.");
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.writeBest.part1).toBe(10);
  expect(errors).toEqual([]);
});

test("writing validation, Russian-only prompt, normalization and reveal", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await page.locator("#tab-write").click();
  await page.locator('[data-action="write-start"]').click();

  const verb = await verbFromPrompt(page);
  expect(verb).not.toBeNull();
  const prompt = page.locator("#panel-write .writing-prompt");
  await expect(prompt.locator(".card-label")).toHaveText("Русское слово");
  await expect(prompt.locator(".writing-prompt-word")).toHaveText(verb.translation);
  await expect(prompt.locator(".writing-prompt-main")).toHaveCount(0);
  await expect(prompt.locator(".audio-button")).toHaveCount(0);
  expect(await prompt.innerText()).not.toContain(verb.inf);
  await expect(page.locator("#panel-write .writing-fields input")).toHaveCount(3);
  await expect(page.locator("#panel-write .writing-fields label")).toHaveText([
    "Infinitive",
    "Past Simple",
    "Participle II",
  ]);

  await page.locator("#write-inf").press("Enter");
  await expect(page.locator("#toast")).toContainText("Впишите все три формы");

  await page.locator("#write-inf").fill(`  ${verb.inf.toUpperCase()}  `);
  await page.locator("#write-past").fill(`  ${verb.past.toUpperCase()}  `);
  await page.locator("#write-pp").fill(verb.pp.toUpperCase());
  await page.locator("#write-check").click();
  await expect(page.locator("#panel-write .writing-feedback")).toContainText("Все три формы верны");
  await page.locator('[data-action="write-next"]').click();

  await page.locator('[data-action="write-reveal"]').click();
  await expect(page.locator("#panel-write .writing-feedback")).toContainText("Правильный ответ");
  expect(errors).toEqual([]);
});

test("endless writing chain goes past ten, stores the record and offers a summary", async ({ page }) => {
  const errors = collectErrors(page);
  await startEndlessWriting(page);

  await expect(page.locator("#panel-write .quiz-progress")).toHaveCount(0);
  await expect(page.locator("#panel-write .quiz-kicker")).toContainText("Бесконечная цепочка");

  for (let index = 0; index < 11; index += 1) {
    const verb = await verbFromPrompt(page);
    expect(verb).not.toBeNull();
    await fillWritingForms(page, verb);
    await page.locator("#write-check").click();
    await expect(page.locator("#panel-write .writing-feedback")).toContainText("Все три формы верны");
    if (index < 10) {
      await page.locator('[data-action="write-next"]').click();
      await expect(page.locator("#write-inf")).toBeVisible();
      await expect(page.locator("#writing-result-title")).toHaveCount(0);
    }
  }

  await expect(page.locator("#panel-write .endless-stats")).toContainText("Цепочка: 11");
  await expect(page.locator("#panel-write .endless-stats")).toContainText("Рекорд: 11");
  await page.locator('#panel-write [data-action="write-stop"]').click();
  await expect(page.locator("#writing-endless-result-title")).toHaveText("Сильная сессия.");
  await expect(page.locator("#panel-write .result-score strong")).toHaveText("11");

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.writeStreakBest.part1).toBe(11);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#panel-write .practice-start")).toBeVisible();
  await expect(page.locator("#panel-write .endless-best")).toContainText("Рекорд цепочки: 11");
  expect(errors).toEqual([]);
});

test("endless writing chain returns to the first word after a mistake and keeps the record", async ({ page }) => {
  const errors = collectErrors(page);
  await startEndlessWriting(page);

  const firstVerb = await verbFromPrompt(page);
  await fillWritingForms(page, firstVerb);
  await page.locator("#write-check").click();
  await expect(page.locator("#panel-write .writing-feedback")).toContainText("Все три формы верны");
  await page.locator('[data-action="write-next"]').click();

  const failedVerb = await verbFromPrompt(page);
  await page.locator('[data-action="write-reveal"]').click();
  await expect(page.locator("#panel-write .writing-feedback")).toContainText("Правильный ответ");
  await expect(page.locator("#panel-write .writing-chain-note")).toContainText("Цепочка прервана");
  await expect(page.locator("#panel-write .endless-stats")).toContainText("Цепочка: 0");
  await expect(page.locator("#panel-write .endless-stats")).toContainText("Рекорд: 1");
  await expect(page.locator('#panel-write [data-action="write-next"]')).toContainText("С первого слова");

  const liveErrors = page.locator("#panel-write .writing-errors");
  await expect(liveErrors).toBeVisible();
  await expect(liveErrors).toHaveAttribute("open", "");
  await expect(liveErrors).toContainText("Список ошибок");
  await expect(liveErrors).toContainText(failedVerb.inf);

  const axeResults = await new AxeBuilder({ page }).analyze();
  expect(axeResults.violations.map((violation) => violation.id)).toEqual([]);

  await page.locator('[data-action="write-next"]').click();
  await expect(page.locator("#panel-write .writing-prompt-word")).toHaveText(firstVerb.translation);
  await expect(page.locator("#panel-write .endless-stats")).toContainText("Цепочка: 0");

  const restartedVerb = await verbFromPrompt(page);
  await fillWritingForms(page, restartedVerb);
  await page.locator("#write-check").click();
  await expect(page.locator("#panel-write .writing-feedback")).toContainText("Все три формы верны");
  await expect(page.locator("#panel-write .endless-stats")).toContainText("Цепочка: 1");
  await expect(page.locator("#panel-write .endless-stats")).toContainText("Рекорд: 1");

  await page.locator('#panel-write [data-action="write-stop"]').click();
  await expect(page.locator("#writing-endless-result-title")).toHaveText("Сессия завершена.");
  await expect(page.locator("#panel-write .result-wrong")).toContainText("Список ошибок");
  await expect(page.locator("#panel-write .result-wrong")).toContainText(failedVerb.inf);

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.writeStreakBest.part1).toBe(1);
  expect(errors).toEqual([]);
});

test("errors mode runs the selected 40-verb block once and stores its diagnostic errors", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator("#tab-errors").click();
  await expect(page.locator("#panel-errors h3").first()).toHaveText(
    "Сначала прогон, потом цепочка ошибок."
  );
  await expect(page.locator("#panel-errors .practice-chip").first()).toContainText(
    "Часть 1 · 1–40"
  );
  await expect(
    page.locator('#panel-errors [data-action="errors-start-diagnostic"]')
  ).toHaveText("Прогнать все 40");
  await expect(
    page.locator('#panel-errors .error-format-button[aria-pressed="true"]')
  ).toHaveText("Письмо");

  await page.locator('#panel-errors [data-action="errors-start-diagnostic"]').click();
  await expect(page.locator("#panel-errors .quiz-counter")).toHaveText("Слово 1 из 40");

  let correctVerb = null;
  for (let index = 0; index < 40; index += 1) {
    if (index === 0) {
      const verb = await verbFromPrompt(page, "#panel-errors");
      expect(verb).not.toBeNull();
      correctVerb = verb;
      await fillWritingForms(page, verb, "error");
      await page.locator('#panel-errors button[type="submit"]').click();
      await expect(page.locator("#panel-errors .feedback-title")).toContainText(
        "Все три формы верны"
      );
    } else {
      await page.locator('#panel-errors [data-action="errors-reveal"]').click();
      await expect(page.locator("#panel-errors .feedback-title")).toContainText(
        "Правильный ответ"
      );
    }
    await page.locator('#panel-errors [data-action="errors-next"]').click();
  }

  await expect(page.locator("#errors-diagnostic-result-title")).toHaveText("Прогон завершён.");
  await expect(
    page.locator('#panel-errors [data-action="errors-start-chain"]')
  ).toContainText("Цепочка ошибок (39)");

  const stored = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    STORAGE_KEY
  );
  expect(stored.errorData.part1.ran).toBe(true);
  expect(stored.errorData.part1.numbers).toHaveLength(39);
  expect(stored.errorData.part1.numbers).not.toContain(correctVerb.number);
  expect(stored.errorData.part1.best).toBe(0);
  expect(stored.errorData.part1.streaks).toEqual({});
  expect(errors).toEqual([]);
});

test("errors chain in 3-forms format restarts on a mistake and removes a word after 10 correct", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await seedStorage(page, {
    mode: "errors",
    errorData: {
      part1: { ran: true, numbers: [3], best: 0, streaks: {} },
    },
    errorFormat: "write",
  });
  await expect(
    page.locator('#panel-errors .error-format-button[aria-pressed="true"]')
  ).toHaveText("Письмо");
  await page.locator('#panel-errors [data-action="errors-format"][data-format="triples"]').click();
  await expect(
    page.locator('#panel-errors .error-format-button[aria-pressed="true"]')
  ).toHaveText("3 формы");

  await page.locator('#panel-errors [data-action="errors-start-diagnostic"]').click();
  await expect(page.locator("#panel-errors .triple-option")).toHaveCount(6);
  await expect(page.locator("#panel-errors .quiz-counter")).toHaveText("Слово 1 из 40");
  await page.locator('#panel-errors [data-action="errors-back"]').click();
  await expect(
    page.locator('#panel-errors [data-action="errors-start-chain"]')
  ).toContainText("Цепочка ошибок (1)");

  await page.locator('#panel-errors [data-action="errors-start-chain"]').click();
  await expect(page.locator("#panel-errors .triple-option")).toHaveCount(6);

  await selectErrorTriple(page, { correct: false });
  await page.locator('#panel-errors [data-action="errors-triple-check"]').click();
  await expect(page.locator("#panel-errors .feedback-title")).toContainText("Не совсем.");
  await expect(page.locator("#panel-errors .endless-stats")).toContainText("Цепочка: 0");
  await expect(page.locator("#panel-errors .endless-stats")).toContainText("Подряд: 0 / 10");
  await expect(page.locator('#panel-errors [data-action="errors-next"]')).toContainText(
    "С первого слова"
  );
  await page.locator('#panel-errors [data-action="errors-next"]').click();

  for (let index = 0; index < 10; index += 1) {
    await selectErrorTriple(page, { correct: true });
    await page.locator('#panel-errors [data-action="errors-triple-check"]').click();
    await expect(page.locator("#panel-errors .feedback-title")).toContainText("Верно!");
    await expect(page.locator("#panel-errors .endless-stats")).toContainText(
      `Подряд: ${index + 1} / 10`
    );
    if (index === 9) {
      await expect(page.locator("#panel-errors .writing-chain-note")).toContainText(
        "Порог снятия достигнут"
      );
    }
    await page.locator('#panel-errors [data-action="errors-next"]').click();
  }

  await expect(page.locator("#errors-chain-result-title")).toHaveText("Все ошибки разобраны.");
  const stored = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    STORAGE_KEY
  );
  expect(stored.errorData.part1.numbers).toEqual([]);
  expect(stored.errorData.part1.best).toBe(10);
  expect(stored.errorData.part1.streaks).toEqual({});
  expect(stored.errorFormat).toBe("triples");

  await page.reload({ waitUntil: "networkidle" });
  await expect(
    page.locator('#panel-errors .error-format-button[aria-pressed="true"]')
  ).toHaveText("3 формы");
  await expect(page.locator('#panel-errors [data-action="errors-start-chain"]')).toHaveCount(0);
  await expect(page.locator("#panel-errors .practice-best")).toContainText(
    "Ошибок нет — цепочка разобрана"
  );
  await expect(page.locator("#panel-errors .endless-best")).toContainText(
    "Рекорд цепочки: 10"
  );
  expect(errors).toEqual([]);
});

test("errors chain removes words after a custom threshold", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await seedStorage(page, {
    mode: "errors",
    errorData: {
      part1: { ran: true, numbers: [3], best: 0, streaks: {} },
    },
    errorTargets: { part1: 10, part2: 10, all: 10 },
  });
  await expect(page.locator("#error-target")).toHaveValue("10");
  await page.locator("#error-target").fill("3");
  await page.locator("#error-target").press("Enter");
  await expect(page.locator("#error-target")).toHaveValue("3");

  const storedBefore = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    STORAGE_KEY
  );
  expect(storedBefore.errorTargets.part1).toBe(3);

  await page.locator('#panel-errors [data-action="errors-start-chain"]').click();
  await expect(page.locator("#panel-errors .endless-stats")).toContainText("Подряд: 0 / 3");

  for (let index = 0; index < 3; index += 1) {
    const verb = await verbFromPrompt(page, "#panel-errors");
    await fillWritingForms(page, verb, "error");
    await page.locator('#panel-errors button[type="submit"]').click();
    await expect(page.locator("#panel-errors .feedback-title")).toContainText(
      "Все три формы верны"
    );
    await expect(page.locator("#panel-errors .endless-stats")).toContainText(
      `Подряд: ${index + 1} / 3`
    );
    if (index === 2) {
      await expect(page.locator("#panel-errors .writing-chain-note")).toContainText(
        "Порог снятия достигнут"
      );
    }
    await page.locator('#panel-errors [data-action="errors-next"]').click();
  }

  await expect(page.locator("#errors-chain-result-title")).toHaveText("Все ошибки разобраны.");
  const storedAfter = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    STORAGE_KEY
  );
  expect(storedAfter.errorData.part1.numbers).toEqual([]);
  expect(storedAfter.errorData.part1.best).toBe(3);
  expect(storedAfter.errorTargets.part1).toBe(3);

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#error-target")).toHaveValue("3");
  await expect(page.locator("#panel-errors .practice-best")).toContainText(
    "Ошибок нет — цепочка разобрана"
  );
});

test("errors pass and chain follow the selected range", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await seedStorage(page, {
    mode: "errors",
    errorData: {
      part1: { ran: true, numbers: [3, 17], best: 2, streaks: {} },
      part2: { ran: true, numbers: [81], best: 0, streaks: {} },
    },
  });
  await expect(page.locator("#panel-errors .practice-chip").first()).toContainText(
    "Часть 1 · 1–40"
  );
  await expect(
    page.locator('#panel-errors [data-action="errors-start-chain"]')
  ).toContainText("Цепочка ошибок (2)");

  await page.locator('[data-range="part2"]').click();
  await expect(page.locator("#panel-errors .practice-chip").first()).toContainText(
    "Часть 2 · 81–129"
  );
  await expect(
    page.locator('#panel-errors [data-action="errors-start-chain"]')
  ).toContainText("Цепочка ошибок (1)");

  await page.locator('#panel-errors [data-action="errors-start-diagnostic"]').click();
  await expect(page.locator("#panel-errors .quiz-counter")).toHaveText("Слово 1 из 48");
  await page.locator('#panel-errors [data-action="errors-back"]').click();

  await page.locator('[data-range="all"]').click();
  await expect(page.locator("#panel-errors .practice-chip").first()).toContainText(
    "Весь список · 88 глаголов"
  );
  await page.locator('#panel-errors [data-action="errors-start-diagnostic"]').click();
  await expect(page.locator("#panel-errors .quiz-counter")).toHaveText("Слово 1 из 88");
  await page.locator('#panel-errors [data-action="errors-back"]').click();

  await page.locator('[data-range="part1"]').click();
  await page.locator('#panel-errors [data-action="errors-start-diagnostic"]').click();
  await expect(page.locator("#panel-errors .quiz-counter")).toHaveText("Слово 1 из 40");
});

test("dictionary search, reset and range scope", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await page.locator('[data-range="all"]').click();
  await page.locator("#tab-dictionary").click();

  await page.locator("#dict-search").fill("write");
  await expect(page.locator(".verb-row")).toHaveCount(1);
  await expect(page.locator(".verb-row")).toContainText("129");
  await expect(page.locator(".verb-row")).toContainText("Писать");

  await page.locator("#dict-search").fill("писать");
  await expect(page.locator(".verb-row")).toHaveCount(1);

  await page.locator("#dict-search").fill("zzz");
  await expect(page.locator(".dictionary-empty")).toBeVisible();
  await page.locator('[data-action="dict-reset"]').click();
  await expect(page.locator(".verb-row")).toHaveCount(88);

  await page.locator("#dict-search").fill("90");
  await expect(page.locator(".verb-row")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("info dialog is centered and reset progress clears all local state", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await seedStorage(page, {
    known: [1, 2, 3],
    quizBest: { part1: 8 },
    tripleBest: { part1: 7 },
    tripleStreakBest: { part1: 4 },
    writeBest: { part1: 9 },
    writeStreakBest: { part1: 6 },
    errorData: {
      part1: { ran: true, numbers: [3, 17], best: 2, streaks: {} },
    },
  });

  await page.locator("#headerProgress").scrollIntoViewIfNeeded();
  await page.locator("[data-open-info]").click();
  const dialog = page.locator("#info-dialog");
  await expect(dialog).toBeVisible();

  const box = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);

  await page.locator('[data-action="reset-progress-request"]').click();
  await expect(page.locator("#resetConfirm")).toBeVisible();
  await page.locator('[data-action="reset-progress-confirm"]').click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".header-progress-text strong")).toHaveText("0");

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.known).toEqual([]);
  expect(stored.quizBest).toEqual({});
  expect(stored.tripleBest).toEqual({});
  expect(stored.tripleStreakBest).toEqual({});
  expect(stored.writeBest).toEqual({});
  expect(stored.writeStreakBest).toEqual({});
  expect(stored.errorData).toEqual({});
  expect(errors).toEqual([]);
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("fits the viewport and keeps the info button labelled", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/", { waitUntil: "networkidle" });

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBe(overflow.clientWidth);
    await expect(page.getByRole("button", { name: "О списке" })).toBeVisible();
    await expect(page.locator(".main-nav")).toBeVisible();
    await expect(page.locator(".trainer-tab")).toHaveCount(3);

    await page.locator("#tab-errors").click();
    await expect(page.locator("#panel-errors .practice-start")).toBeVisible();
    const errorsOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(errorsOverflow.scrollWidth).toBe(errorsOverflow.clientWidth);
    await page.locator('#panel-errors [data-action="errors-start-diagnostic"]').click();
    await expect(page.locator("#panel-errors .writing-prompt-word")).toBeVisible();
    const diagnosticOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(diagnosticOverflow.scrollWidth).toBe(diagnosticOverflow.clientWidth);

    await page.locator("[data-open-info]").click();
    await expect(page.locator("#info-dialog")).toBeVisible();
    const box = await page.locator("#info-dialog").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(errors).toEqual([]);
  });
});

test("main views pass an axe accessibility check, including color contrast", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });

  const audit = async () => {
    const results = await new AxeBuilder({ page }).analyze();
    const details = results.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    }));
    expect(details).toEqual([]);
  };

  await audit();
  await page.locator('#panel-cards [data-action="study-flip"]').click();
  await audit();
  await page.locator("#tab-dictionary").click();
  await audit();
  await page.locator("#tab-write").click();
  await audit();
  await page.locator('#panel-write [data-action="write-start"]').click();
  await audit();
  const verb = await verbFromPrompt(page);
  await page.locator("#write-inf").fill(verb.inf);
  await page.locator("#write-past").fill(verb.past);
  await page.locator("#write-pp").fill(verb.pp);
  await page.locator("#write-check").click();
  await audit();
  await page.locator("#tab-errors").click();
  await audit();
  await page.locator('#panel-errors [data-action="errors-start-diagnostic"]').click();
  await audit();
  expect(errors).toEqual([]);
});
