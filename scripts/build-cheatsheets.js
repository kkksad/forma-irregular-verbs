#!/usr/bin/env node
/* Build FORMA printable cheat sheets.
   Usage: npm run cheatsheets
   Reads the same datasets as the site, renders cheatsheets.html, and writes A4 PDFs. */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { pathToFileURL } = require("url");

const ROOT = path.resolve(__dirname, "..");
const HTML_PATH = path.join(ROOT, "cheatsheets.html");
const MINI_HTML_PATH = path.join(ROOT, "mini-cheatsheet.html");
const POCKET_HTML_PATH = path.join(ROOT, "pocket-cards.html");
const PDF_DIR = path.join(ROOT, "docs", "cheatsheets");

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function loadVerbs() {
  const sandbox = { window: {}, console };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "verbs.js"), "utf8"), sandbox, {
    filename: "js/verbs.js",
  });
  return sandbox.window.FORMA_VERBS;
}

function loadTrainerConfig(file) {
  let config = null;
  const sandbox = {
    window: {
      FormaTrainerEngine: {
        createTrainer(value) {
          config = value;
          return {};
        },
      },
    },
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), "utf8"), sandbox, {
    filename: file,
  });
  if (!config) throw new Error(`Trainer config was not created from ${file}`);
  return config;
}

function splitColumns(items, columns = 2) {
  const perColumn = Math.ceil(items.length / columns);
  return Array.from({ length: columns }, (_, index) =>
    items.slice(index * perColumn, (index + 1) * perColumn)
  ).filter((column) => column.length);
}

function brandMark() {
  return `<svg class="sheet-mark" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="#171b14"/>
    <path d="M10 8h13M10 8v17M10 16h9" fill="none" stroke="#dff266" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="24.5" cy="22.5" r="2" fill="#ff6a3d"/>
  </svg>`;
}

function sheetHeader({ id, eyebrow, title, metaLabel, metaValue, footLeft, footRight }) {
  return `
    <header class="sheet-head">
      <div class="sheet-brand">
        ${brandMark()}
        <span class="sheet-brand-word">forma</span>
      </div>
      <span class="sheet-kicker">${escapeHtml(eyebrow)}</span>
    </header>
    <div class="sheet-title-row">
      <h2 class="sheet-title" id="${id}-title">${escapeHtml(title)}</h2>
      <div class="sheet-meta">
        <span class="sheet-meta-label">${escapeHtml(metaLabel)}</span>
        <strong class="sheet-meta-value">${escapeHtml(metaValue)}</strong>
      </div>
    </div>
    <div class="sheet-rule" aria-hidden="true"></div>
    <div class="sheet-body">
`;
}

function sheetFooter({ footLeft, footRight }) {
  return `
    </div>
    <footer class="sheet-foot">
      <span>${escapeHtml(footLeft)}</span>
      <span>${escapeHtml(footRight)}</span>
    </footer>
`;
}

function pageShell({ id, group, label, content }) {
  return `<article class="sheet" id="${id}" data-group="${group}" aria-labelledby="${id}-title">
      ${content}
    </article>`;
}

function irregularEntry(verb) {
  return `
    <div class="iv-entry">
      <span class="iv-number">${verb.number}</span>
      <div class="iv-main">
        <div class="iv-forms"><strong>${escapeHtml(verb.inf)}</strong><span class="sep"> — </span>${escapeHtml(verb.past)}<span class="sep"> — </span>${escapeHtml(verb.pp)}</div>
        <div class="iv-translation">${escapeHtml(verb.translation)}</div>
      </div>
    </div>
  `;
}

