const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

const ACTIVE_TRAINER_KEY = "forma-active-trainer-v1";
const ACADEMIC_KEY = "forma-academic-v1";
const PAST_KEY = "forma-past-v1";

function collectErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function openTrainer(page, key) {
  await page.goto(`/#${key}`, { waitUntil: "networkidle" });
  await expect(page.locator(`#trainer-${key}`)).toBeVisible();
}

async function completeQuizWithFirstOptions(page, prefix) {
  await page.locator(`#${prefix}-tab-quiz`).click();
  await page.locator(`#${prefix}-panel-quiz [data-tt-action="quiz-start"]`).click();
  for (let index = 0; index < 10; index += 1) {
    await page.locator(`#${prefix}-panel-quiz .quiz-option`).first().click();
    await page.locator(`#${prefix}-panel-quiz [data-tt-action="quiz-next"]`).click();
  }
  await expect(page.locator(`#${prefix}-quiz-result-title`)).toBeVisible();
}

async function currentWritingItem(page, trainer) {
  const config = {
    academic: { panel: "academic-panel-write", globalName: "FormaAcademic" },
    past: { panel: "past-panel-write", globalName: "FormaPast" },
  }[trainer];

  return page.evaluate(({ panel, globalName }) => {
    const normalize = (value) =>
      String(value)
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const promptElement = document.querySelector(`#${panel} .tt-question-prompt`);
    if (!promptElement) return null;

    const prompt = normalize(promptElement.innerHTML);
    const item = window[globalName].data.writing.bank.find(
      (entry) => normalize(entry.prompt) === prompt
    );
    if (!item) return { error: `No writing item for prompt: ${prompt}` };
    return { accepted: item.accepted, display: item.answerDisplay };
  }, config);
}

async function completeWritingRound(page, trainer, prefix) {
  const panel = `#${prefix}-panel-write`;
  await page.locator(`#${prefix}-tab-write`).click();
  await page.locator(`${panel} [data-tt-action="write-start"]`).click();

  for (let index = 0; index < 10; index += 1) {
    const item = await currentWritingItem(page, trainer);
    expect(item).not.toBeNull();
    expect(item.error).toBeUndefined();
    expect(item.accepted.length).toBeGreaterThan(0);

    await page.locator(`${panel} [data-tt-writing-input]`).fill(item.accepted[0]);
    await page.locator(`${panel} button[type="submit"]`).click();
    await expect(page.locator(`${panel} .feedback-title`)).toContainText("Верно");
    await page.locator(`${panel} [data-tt-action="write-next"]`).click();
  }

  await expect(page.locator(`#${prefix}-write-result-title`)).toBeVisible();
}

async function auditPage(page) {
  const results = await new AxeBuilder({ page }).analyze();
  const details = results.violations.map((violation) => ({
    id: violation.id,
    nodes: violation.nodes.map((node) => node.target.join(" ")),
  }));
  expect(details).toEqual([]);
}

test("switches between all three trainers and restores the last choice", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });

  await expect(page.locator("#trainer-irregular")).toBeVisible();
  await expect(page.locator(".header-actions")).toBeVisible();

  await page.locator('.trainer-tab[data-trainer="academic"]').click();
  await expect(page.locator("#trainer-academic")).toBeVisible();
  await expect(page.locator("#trainer-irregular")).toBeHidden();
  await expect(page.locator("body")).toHaveAttribute("data-trainer", "academic");
  await expect(page.locator('.trainer-tab[data-trainer="academic"]')).toHaveAttribute(
    "aria-current",
    "page"
  );
  await expect(page).toHaveURL(/#academic$/);
  await expect(page).toHaveTitle(/Academic English/);
  await expect(page.locator("#academic-title")).toBeFocused();
  await expect(page.locator(".header-actions")).toBeHidden();

  await page.locator('.trainer-tab[data-trainer="past"]').click();
  await expect(page.locator("#trainer-past")).toBeVisible();
  await expect(page.locator("#trainer-academic")).toBeHidden();
  await expect(page).toHaveURL(/#past$/);
  await expect(page).toHaveTitle(/Past Tenses/);
  await expect(page.locator("#past-title")).toBeFocused();
  await expect(page.locator(".header-actions")).toBeHidden();

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#trainer-past")).toBeVisible();
  await expect(page.locator('.trainer-tab[data-trainer="past"]')).toHaveAttribute(
    "aria-current",
    "page"
  );
  expect(
    await page.evaluate((key) => localStorage.getItem(key), ACTIVE_TRAINER_KEY)
  ).toBe("past");

  await page.locator('.trainer-tab[data-trainer="irregular"]').click();
  await expect(page.locator("#trainer-irregular")).toBeVisible();
  await expect(page.locator(".header-actions")).toBeVisible();
  await expect(page).toHaveTitle(/неправильные глаголы/i);
  expect(errors).toEqual([]);
});