function irregularSheet(part, items, pageNumber, pageCount) {
  const isFirst = part === "part1";
  const id = isFirst ? "irregular-1" : "irregular-2";
  const title = "Неправильные глаголы";
  const metaLabel = isFirst ? "Часть 1" : "Часть 2";
  const min = items[0]?.number;
  const max = items[items.length - 1]?.number;
  const metaValue = `№ ${min}–${max} · ${items.length} ${items.length === 1 ? "глагол" : "глаголов"}`;
  const columns = splitColumns(items, 2)
    .map(
      (column) =>
        `<div class="iv-col">${column.map(irregularEntry).join("")}</div>`
    )
    .join("");
  const content = `
    ${sheetHeader({
      id,
      eyebrow: "Irregular verbs · шпаргалка",
      title,
      metaLabel,
      metaValue,
    })}
      <div class="iv-columns">${columns}</div>
    ${sheetFooter({
      footLeft: "FORMA · forma-irregular-verbs.vercel.app",
      footRight: `стр. ${pageNumber} из ${pageCount}`,
    })}
  `;
  return pageShell({ id, group: "irregular", content });
}

function academicEntry(card) {
  return `
    <article class="ac-entry">
      <div class="ac-head">
        <strong class="ac-word">${escapeHtml(card.front)}</strong>
        <span class="ac-ru">${escapeHtml(card.answer2)}</span>
      </div>
      <p class="ac-def">${escapeHtml(card.answer)}</p>
      <p class="ac-example">${escapeHtml(card.example)}</p>
    </article>
  `;
}

function academicSheet(unit, cards, pageNumber, pageCount) {
  const id = unit.key === "unit1" ? "academic-1" : "academic-2";
  const metaLabel = unit.kicker;
  const metaValue = `${unit.label} · ${cards.length} карточек`;
  const columns = splitColumns(cards, 2)
    .map(
      (column) =>
        `<div class="ac-col">${column.map(academicEntry).join("")}</div>`
    )
    .join("");
  const content = `
    ${sheetHeader({
      id,
      eyebrow: "Academic English · шпаргалка",
      title: "Academic English",
      metaLabel,
      metaValue,
    })}
      <div class="ac-columns">${columns}</div>
    ${sheetFooter({
      footLeft: "FORMA · forma-irregular-verbs.vercel.app",
      footRight: `стр. ${pageNumber} из ${pageCount}`,
    })}
  `;
  return pageShell({ id, group: "academic", content });
}

function pastRule(rule) {
  const points = rule.points.map((point) => `<li>${escapeHtml(point)}</li>`).join("");
  return `
    <article class="past-rule">
      <div class="past-rule-head">
        <h3 class="past-rule-name">${escapeHtml(rule.front)}</h3>
        <span class="past-formula">${escapeHtml(rule.answer)}</span>
      </div>
      <p class="past-use">${escapeHtml(rule.answer2)}</p>
      <ul class="past-points">${points}</ul>
      <p class="past-example">${escapeHtml(rule.example)}</p>
    </article>
  `;
}

function pastSheet(rules) {
  const id = "past-1";
  const content = `
    ${sheetHeader({
      id,
      eyebrow: "Past Tenses · шпаргалка",
      title: "Past Tenses",
      metaLabel: "Правила",
      metaValue: `${rules.length} конструкций`,
    })}
      <div class="past-rules">${rules.map(pastRule).join("")}</div>
    ${sheetFooter({
      footLeft: "FORMA · forma-irregular-verbs.vercel.app",
      footRight: "стр. 1 из 1",
    })}
  `;
  return pageShell({ id, group: "past", content });
}

function buildSections() {
  const verbs = loadVerbs();
  const academic = loadTrainerConfig("js/trainer-academic.js");
  const past = loadTrainerConfig("js/trainer-past.js");

  const part1 = verbs.filter((verb) => verb.part === "part1");
  const part2 = verbs.filter((verb) => verb.part === "part2");
  const academicCards = academic.cards.items;
  const unit1 = academicCards.filter((card) => card.unit === "unit1");
  const unit3 = academicCards.filter((card) => card.unit === "unit3");
  const pastRules = past.cards.items;

  const sections = [
    irregularSheet("part1", part1, 1, 2),
    irregularSheet("part2", part2, 2, 2),
    academicSheet(
      { key: "unit1", kicker: "Unit 1", label: "Слова и стиль" },
      unit1,
      1,
      2
    ),
    academicSheet(
      { key: "unit3", kicker: "Unit 3", label: "Key verbs" },
      unit3,
      2,
      2
    ),
    pastSheet(pastRules),
  ];

  return { sections, counts: { verbs: verbs.length, part1: part1.length, part2: part2.length, academic: academicCards.length, unit1: unit1.length, unit3: unit3.length, past: pastRules.length } };
}