test("deep links and hero shortcuts switch the new trainers to the right mode", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/#academic", { waitUntil: "networkidle" });

  await expect(page.locator("#trainer-academic")).toBeVisible();
  await expect(page.locator(".header-actions")).toBeHidden();
  await page.locator('#trainer-academic [data-tt-hero-mode="quiz"]').click();
  await expect(page.locator("#academic-tab-quiz")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#academic-panel-quiz .practice-start")).toBeVisible();

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), ACADEMIC_KEY);
  expect(stored.unit).toBe("unit1");
  expect(stored.mode).toBe("quiz");
  expect(stored.known).toEqual([]);
  expect(errors).toEqual([]);
});

test("Academic units, card knowledge and the chosen unit survive reload", async ({ page }) => {
  const errors = collectErrors(page);
  await openTrainer(page, "academic");

  await expect(page.locator("#trainer-academic [data-tt-unit]")).toHaveCount(3);
  await expect(page.locator("#academic-panel-cards .study-count strong")).toContainText("01");
  await expect(page.locator("#academic-panel-cards .study-count strong")).toContainText("20");

  await page.locator('#academic-panel-cards [data-tt-action="cards-flip"]').click();
  await expect(page.locator("#academic-panel-cards .tt-card")).toHaveClass(/is-flipped/);
  await page.locator('#academic-panel-cards [data-tt-action="cards-know"]').click();
  await expect(page.locator("#trainer-academic [data-tt-known]")).toHaveText("1");
  await expect(page.locator('#trainer-academic [data-tt-unit-known="unit1"]')).toHaveText("1");

  await page.locator('#trainer-academic [data-tt-unit="unit3"]').click();
  await expect(page.locator('#trainer-academic [data-tt-unit="unit3"]')).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(page.locator("#academic-panel-cards .study-count strong")).toContainText("01");
  await expect(page.locator("#academic-panel-cards .study-count strong")).toContainText("19");

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#academic-panel-cards .study-count strong")).toContainText("19");
  await expect(page.locator('#trainer-academic [data-tt-unit="unit3"]')).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(page.locator("#trainer-academic [data-tt-known]")).toHaveText("1");

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), ACADEMIC_KEY);
  expect(stored.unit).toBe("unit3");
  expect(stored.mode).toBe("cards");
  expect(stored.known).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("Academic quiz completes and stores best scores", async ({ page }) => {
  const errors = collectErrors(page);
  await openTrainer(page, "academic");
  await completeQuizWithFirstOptions(page, "academic");

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), ACADEMIC_KEY);
  expect(stored.mode).toBe("quiz");
  expect(typeof stored.quizBest.unit1).toBe("number");
  expect(stored.quizBest.unit1).toBeGreaterThanOrEqual(0);
  expect(stored.quizBest.unit1).toBeLessThanOrEqual(10);
  expect(errors).toEqual([]);
});

test("Academic writing accepts a full round and stores ten correct answers", async ({ page }) => {
  const errors = collectErrors(page);
  await openTrainer(page, "academic");
  await completeWritingRound(page, "academic", "academic");

  await expect(page.locator("#academic-write-result-title")).toHaveText(
    "Идеально. Формы и слова на месте."
  );
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), ACADEMIC_KEY);
  expect(stored.writeBest.unit1).toBe(10);
  expect(errors).toEqual([]);
});

test("Academic reference search, unit filtering and empty state work", async ({ page }) => {
  const errors = collectErrors(page);
  await openTrainer(page, "academic");
  await page.locator("#academic-tab-reference").click();

  await expect(page.locator("#academic-panel-reference .tt-ref-item")).toHaveCount(20);
  const search = page.locator("#academic-panel-reference [data-tt-reference-search]");
  await search.fill("reliance");
  await expect(page.locator("#academic-panel-reference .tt-ref-item")).toHaveCount(1);
  await expect(page.locator("#academic-panel-reference .tt-ref-item")).toContainText("reliance");

  await page.locator("#academic-panel-reference [data-tt-reference-search]").fill("zzz-no-such-word");
  await expect(page.locator("#academic-panel-reference .tt-ref-item")).toHaveCount(0);

  await page.locator("#academic-panel-reference [data-tt-reference-search]").fill("");
  await page.locator('#trainer-academic [data-tt-unit="unit3"]').click();
  await expect(page.locator("#academic-panel-reference .tt-ref-item")).toHaveCount(19);
  expect(errors).toEqual([]);
});

test("Past rules, knowledge and quiz complete and store a best score", async ({ page }) => {
  const errors = collectErrors(page);
  await openTrainer(page, "past");

  await expect(page.locator("#trainer-past [data-tt-unit]")).toHaveCount(0);
  await expect(page.locator("#past-panel-cards .study-count strong")).toContainText("01");
  await expect(page.locator("#past-panel-cards .study-count strong")).toContainText("05");

  await page.locator('#past-panel-cards [data-tt-action="cards-flip"]').click();
  await page.locator('#past-panel-cards [data-tt-action="cards-know"]').click();
  await expect(page.locator("#trainer-past [data-tt-known]")).toHaveText("1");

  await completeQuizWithFirstOptions(page, "past");
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), PAST_KEY);
  expect(stored.quizBest.all).toBeGreaterThanOrEqual(0);
  expect(stored.quizBest.all).toBeLessThanOrEqual(10);
  expect(errors).toEqual([]);
});