function buildHtml(sections) {
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f3efe5">
  <title>Шпоры для печати — FORMA</title>
  <meta name="description" content="Печатные шпоры FORMA: 88 неправильных глаголов, лексика Academic English и правила Past Tenses. A4, готовые PDF.">
  <link rel="canonical" href="https://forma-irregular-verbs.vercel.app/cheatsheets">
  <link rel="icon" href="assets/icons/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="css/cheatsheets.css">
</head>
<body class="cheatsheets-page">
  <header class="print-toolbar screen-only">
    <a class="toolbar-brand" href="index.html" aria-label="FORMA — на главную">
      ${brandMark()}
      <span class="toolbar-brand-word">forma</span>
    </a>
    <nav class="toolbar-nav" aria-label="Разделы шпор">
      <a href="#irregular-1">Irregular verbs</a>
      <a href="#academic-1">Academic English</a>
      <a href="#past-1">Past Tenses</a>
    </nav>
    <div class="toolbar-actions">
      <a class="toolbar-pdf" href="docs/cheatsheets/forma-mini-cheatsheet.pdf">Мини PDF</a>
      <button class="toolbar-print" type="button" data-print>Печать</button>
    </div>
  </header>

  <main class="sheets" id="sheets">
    <div class="screen-intro screen-only">
      <div class="screen-intro-copy">
        <p class="eyebrow">FORMA · печать</p>
        <h1>Шпоры для печати</h1>
        <p class="screen-lead">Мини-шпора на одной странице A4, разрезные карточки A6 или подробные листы на пять страниц: 88 неправильных глаголов, Academic English и Past Tenses. Печатайте без полей и с включённым фоном — или скачайте готовые PDF.</p>
        <div class="pdf-list" aria-label="Скачать PDF">
          <a class="pdf-link pdf-link-primary" href="docs/cheatsheets/forma-mini-cheatsheet.pdf">Мини-шпора · 1 стр.</a>
          <a class="pdf-link" href="docs/cheatsheets/forma-pocket-cards.pdf">Карманные карточки · 6 шт.</a>
          <a class="pdf-link" href="docs/cheatsheets/forma-all-cheatsheets.pdf">Все шпоры · 5 стр.</a>
          <a class="pdf-link" href="docs/cheatsheets/forma-irregular-verbs.pdf">Irregular verbs</a>
          <a class="pdf-link" href="docs/cheatsheets/forma-academic-english.pdf">Academic English</a>
          <a class="pdf-link" href="docs/cheatsheets/forma-past-tenses.pdf">Past Tenses</a>
        </div>
        <a class="mini-page-link" href="mini-cheatsheet.html">Открыть мини-шпору на странице ↗</a>
        <a class="mini-page-link" href="pocket-cards.html">Открыть карманные шпоры ↗</a>
      </div>
      <div class="screen-note">
        <span class="screen-note-mark">A4</span>
        <span>1 или 5 страниц<br>A4 · акценты</span>
      </div>
    </div>

    ${sections.join("\n")}
  </main>

  <script>
    (() => {
      const only = new URLSearchParams(location.search).get("sheet");
      if (["irregular", "academic", "past"].includes(only)) {
        document.querySelectorAll(".sheet").forEach((sheet) => {
          if (sheet.dataset.group !== only) sheet.remove();
        });
      }
      const printButton = document.querySelector("[data-print]");
      if (printButton) printButton.addEventListener("click", () => window.print());
    })();
  </script>
</body>
</html>
`;
}

function miniIrregularEntry(verb) {
  return `<div class="mini-iv-entry">
    <span class="mini-iv-num">${verb.number}</span>
    <span class="mini-iv-forms"><strong>${escapeHtml(verb.inf)}</strong><span class="sep"> — </span>${escapeHtml(verb.past)}<span class="sep"> — </span>${escapeHtml(verb.pp)}</span>
    <span class="mini-iv-ru">${escapeHtml(verb.translation)}</span>
  </div>`;
}

function miniAcademicEntry(card) {
  return `<div class="mini-ac-entry">
    <div class="mini-ac-line">
      <strong class="mini-ac-word">${escapeHtml(card.front)}</strong>
      <span class="mini-ac-ru">${escapeHtml(card.answer2)}</span>
    </div>
    <p class="mini-ac-def">${escapeHtml(card.answer)}</p>
    <p class="mini-ac-example">${escapeHtml(card.example)}</p>
  </div>`;
}

function miniPastRule(rule) {
  const points = rule.points.map((point) => `<li>${escapeHtml(point)}</li>`).join("");
  return `<article class="mini-past-rule">
    <div class="mini-past-rule-head">
      <h3 class="mini-past-name">${escapeHtml(rule.front)}</h3>
      <span class="mini-past-formula">${escapeHtml(rule.answer)}</span>
    </div>
    <p class="mini-past-use">${escapeHtml(rule.answer2)}</p>
    <ul class="mini-past-points">${points}</ul>
    <p class="mini-past-example">${escapeHtml(rule.example)}</p>
  </article>`;
}

function miniColumn(items, render) {
  return `<div class="mini-col">${items.map(render).join("")}</div>`;
}

function buildMiniHtml({ verbs, academic, past }) {
  const part1 = verbs.filter((verb) => verb.part === "part1");
  const part2 = verbs.filter((verb) => verb.part === "part2");
  const part1Columns = splitColumns(part1, 2)
    .map((column) => miniColumn(column, miniIrregularEntry))
    .join("");
  const part2Columns = splitColumns(part2, 2)
    .map((column) => miniColumn(column, miniIrregularEntry))
    .join("");
  const academicCards = academic.cards.items;
  const unit1 = academicCards.filter((card) => card.unit === "unit1");
  const unit3 = academicCards.filter((card) => card.unit === "unit3");
  const academicColumns = [
    ...splitColumns(unit1, 2),
    ...splitColumns(unit3, 2),
  ]
    .map((column) => miniColumn(column, miniAcademicEntry))
    .join("");
  const pastRules = past.cards.items;

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f3efe5">
  <title>Мини-шпора — FORMA</title>
  <meta name="description" content="Мини-шпора FORMA на одной странице A4 landscape: 88 неправильных глаголов, 39 слов Academic English и 5 правил Past Tenses.">
  <link rel="canonical" href="https://forma-irregular-verbs.vercel.app/mini-cheatsheet">
  <link rel="icon" href="assets/icons/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="css/cheatsheets.css">
  <link rel="stylesheet" href="css/mini-cheatsheet.css">
</head>
<body class="mini-page">
  <header class="print-toolbar screen-only">
    <a class="toolbar-brand" href="index.html" aria-label="FORMA — на главную">
      ${brandMark()}
      <span class="toolbar-brand-word">forma</span>
    </a>
    <a class="mini-back-link" href="cheatsheets.html">← Все шпоры</a>
    <div class="toolbar-actions">
      <a class="toolbar-pdf" href="docs/cheatsheets/forma-mini-cheatsheet.pdf">PDF</a>
      <button class="toolbar-print" type="button" data-print>Печать</button>
    </div>
  </header>

  <main>
    <p class="mini-screen-note screen-only">Одна страница A4 landscape: 88 глаголов, 39 академических слов и 5 правил. Печатайте горизонтально, без полей и с включённым фоном.</p>
    <div class="mini-wrap">
      <article class="mini-sheet" aria-labelledby="mini-title">
        <header class="mini-head">
          <div class="mini-head-left">
            ${brandMark()}
            <div class="mini-title-block">
              <h1 class="mini-title" id="mini-title">Мини-шпора</h1>
              <span class="mini-title-kicker">FORMA</span>
            </div>
          </div>
          <div class="mini-head-meta">88 irregular verbs<br>39 academic cards · 5 past rules</div>
        </header>

        <section class="mini-section" aria-labelledby="mini-irregular-title">
          <div class="mini-section-head">
            <h2 id="mini-irregular-title">Irregular verbs</h2>
            <span class="mini-section-meta">88 · 1–40 / 81–129</span>
          </div>
          <div class="mini-iv-grid">${part1Columns}${part2Columns}</div>
        </section>

        <section class="mini-section" aria-labelledby="mini-academic-title">
          <div class="mini-section-head">
            <h2 id="mini-academic-title">Academic English</h2>
            <span class="mini-section-meta">39 · Unit 1 + Unit 3</span>
          </div>
          <div class="mini-ac-grid">${academicColumns}</div>
        </section>

        <section class="mini-section" aria-labelledby="mini-past-title">
          <div class="mini-section-head">
            <h2 id="mini-past-title">Past Tenses</h2>
            <span class="mini-section-meta">5 · формулы, маркеры, примеры</span>
          </div>
          <div class="mini-past-grid">${pastRules.map(miniPastRule).join("")}</div>
        </section>

        <footer class="mini-foot">
          <span>FORMA · forma-irregular-verbs.vercel.app</span>
          <span>A4 landscape · 1 страница</span>
        </footer>
      </article>
    </div>
  </main>

  <script>
    (() => {
      const printButton = document.querySelector("[data-print]");
      if (printButton) printButton.addEventListener("click", () => window.print());
    })();
  </script>
</body>
</html>
`;
}

function pocketIrregularEntry(verb) {
  return `<div class="pc-iv-entry">
    <span class="pc-iv-num">${verb.number}</span>
    <div>
      <div class="pc-iv-forms"><strong>${escapeHtml(verb.inf)}</strong><span class="sep"> — </span>${escapeHtml(verb.past)}<span class="sep"> — </span>${escapeHtml(verb.pp)}</div>
      <div class="pc-iv-ru">${escapeHtml(verb.translation)}</div>
    </div>
  </div>`;
}

function pocketAcademicEntry(card) {
  return `<div class="pc-ac-entry">
    <div class="pc-ac-line">
      <strong class="pc-ac-word">${escapeHtml(card.front)}</strong>
      <span class="pc-ac-ru">${escapeHtml(card.answer2)}</span>
    </div>
    <p class="pc-ac-def">${escapeHtml(card.answer)}</p>
    <p class="pc-ac-example">${escapeHtml(card.example)}</p>
  </div>`;
}

function pocketCard({ id, title, kicker, count, children, single = false }) {
  return `<article class="pocket-card" data-card="${id}" aria-labelledby="${id}-title">
    <header class="pc-head">
      <div class="pc-brand">
        ${brandMark()}
        <span class="pc-brand-word">forma</span>
      </div>
      <span class="pc-count">${escapeHtml(count)}</span>
    </header>
    <div class="pc-title-row">
      <h2 class="pc-title" id="${id}-title">${escapeHtml(title)}</h2>
      <span class="pc-kicker">${escapeHtml(kicker)}</span>
    </div>
    <div class="pc-list${single ? " pc-list--single" : ""}">${children}</div>
    <footer class="pc-foot"><span>FORMA</span><span>A6 · pocket</span></footer>
  </article>`;
}