test("Past writing accepts a full round and stores ten correct answers", async ({ page }) => {
  const errors = collectErrors(page);
  await openTrainer(page, "past");
  await completeWritingRound(page, "past", "past");

  await expect(page.locator("#past-write-result-title")).toHaveText("Идеально. Формы на месте.");
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), PAST_KEY);
  expect(stored.writeBest.all).toBe(10);
  expect(errors).toEqual([]);
});

test("new trainers ship complete datasets and the character question has the right answer", async ({ page }) => {
  await openTrainer(page, "academic");
  const data = await page.evaluate(() => {
    const academic = window.FormaAcademic.data;
    const past = window.FormaPast.data;
    const character = academic.quiz.bank.find((question) => question.prompt.includes("character"));
    return {
      academic: {
        cards: academic.cards.items.length,
        quiz: academic.quiz.bank.length,
        writing: academic.writing.bank.length,
        quizValid: academic.quiz.bank.every(
          (question) =>
            Array.isArray(question.options) &&
            question.options.length === 4 &&
            question.correctIndex >= 0 &&
            question.correctIndex < question.options.length &&
            new Set(question.options).size === question.options.length
        ),
        writingValid: academic.writing.bank.every(
          (item) =>
            Array.isArray(item.accepted) &&
            item.accepted.length > 0 &&
            Boolean(item.prompt) &&
            Boolean(item.answerDisplay)
        ),
        characterAnswer:
          character && character.options[character.correctIndex],
      },
      past: {
        cards: past.cards.items.length,
        quiz: past.quiz.bank.length,
        writing: past.writing.bank.length,
        quizValid: past.quiz.bank.every(
          (question) =>
            Array.isArray(question.options) &&
            question.options.length === 4 &&
            question.correctIndex >= 0 &&
            question.correctIndex < question.options.length &&
            new Set(question.options).size === question.options.length
        ),
        writingValid: past.writing.bank.every(
          (item) =>
            Array.isArray(item.accepted) &&
            item.accepted.length > 0 &&
            Boolean(item.prompt) &&
            Boolean(item.answerDisplay)
        ),
      },
    };
  });

  expect(data.academic).toMatchObject({
    cards: 39,
    quiz: 24,
    writing: 20,
    quizValid: true,
    writingValid: true,
    characterAnswer: "The character of the debate changed after the report.",
  });
  expect(data.past).toMatchObject({
    cards: 5,
    quiz: 12,
    writing: 11,
    quizValid: true,
    writingValid: true,
  });
});

test("main new trainer views pass axe accessibility checks", async ({ page }) => {
  const errors = collectErrors(page);
  await openTrainer(page, "academic");

  await auditPage(page);
  await page.locator('#academic-panel-cards [data-tt-action="cards-flip"]').click();
  await auditPage(page);

  await page.locator("#academic-tab-quiz").click();
  await page.locator('#academic-panel-quiz [data-tt-action="quiz-start"]').click();
  await page.locator("#academic-panel-quiz .quiz-option").first().click();
  await auditPage(page);

  await page.locator("#academic-tab-write").click();
  await page.locator('#academic-panel-write [data-tt-action="write-start"]').click();
  await page.locator('#academic-panel-write [data-tt-writing-input]').fill("test");
  await page.locator('#academic-panel-write button[type="submit"]').click();
  await auditPage(page);

  await page.locator("#academic-tab-reference").click();
  await auditPage(page);

  await page.locator('.trainer-tab[data-trainer="past"]').click();
  await expect(page.locator("#trainer-past")).toBeVisible();
  await auditPage(page);
  await page.locator('#past-panel-cards [data-tt-action="cards-flip"]').click();
  await auditPage(page);
  await page.locator("#past-tab-quiz").click();
  await page.locator('#past-panel-quiz [data-tt-action="quiz-start"]').click();
  await page.locator("#past-panel-quiz .quiz-option").first().click();
  await auditPage(page);
  expect(errors).toEqual([]);
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("trainer navigation and new views fit the phone viewport", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator(".main-nav")).toBeVisible();
    await expect(page.locator(".trainer-tab")).toHaveCount(3);

    await page.locator('.trainer-tab[data-trainer="academic"]').click();
    await expect(page.locator("#trainer-academic")).toBeVisible();
    await expect(page.locator(".header-actions")).toBeHidden();
    let overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBe(overflow.clientWidth);

    await page.locator('.trainer-tab[data-trainer="past"]').click();
    await expect(page.locator("#trainer-past")).toBeVisible();
    overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBe(overflow.clientWidth);
    expect(errors).toEqual([]);
  });
});