function pocketColumns(items, render, columns = 2) {
  return splitColumns(items, columns)
    .map((column) => `<div class="pc-col">${column.map(render).join("")}</div>`)
    .join("");
}

function pocketSheet(group, cards, label) {
  return `<div class="sheet-wrap">
    <p class="sheet-label screen-only">${escapeHtml(label)}</p>
    <div class="cut-sheet" data-group="${group}">${cards.join("")}</div>
  </div>`;
}

function buildPocketHtml({ verbs, academic }) {
  const part1 = verbs.filter((verb) => verb.part === "part1");
  const part2 = verbs.filter((verb) => verb.part === "part2");
  const card1 = part1.filter((verb) => verb.number <= 20);
  const card2 = part1.filter((verb) => verb.number > 20);
  const card3 = part2.filter((verb) => verb.number <= 100);
  const card4 = part2.filter((verb) => verb.number > 100);
  const academicCards = academic.cards.items;
  const unit1 = academicCards.filter((card) => card.unit === "unit1");
  const unit3 = academicCards.filter((card) => card.unit === "unit3");

  const irregularCards = [
    pocketCard({
      id: "irregular-1",
      title: "1–20",
      kicker: "Irregular verbs",
      count: `${card1.length} глаголов`,
      children: pocketColumns(card1, pocketIrregularEntry, 1),
      single: true,
    }),
    pocketCard({
      id: "irregular-2",
      title: "21–40",
      kicker: "Irregular verbs",
      count: `${card2.length} глаголов`,
      children: pocketColumns(card2, pocketIrregularEntry, 1),
      single: true,
    }),
    pocketCard({
      id: "irregular-3",
      title: "81–100",
      kicker: "Irregular verbs",
      count: `${card3.length} глаголов · № 90 нет`,
      children: pocketColumns(card3, pocketIrregularEntry, 1),
      single: true,
    }),
    pocketCard({
      id: "irregular-4",
      title: "101–129",
      kicker: "Irregular verbs",
      count: `${card4.length} глаголов`,
      children: pocketColumns(card4, pocketIrregularEntry),
    }),
  ];

  const academicCardsHtml = [
    pocketCard({
      id: "academic-1",
      title: "Unit 1",
      kicker: "Academic English",
      count: `${unit1.length} слов`,
      children: pocketColumns(unit1, pocketAcademicEntry),
    }),
    pocketCard({
      id: "academic-3",
      title: "Unit 3",
      kicker: "Academic English",
      count: `${unit3.length} слов`,
      children: pocketColumns(unit3, pocketAcademicEntry),
    }),
  ];

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f3efe5">
  <title>Карманные шпоры — FORMA</title>
  <meta name="description" content="Разрезные карманные шпоры FORMA: четыре карточки по неправильным глаголам и две по Academic English. A6, два листа A4.">
  <link rel="canonical" href="https://forma-irregular-verbs.vercel.app/pocket-cards">
  <link rel="icon" href="assets/icons/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="css/cheatsheets.css">
  <link rel="stylesheet" href="css/pocket-cards.css">
</head>
<body class="pocket-page">
  <header class="print-toolbar screen-only">
    <a class="toolbar-brand" href="index.html" aria-label="FORMA — на главную">
      ${brandMark()}
      <span class="toolbar-brand-word">forma</span>
    </a>
    <a class="pocket-back-link" href="cheatsheets.html">← Все шпоры</a>
    <div class="toolbar-actions">
      <a class="toolbar-pdf" href="docs/cheatsheets/forma-pocket-cards.pdf">PDF</a>
      <button class="toolbar-print" type="button" data-print>Печать</button>
    </div>
  </header>

  <main>
    <div class="screen-intro screen-only">
      <div class="screen-intro-copy">
        <p class="eyebrow">FORMA · печать</p>
        <h1>Карманные шпоры</h1>
        <p class="screen-lead">Шесть карточек A6 на двух листах A4: глаголы 1–20, 21–40, 81–100 и 101–129, затем Academic English Unit 1 и Unit 3. Режьте по пунктирным линиям.</p>
        <div class="pdf-list" aria-label="Скачать PDF">
          <a class="pdf-link pdf-link-primary" href="docs/cheatsheets/forma-pocket-cards.pdf">Все карточки · PDF</a>
          <a class="pdf-link" href="docs/cheatsheets/forma-pocket-irregular.pdf">Только глаголы</a>
          <a class="pdf-link" href="docs/cheatsheets/forma-pocket-academic.pdf">Только Academic</a>
        </div>
      </div>
      <div class="screen-note">
        <span class="screen-note-mark">A6</span>
        <span>6 карточек<br>2 листа A4</span>
      </div>
    </div>

    <div class="pocket-sheets">
      ${pocketSheet("irregular", irregularCards, "Лист 1 · Irregular verbs")}
      ${pocketSheet("academic", academicCardsHtml, "Лист 2 · Academic English")}
    </div>
  </main>

  <script>
    (() => {
      const only = new URLSearchParams(location.search).get("sheet");
      if (["irregular", "academic"].includes(only)) {
        document.querySelectorAll(".sheet-wrap").forEach((wrap) => {
          const sheet = wrap.querySelector(".cut-sheet");
          if (sheet && sheet.dataset.group !== only) wrap.remove();
        });
      }
      const printButton = document.querySelector("[data-print]");
      if (printButton) printButton.addEventListener("click", () => window.print());
    })();
  </script>
</body>
</html>
`;
}

async function buildPdfs() {
  fs.mkdirSync(PDF_DIR, { recursive: true });
  const { chromium } = require("@playwright/test");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const fileUrl = pathToFileURL(HTML_PATH).href;
  const outputs = [
    { sheet: null, file: "forma-all-cheatsheets.pdf" },
    { sheet: "irregular", file: "forma-irregular-verbs.pdf" },
    { sheet: "academic", file: "forma-academic-english.pdf" },
    { sheet: "past", file: "forma-past-tenses.pdf" },
  ];

  try {
    for (const output of outputs) {
      const page = await browser.newPage();
      const query = output.sheet ? `?sheet=${output.sheet}` : "";
      await page.goto(`${fileUrl}${query}`, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.emulateMedia({ media: "print" });
      await page.pdf({
        path: path.join(PDF_DIR, output.file),
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

async function buildMiniPdf() {
  const { chromium } = require("@playwright/test");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(MINI_HTML_PATH).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.emulateMedia({ media: "print" });
    await page.pdf({
      path: path.join(PDF_DIR, "forma-mini-cheatsheet.pdf"),
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
    await page.close();
  } finally {
    await browser.close();
  }
}

async function buildPocketPdfs() {
  const { chromium } = require("@playwright/test");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const fileUrl = pathToFileURL(POCKET_HTML_PATH).href;
  const outputs = [
    { sheet: null, file: "forma-pocket-cards.pdf" },
    { sheet: "irregular", file: "forma-pocket-irregular.pdf" },
    { sheet: "academic", file: "forma-pocket-academic.pdf" },
  ];
  try {
    for (const output of outputs) {
      const page = await browser.newPage();
      const query = output.sheet ? `?sheet=${output.sheet}` : "";
      await page.goto(`${fileUrl}${query}`, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.emulateMedia({ media: "print" });
      await page.pdf({
        path: path.join(PDF_DIR, output.file),
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

async function main() {
  const { sections, counts } = buildSections();
  fs.writeFileSync(HTML_PATH, buildHtml(sections), "utf8");
  const miniData = {
    verbs: loadVerbs(),
    academic: loadTrainerConfig("js/trainer-academic.js"),
    past: loadTrainerConfig("js/trainer-past.js"),
  };
  fs.writeFileSync(MINI_HTML_PATH, buildMiniHtml(miniData), "utf8");
  const pocketData = {
    verbs: miniData.verbs,
    academic: miniData.academic,
  };
  fs.writeFileSync(POCKET_HTML_PATH, buildPocketHtml(pocketData), "utf8");
  console.log(
    `cheatsheets.html + mini-cheatsheet.html + pocket-cards.html: ${counts.verbs} verbs, ${counts.academic} academic cards, ${counts.past} past rules`
  );
  if (!process.argv.includes("--no-pdf")) {
    await buildPdfs();
    await buildMiniPdf();
    await buildPocketPdfs();
    console.log(`PDFs written to ${path.relative(ROOT, PDF_DIR)}/`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
