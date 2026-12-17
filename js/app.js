/* ==========================================================================
   FORMA — irregular verbs trainer
   Vanilla JS, no build step. Progress is kept in localStorage.
   ========================================================================== */
(function () {
  "use strict";

  const VERBS = Array.isArray(window.FORMA_VERBS)
    ? [...window.FORMA_VERBS].sort((a, b) => a.number - b.number)
    : [];

  if (!VERBS.length) {
    document.addEventListener("DOMContentLoaded", () => {
      const panel = document.getElementById("panel-cards");
      if (panel) {
        panel.innerHTML =
          '<div class="dictionary-empty"><strong>Не удалось загрузить список глаголов.</strong><p>Обновите страницу.</p></div>';
      }
    });
    return;
  }

  const STORAGE_KEY = "forma-irregular-verbs-v1";
  const RANGE_KEYS = ["part1", "part2", "all"];
  const MODE_KEYS = ["cards", "quiz", "triples", "write", "errors", "dictionary"];
  const QUIZ_LENGTH = 10;
  const TRIPLE_LENGTH = 10;
  const WRITE_LENGTH = 10;
  const QUIZ_TYPES = ["meaning", "forms", "infinitive"];
  const TRIPLE_ROLES = [
    { key: "inf", label: "Infinitive", trKey: "infTr" },
    { key: "past", label: "Past Simple", trKey: "pastTr" },
    { key: "pp", label: "Participle II", trKey: "ppTr" },
  ];
  const ERROR_FORMATS = ["write", "triples"];
  const ERROR_TARGET_DEFAULT = 10;
  const ERROR_TARGET_MIN = 1;
  const ERROR_TARGET_MAX = 99;
  const VERB_BY_NUMBER = new Map(VERBS.map((verb) => [verb.number, verb]));

  const RANGE_META = {
    part1: {
      title: "Часть 1",
      label: "1–40",
      count: 40,
      ariaLabel: "Часть 1, глаголы с 1 по 40",
    },
    part2: {
      title: "Часть 2",
      label: "81–129",
      count: 48,
      ariaLabel: "Часть 2, глаголы с 81 по 129",
    },
    all: {
      title: "Весь список",
      label: "88 глаголов",
      count: 88,
      ariaLabel: "Весь список, 88 глаголов",
    },
  };

  const MODE_META = {
    cards: {
      label: "Карточки",
      hint: "Переворачивайте карточки и отмечайте то, что уже помните.",
    },
    quiz: {
      label: "Тест",
      hint: "10 смешанных вопросов по выбранному диапазону.",
    },
    triples: {
      label: "3 формы",
      hint: "Русское слово → выберите три формы. Тест из 10 вопросов или бесконечный режим.",
    },
    write: {
      label: "Письмо",
      hint: "Русское слово → впишите три формы. Тест из 10 или бесконечная цепочка.",
    },
    errors: {
      label: "Ошибки",
      hint: "1 полный прогон выбранного блока → цепочка ошибок; порог снятия настраивается.",
    },
    dictionary: {
      label: "Словарь",
      hint: "Весь выбранный список с транскрипцией и переводом.",
    },
  };

  const CONFETTI_COLORS = ["#171b14", "#ff6a3d", "#dff266", "#fffdf8", "#4d5dff"];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const reducerMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---------------------------------------------------------------------------
  // Storage
  // ---------------------------------------------------------------------------
  function sanitizeBests(value) {
    if (!value || typeof value !== "object") return {};
    const result = {};
    for (const key of RANGE_KEYS) {
      const score = value[key];
      if (typeof score === "number" && Number.isFinite(score)) {
        result[key] = Math.max(0, Math.min(10, Math.round(score)));
      }
    }
    return result;
  }

  function sanitizeStreaks(value) {
    if (!value || typeof value !== "object") return {};
    const result = {};
    for (const key of RANGE_KEYS) {
      const score = value[key];
      if (typeof score === "number" && Number.isFinite(score)) {
        result[key] = Math.min(9999, Math.max(0, Math.round(score)));
      }
    }
    return result;
  }

  function sanitizeErrorTarget(value) {
    const target = Number(value);
    return Number.isInteger(target) &&
      target >= ERROR_TARGET_MIN &&
      target <= ERROR_TARGET_MAX
      ? target
      : ERROR_TARGET_DEFAULT;
  }

  function sanitizeErrorTargets(value) {
    const result = {};
    for (const range of RANGE_KEYS) {
      result[range] = sanitizeErrorTarget(
        value && typeof value === "object" ? value[range] : undefined
      );
    }
    return result;
  }

  function sanitizeErrorData(value) {
    if (!value || typeof value !== "object") return {};
    const result = {};
    for (const range of RANGE_KEYS) {
      const entry = value[range];
      if (!entry || typeof entry !== "object") continue;
      const allowed = new Set(getRangeNumbers(range));
      const numbers = Array.isArray(entry.numbers)
        ? [...new Set(entry.numbers.filter((number) => allowed.has(number)))]
        : [];
      const ran = Boolean(entry.ran) || numbers.length > 0;
      if (!ran) continue;
      const rawBest =
        typeof entry.best === "number" && Number.isFinite(entry.best)
          ? Math.round(entry.best)
          : 0;
      const streaks = {};
      if (entry.streaks && typeof entry.streaks === "object") {
        for (const number of numbers) {
          const raw = entry.streaks[number] ?? entry.streaks[String(number)];
          if (typeof raw === "number" && Number.isFinite(raw)) {
            streaks[number] = Math.max(
              0,
              Math.min(ERROR_TARGET_MAX, Math.round(raw))
            );
          }
        }
      }
      result[range] = {
        ran: true,
        numbers,
        best: Math.max(0, Math.min(9999, rawBest)),
        streaks,
      };
    }

    return result;
  }

  function loadPersistedState() {
    const fallback = {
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
      errorTargets: sanitizeErrorTargets({}),
    };

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;

      const parsed = JSON.parse(raw);
      const known = Array.isArray(parsed.known)
        ? parsed.known.filter((number) => VERB_BY_NUMBER.has(number))
        : [];

      return {
        range: RANGE_KEYS.includes(parsed.range) ? parsed.range : fallback.range,
        mode: MODE_KEYS.includes(parsed.mode) ? parsed.mode : fallback.mode,
        known,
        quizBest: sanitizeBests(parsed.quizBest),
        tripleBest: sanitizeBests(parsed.tripleBest),
        tripleStreakBest: sanitizeStreaks(parsed.tripleStreakBest),
        writeBest: sanitizeBests(parsed.writeBest),
        writeStreakBest: sanitizeStreaks(parsed.writeStreakBest),
        errorData: sanitizeErrorData(parsed.errorData),
        errorFormat: ERROR_FORMATS.includes(parsed.errorFormat)
          ? parsed.errorFormat
          : fallback.errorFormat,
        errorTargets: sanitizeErrorTargets(parsed.errorTargets),
      };
    } catch (error) {
      return fallback;
    }
  }

  const persisted = loadPersistedState();

  const state = {
    range: persisted.range,
    mode: persisted.mode,
    known: new Set(persisted.known),
    quizBest: persisted.quizBest,
    tripleBest: persisted.tripleBest,
    tripleStreakBest: persisted.tripleStreakBest,
    writeBest: persisted.writeBest,
    writeStreakBest: persisted.writeStreakBest,
    errorData: persisted.errorData,
    errorFormat: persisted.errorFormat,
    errorTargets: persisted.errorTargets,
    study: null,
    quiz: null,
    triples: null,
    writing: null,
    errors: null,
    dictionary: {
      query: "",
      filter: "all",
    },
  };

  function persistState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          range: state.range,
          mode: state.mode,
          known: [...state.known].sort((a, b) => a - b),
          quizBest: state.quizBest,
          tripleBest: state.tripleBest,
          tripleStreakBest: state.tripleStreakBest,
          writeBest: state.writeBest,
          writeStreakBest: state.writeStreakBest,
          errorData: state.errorData,
          errorFormat: state.errorFormat,
          errorTargets: state.errorTargets,
        })
      );
    } catch (error) {
      // The app stays fully usable without localStorage.
    }
  }

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => {
      const map = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };
      return map[character];
    });
  }

  function shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [result[index], result[randomIndex]] = [result[randomIndex], result[index]];
    }
    return result;
  }

  function sample(items, length) {
    return shuffle(items).slice(0, Math.min(length, items.length));
  }

  function getRangeVerbs(rangeKey) {
    if (rangeKey === "all") return VERBS;
    return VERBS.filter((verb) => verb.part === rangeKey);
  }

  function getRangeNumbers(rangeKey) {
    return getRangeVerbs(rangeKey).map((verb) => verb.number);
  }

  function getVerb(number) {
    return VERB_BY_NUMBER.get(number);
  }

  function pluralizeVerbs(count) {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return `${count} глагол`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} глагола`;
    return `${count} глаголов`;
  }

  function divideIntoParts(value) {
    return String(value)
      .split(/\s*\/\s*|\s*,\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  function normalizeAnswer(value) {
    return String(value)
      .toLowerCase()
      .replace(/[,;/]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isFormCorrect(input, displayValue) {
    const normalizedInput = normalizeAnswer(input);
    if (!normalizedInput) return false;

    const parts = divideIntoParts(displayValue);
    if (!parts.length) return false;

    if (parts.some((part) => normalizeAnswer(part) === normalizedInput)) {
      return true;
    }

    if (parts.length > 1) {
      const inputTokens = normalizedInput.split(" ").sort().join(" ");
      const displayTokens = parts.map(normalizeAnswer).sort().join(" ");
      return inputTokens === displayTokens;
    }

    return false;
  }

  function cleanSpeechText(value) {
    return String(value)
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/[\/,]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function allFormsSpeech(verb) {
    return [verb.inf, divideIntoParts(verb.past).join(", "), divideIntoParts(verb.pp).join(", ")]
      .filter(Boolean)
      .join(", ");
  }

  function wordSizeClass(value) {
    const length = String(value).length;
    if (length >= 10) return "is-xlong";
    if (length >= 8) return "is-long";
    return "";
  }

  function formsSizeClass(...values) {
    const length = Math.max(...values.map((value) => String(value).length));
    if (length >= 10) return "is-xlong";
    if (length >= 8) return "is-long";
    return "";
  }

  function icon(name, className = "icon") {
    return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function audioButton(speakValue, label, extraClass = "") {
    return `<button type="button" class="audio-button ${extraClass}" data-action="speak" data-speak="${escapeHtml(
      speakValue
    )}" aria-label="${escapeHtml(label)}">${icon("audio")}</button>`;
  }

  function verbLine(verb, withTranslation = true) {
    const line = `${verb.inf} — ${verb.past} — ${verb.pp}`;
    return withTranslation ? `${line} · ${verb.translation}` : line;
  }

  function confettiMarkup(count = 28) {
    const pieces = Array.from({ length: count }, (_, index) => {
      const x = 4 + Math.round(Math.random() * 92);
      const delay = (Math.random() * 0.5).toFixed(2);
      const duration = (2.7 + Math.random() * 1.9).toFixed(2);
      const rotate = Math.round(Math.random() * 300 - 150);
      const drift = Math.round(Math.random() * 160 - 80);
      const color = CONFETTI_COLORS[index % CONFETTI_COLORS.length];
      return `<i style="--x:${x}%;--c:${color};--d:${duration}s;--delay:${delay}s;--r:${rotate}deg;--drift:${drift}px"></i>`;
    }).join("");
    return `<div class="confetti" aria-hidden="true">${pieces}</div>`;
  }

  // ---------------------------------------------------------------------------
  // Toast and screen-reader announcements
  // ---------------------------------------------------------------------------
  let toastTimer = null;
  let srTimer = null;

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
  }

  function ensureStatusNode() {
    let node = $("#srStatus");
    if (!node) {
      node = document.createElement("div");
      node.id = "srStatus";
      node.className = "visually-hidden";
      node.setAttribute("role", "status");
      node.setAttribute("aria-live", "polite");
      node.setAttribute("aria-atomic", "true");
      document.body.appendChild(node);
    }
    return node;
  }

  function announce(message) {
    const node = ensureStatusNode();
    window.clearTimeout(srTimer);
    node.textContent = "";
    srTimer = window.setTimeout(() => {
      node.textContent = message;
    }, 35);
  }

  function focusAfterRender(selector) {
    const element = typeof selector === "string" ? $(selector) : selector;
    if (element && typeof element.focus === "function") {
      element.focus({ preventScroll: true });
    }
  }

  function scrollToWorkspace() {
    const workspace = $("#workspace");
    if (!workspace) return;
    workspace.scrollIntoView({
      behavior: reducerMotion.matches ? "auto" : "smooth",
      block: "start",
    });
  }

  // ---------------------------------------------------------------------------
  // Speech synthesis
  // ---------------------------------------------------------------------------
  const speechSupported =
    "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined";

  function speak(value) {
    if (!speechSupported) {
      showToast("Похоже, браузер не умеет озвучивать текст");
      return;
    }

    const text = cleanSpeechText(value);
    if (!text) return;

    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = "en-GB";
      utterance.rate = 0.82;
      utterance.pitch = 1;

      const voices = synth.getVoices();
      const voice =
        voices.find((candidate) => /^en[-_]GB/i.test(candidate.lang)) ||
        voices.find((candidate) => /^en/i.test(candidate.lang));
      if (voice) utterance.voice = voice;

      synth.speak(utterance);
    } catch (error) {
      showToast("Не получилось включить озвучку");
    }
  }

  // ---------------------------------------------------------------------------
  // Ticker
  // ---------------------------------------------------------------------------
  function renderTicker() {
    const track = $("#tickerTrack");
    if (!track) return;

    const numbers = [1, 7, 14, 25, 30, 36, 86, 89, 101, 116, 129];
    const items = numbers
      .map((number) => getVerb(number))
      .filter(Boolean)
      .map(
        (verb) =>
          `<span class="ticker-item">${escapeHtml(verb.inf)} <i>·</i> ${escapeHtml(
            verb.past
          )} <i>·</i> ${escapeHtml(verb.pp)}</span>`
      )
      .join("");

    const group = `<div class="ticker-group">${items}</div>`;
    track.innerHTML = group + group;
  }

  // ---------------------------------------------------------------------------
  // Progress UI
  // ---------------------------------------------------------------------------
  function updateProgressUI() {
    const total = VERBS.length;
    const knownCount = state.known.size;
    const percent = total ? Math.round((knownCount / total) * 100) : 0;

    $$("[data-known-count]").forEach((element) => {
      element.textContent = String(knownCount);
    });

    $$("[data-progress-ring]").forEach((ring) => {
      ring.style.setProperty("--progress", String(percent));
    });

    $$("[data-overall-percent]").forEach((element) => {
      element.textContent = `${percent}%`;
    });

    const headerProgress = $("#headerProgress");
    if (headerProgress) {
      headerProgress.setAttribute("aria-label", `Выучено ${knownCount} из ${total} глаголов`);
    }

    const overallProgress = $("#overallProgress");
    if (overallProgress) {
      overallProgress.setAttribute(
        "aria-label",
        `Общий прогресс: выучено ${knownCount} из ${total} глаголов, ${percent}%`
      );
    }

    RANGE_KEYS.forEach((rangeKey) => {
      const numbers = getRangeNumbers(rangeKey);
      const done = numbers.filter((number) => state.known.has(number)).length;
      const rangePercent = numbers.length ? Math.round((done / numbers.length) * 100) : 0;

      $$(`[data-range-known="${rangeKey}"]`).forEach((element) => {
        element.textContent = String(done);
      });

      $$(`[data-range-bar="${rangeKey}"]`).forEach((bar) => {
        bar.style.width = `${rangePercent}%`;
      });
    });
  }

  function updateRangeUI() {
    $$("#trainer-irregular .range-card").forEach((card) => {
      const active = card.dataset.range === state.range;
      card.classList.toggle("is-active", active);
      card.setAttribute("aria-pressed", String(active));
    });

    const missingNote = $("#missingNote");
    if (missingNote) {
      missingNote.hidden = state.range === "part1";
    }
  }

  function updateModeUI() {
    $$("#trainer-irregular .mode-tab").forEach((tab) => {
      const active = tab.dataset.mode === state.mode;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });

    $$("#trainer-irregular .panel").forEach((panel) => {
      panel.hidden = panel.dataset.panel !== state.mode;
    });

    const hint = $("#modeHint");
    if (hint) hint.textContent = MODE_META[state.mode].hint;
  }

  function renderChrome() {
    updateRangeUI();
    updateModeUI();
    updateProgressUI();
  }

  function renderAll() {
    renderChrome();
    renderActivePanel();
  }

  function renderActivePanel() {
    switch (state.mode) {
      case "cards":
        renderStudy();
        break;
      case "quiz":
        renderQuiz();
        break;
      case "triples":
        renderTriples();
        break;
      case "write":
        renderWriting();
        break;
      case "errors":
        renderErrors();
        break;
      case "dictionary":
        renderDictionary();
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Range and mode changes
  // ---------------------------------------------------------------------------
  function setRange(rangeKey) {
    if (!RANGE_KEYS.includes(rangeKey) || rangeKey === state.range) return;

    state.range = rangeKey;
    state.dictionary.query = "";
    state.dictionary.filter = "all";
    startStudy("learn");
    resetQuiz();
    resetTriples();
    resetWriting();
    resetErrors();
    persistState();
    renderAll();
  }

  function setMode(mode, options = {}) {
    if (!MODE_KEYS.includes(mode)) return;

    state.mode = mode;
    if (mode !== "cards" && state.study) {
      state.study.flipped = false;
    }
    persistState();
    updateModeUI();

    if (options.scroll) scrollToWorkspace();

    renderActivePanel();
    announce(`Режим: ${MODE_META[mode].label}.`);
  }

  // ---------------------------------------------------------------------------
  // Study (flashcards)
  // ---------------------------------------------------------------------------
  function startStudy(session = "learn") {
    const numbers = getRangeNumbers(state.range);
    const queue =
      session === "review"
        ? shuffle(numbers)
        : shuffle(numbers.filter((number) => !state.known.has(number)));

    state.study = {
      queue,
      index: 0,
      flipped: false,
      session,
      finished: false,
      empty: queue.length === 0,
    };
  }

  function currentStudyVerb() {
    if (!state.study || !state.study.queue.length) return null;
    return getVerb(state.study.queue[state.study.index]);
  }

  function studyAsideHTML() {
    const numbers = getRangeNumbers(state.range);
    const total = numbers.length;
    const learned = numbers.filter((number) => state.known.has(number)).length;
    const percent = total ? Math.round((learned / total) * 100) : 0;

    return `
      <aside class="study-aside" aria-label="Прогресс по выбранному разделу">
        <p class="aside-kicker">В этом разделе</p>
        <div class="aside-progress-head">
          <strong>${learned}<span> / ${total}</span></strong>
          <span>${percent}%</span>
        </div>
        <div class="progress-bar" aria-hidden="true"><span style="width:${percent}%"></span></div>
        <p class="aside-text">Отмечайте «Знаю», когда обе формы вспоминаются без подсказки. Словарь и тест помогут вернуться к тому, что пока забывается.</p>
        <div class="aside-rule"></div>
        <p class="aside-kicker">Горячие клавиши</p>
        <ul class="shortcuts">
          <li><span>Перевернуть карточку</span><span class="shortcut-keys"><kbd>Space</kbd></span></li>
          <li><span>Повторить</span><span class="shortcut-keys"><kbd>←</kbd></span></li>
          <li><span>Отметить «Знаю»</span><span class="shortcut-keys"><kbd>→</kbd></span></li>
        </ul>
        <button type="button" class="aside-action aside-action-primary" data-mode="quiz">
          <span>Проверить себя в тесте</span>
          ${icon("arrow-right")}
        </button>
      </aside>
    `;
  }

  function renderStudyCard(focus = false) {
    const st = state.study;
    const verb = currentStudyVerb();
    if (!verb) return;

    const total = st.queue.length;
    const position = st.index + 1;
    const flipped = st.flipped;
    const queuePercent = total ? Math.round((st.index / total) * 100) : 0;
    const frontWordClass = wordSizeClass(verb.inf);
    const backInfinityClass = wordSizeClass(verb.inf);
    const formsClass = formsSizeClass(verb.past, verb.pp);

    const frontInert = flipped ? "inert" : "";
    const backInert = flipped ? "" : "inert";

    const panel = $("#panel-cards");
    panel.innerHTML = `
      <div class="study-layout">
        <div class="study-main">
          <div class="study-meta">
            <div class="study-count">
              <span class="meta-label">${st.session === "review" ? "Повторение" : "Карточка"}</span>
              <strong>${String(position).padStart(2, "0")} <span>/ ${String(total).padStart(
                2,
                "0"
              )}</span></strong>
            </div>
            <button type="button" class="text-button" data-action="study-shuffle">
              ${icon("shuffle")}
              Перемешать
            </button>
          </div>

          <div class="flashcard${flipped ? " is-flipped" : ""}" tabindex="-1">
            <div class="flashcard-face flashcard-front" data-card-flip aria-hidden="${flipped}" ${frontInert}>
              <div class="card-top">
                <span class="card-number">№ ${verb.number}</span>
                <span class="card-kicker">Infinitive</span>
                ${audioButton(verb.inf, `Произнести ${verb.inf}`)}
              </div>
              <div class="card-center">
                <h3 class="card-word ${frontWordClass}">${escapeHtml(verb.inf)}</h3>
                <p class="card-transcription">${escapeHtml(verb.infTr)}</p>
                <p class="card-translation">${escapeHtml(verb.translation)}</p>
              </div>
              <div class="card-bottom">
                <p class="card-prompt">Вспомните Past Simple и Participle II</p>
                <button type="button" class="btn btn-primary btn-card" data-action="study-flip">
                  Показать формы
                  <kbd class="kbd kbd-space">Space</kbd>
                </button>
              </div>
            </div>

            <div class="flashcard-face flashcard-back" aria-hidden="${!flipped}" ${backInert}>
              <div class="card-top">
                <span class="card-number">№ ${verb.number}</span>
                <span class="card-kicker">Три формы</span>
                ${audioButton(allFormsSpeech(verb), "Прослушать три формы")}
              </div>
              <div class="back-header">
                <h3 class="back-infinitive ${backInfinityClass}">${escapeHtml(verb.inf)}</h3>
                <p class="back-translation">${escapeHtml(verb.translation)}</p>
              </div>
              <div class="forms-grid ${formsClass}">
                <div class="form-block">
                  <div class="form-top">
                    <span class="form-label">Past Simple</span>
                    <span class="form-index">II</span>
                  </div>
                  <strong class="form-value">${escapeHtml(verb.past)}</strong>
                  <span class="form-tr">${escapeHtml(verb.pastTr)}</span>
                </div>
                <div class="form-block">
                  <div class="form-top">
                    <span class="form-label">Participle II</span>
                    <span class="form-index">III</span>
                  </div>
                  <strong class="form-value">${escapeHtml(verb.pp)}</strong>
                  <span class="form-tr">${escapeHtml(verb.ppTr)}</span>
                </div>
              </div>
              <div class="card-bottom back-bottom">
                <div class="choice-row">
                  <button type="button" class="btn btn-ghost" data-action="study-repeat">
                    ${icon("repeat")}
                    Повторить
                    <kbd class="kbd">←</kbd>
                  </button>
                  <button type="button" class="btn btn-know" data-action="study-know">
                    ${icon("check")}
                    Знаю
                    <kbd class="kbd">→</kbd>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="study-footer">
            <div class="study-progress" aria-hidden="true"><span style="width:${queuePercent}%"></span></div>
            <span class="study-footer-note">Пройдено ${st.index} из ${total}</span>
          </div>
        </div>
        ${studyAsideHTML()}
      </div>
    `;

    if (focus) {
      focusAfterRender($("#panel-cards .flashcard"));
      announce(
        `Карточка ${position} из ${total}. ${verb.inf}. ${verb.translation}. Вспомните формы.`
      );
    }
  }

  function completionActionsHTML({ remaining, total, session }) {
    if (remaining > 0) {
      return `
        <button type="button" class="btn btn-primary btn-large" data-action="study-start-learn">
          Повторить оставшиеся (${remaining})
          ${icon("arrow-right")}
        </button>
        <button type="button" class="btn btn-secondary btn-large" data-mode="quiz">
          Проверить себя в тесте
        </button>
      `;
    }

    if (session === "review") {
      return `
        <button type="button" class="btn btn-primary btn-large" data-mode="quiz">
          Закрепить в тесте
          ${icon("arrow-right")}
        </button>
        <button type="button" class="btn btn-secondary btn-large" data-action="study-start-review">
          Повторить ещё раз
        </button>
      `;
    }

    return `
      <button type="button" class="btn btn-primary btn-large" data-mode="quiz">
        Пройти тест
        ${icon("arrow-right")}
      </button>
      <button type="button" class="btn btn-secondary btn-large" data-action="study-start-review">
        Повторить все карточки
      </button>
    `;
  }

  function renderStudyCompletion({ empty = false } = {}) {
    const st = state.study;
    const numbers = getRangeNumbers(state.range);
    const total = numbers.length;
    const learned = numbers.filter((number) => state.known.has(number)).length;
    const remaining = total - learned;
    const perfect = remaining === 0;
    const rangeLabel =
      state.range === "all" ? "Весь список" : RANGE_META[state.range].title;
    const completedBySession = Boolean(st && st.finished);
    const showConfetti = perfect && completedBySession;

    let title;
    let text;
    let kicker;
    let finishIcon;

    if (empty) {
      title = "Всё уже выучено.";
      text = `В этом разделе ${pluralizeVerbs(total)}. Отмечайте «Знаю» только тогда, когда формы действительно вспоминаются без подсказки.`;
      kicker = "Готово";
      finishIcon = "check-circle";
    } else if (perfect) {
      title =
        st.session === "review"
          ? "Повторение завершено."
          : state.range === "all"
          ? "Весь список пройден."
          : `${rangeLabel} пройдена.`;
      text =
        st.session === "review"
          ? `Вы прошли все ${pluralizeVerbs(total)} ещё раз — формы остаются на месте.`
          : `Вы отметили как выученные все ${pluralizeVerbs(total)}. Теперь их можно закрепить в тесте.`;
      kicker = st.session === "review" ? "Повторение" : "Круг завершён";
      finishIcon = "check-circle";
    } else {
      title = "Круг завершён.";
      text = `Выучено ${learned} из ${total}. Осталось ${pluralizeVerbs(
        remaining
      )} — их можно пройти ещё раз прямо сейчас.`;
      kicker = st.session === "review" ? "Повторение" : "Круг завершён";
      finishIcon = "repeat";
    }

    const actions = empty
      ? `
        <button type="button" class="btn btn-primary btn-large" data-mode="quiz">
          Проверить себя в тесте
          ${icon("arrow-right")}
        </button>
        <button type="button" class="btn btn-secondary btn-large" data-action="study-start-review">
          Повторить все карточки
        </button>
      `
      : completionActionsHTML({ remaining, total, session: st.session });

    const panel = $("#panel-cards");
    panel.innerHTML = `
      <div class="study-layout">
        <div class="study-main">
          <div class="study-meta">
            <div class="study-count">
              <span class="meta-label">${kicker}</span>
              <strong>${String(total).padStart(2, "0")} <span>глаголов</span></strong>
            </div>
          </div>
          <section class="completion-card ${perfect ? "is-complete" : ""}" aria-label="${escapeHtml(
            title
          )}">
            ${showConfetti ? confettiMarkup() : ""}
            <div class="completion-icon">${icon(finishIcon)}</div>
            <p class="eyebrow">${kicker}</p>
            <h3 tabindex="-1">${escapeHtml(title)}</h3>
            <p>${escapeHtml(text)}</p>
            <div class="completion-stats" aria-label="Итоги круга">
              <div><strong>${learned}</strong><span>выучено</span></div>
              <div><strong>${remaining}</strong><span>осталось</span></div>
              <div><strong>${total}</strong><span>в разделе</span></div>
            </div>
            <div class="completion-actions">${actions}</div>
          </section>
        </div>
        ${studyAsideHTML()}
      </div>
    `;

    if (!empty && showConfetti) {
      announce(`${title} Выучено ${learned} из ${total}.`);
    } else {
      announce(`${title} ${text}`);
    }
  }

  function renderStudy(options = {}) {
    const focus = Boolean(options.focus);
    const st = state.study;

    if (!st) {
      startStudy("learn");
      renderStudy(options);
      return;
    }

    if (!st.queue.length) {
      renderStudyCompletion({ empty: true });
      if (focus) focusAfterRender($("#panel-cards .completion-card h3"));
      return;
    }

    if (st.finished) {
      renderStudyCompletion();
      if (focus) focusAfterRender($("#panel-cards .completion-card h3"));
      return;
    }

    renderStudyCard(focus);
  }

  function syncFlashcardFlip() {
    const card = $("#panel-cards .flashcard");
    if (!card) return;

    const flipped = Boolean(state.study.flipped);
    const front = $(".flashcard-front", card);
    const back = $(".flashcard-back", card);

    card.classList.toggle("is-flipped", flipped);

    if (front) {
      front.inert = flipped;
      front.setAttribute("aria-hidden", String(flipped));
    }
    if (back) {
      back.inert = !flipped;
      back.setAttribute("aria-hidden", String(!flipped));
    }
  }

  function setStudyFlip(flipped) {
    if (!state.study || state.study.finished || !state.study.queue.length) return;

    state.study.flipped = flipped;
    syncFlashcardFlip();

    const verb = currentStudyVerb();
    focusAfterRender($("#panel-cards .flashcard"));

    if (flipped && verb) {
      announce(`Past Simple: ${verb.past}. Participle II: ${verb.pp}.`);
    } else {
      announce("Карточка перевёрнута обратной стороной.");
    }
  }

  function advanceStudy() {
    const st = state.study;
    st.index += 1;
    st.flipped = false;

    if (st.index >= st.queue.length) {
      st.finished = true;
      renderStudy({ focus: true });
      return;
    }

    renderStudy({ focus: true });
  }

  function handleStudyKnow() {
    const st = state.study;
    if (!st || st.finished || !st.queue.length || !st.flipped) return;

    const number = st.queue[st.index];
    const verb = getVerb(number);
    const firstTime = !state.known.has(number);

    state.known.add(number);
    if (firstTime) {
      persistState();
      updateProgressUI();
    }

    if (firstTime) {
      announce(`${verb.inf} — добавлено в выученные.`);
    }
    advanceStudy();
  }

  function handleStudyRepeat() {
    const st = state.study;
    if (!st || st.finished || !st.queue.length || !st.flipped) return;
    advanceStudy();
  }

  function handleStudyShuffle() {
    const st = state.study;
    if (!st || st.finished || !st.queue.length) return;

    const remaining = st.queue.slice(st.index);
    st.queue = shuffle(remaining);
    st.index = 0;
    st.flipped = false;
    st.finished = false;
    renderStudy({ focus: true });
    announce("Оставшиеся карточки перемешаны.");
  }

  // ---------------------------------------------------------------------------
  // Quiz
  // ---------------------------------------------------------------------------
  function resetQuiz() {
    state.quiz = {
      stage: "start",
      questions: [],
      index: 0,
      correct: 0,
      wrong: [],
      selected: null,
      answered: false,
    };
  }

  function valueForQuestion(verb, type) {
    if (type === "meaning") return verb.translation;
    if (type === "forms") return `${verb.past} / ${verb.pp}`;
    return verb.inf;
  }

  function createQuizQuestion(verb, type, pool) {
    const correctValue = valueForQuestion(verb, type);
    const wrongValues = [];

    for (const candidate of shuffle(pool.filter((item) => item.number !== verb.number))) {
      const value = valueForQuestion(candidate, type);
      if (value !== correctValue && !wrongValues.includes(value)) {
        wrongValues.push(value);
      }
      if (wrongValues.length === 3) break;
    }

    const options = shuffle([
      { label: correctValue, isCorrect: true },
      ...wrongValues.map((label) => ({ label, isCorrect: false })),
    ]);

    const base = {
      verbNumber: verb.number,
      type,
      options,
      correctIndex: options.findIndex((option) => option.isCorrect),
      selected: null,
      answered: false,
    };

    if (type === "meaning") {
      return {
        ...base,
        kicker: "Перевод",
        question: "Что значит этот глагол?",
        promptMain: verb.inf,
        promptSub: verb.infTr,
      };
    }

    if (type === "forms") {
      return {
        ...base,
        kicker: "Формы",
        question: "Выберите Past Simple и Participle II",
        promptMain: verb.inf,
        promptSub: verb.translation,
      };
    }

    return {
      ...base,
      kicker: "Инфинитив",
      question: "Какой инфинитив у этих форм?",
      promptMain: `${verb.past} / ${verb.pp}`,
      promptSub: verb.translation,
    };
  }

  function buildQuizTypeBag(length) {
    const bag = [];
    while (bag.length < length) {
      bag.push(...shuffle([...QUIZ_TYPES]));
    }
    return shuffle(bag.slice(0, length));
  }

  function startQuizRound() {
    const pool = getRangeVerbs(state.range);
    const picked = sample(pool, QUIZ_LENGTH);
    const types = buildQuizTypeBag(picked.length);
    const questions = picked.map((verb, index) =>
      createQuizQuestion(verb, types[index], pool)
    );

    state.quiz = {
      stage: "playing",
      questions,
      index: 0,
      correct: 0,
      wrong: [],
      selected: null,
      answered: false,
    };

    renderQuiz({ focusOption: true });
    announce(`Тест начат. ${questions.length} вопросов.`);
  }

  function currentQuizQuestion() {
    return state.quiz.questions[state.quiz.index];
  }

  function quizStartHTML() {
    const range = RANGE_META[state.range];
    const best = state.quizBest[state.range];
    const hasBest = typeof best === "number";
    const bestText = hasBest
      ? `Лучший результат в разделе: <strong>${best} / ${QUIZ_LENGTH}</strong>`
      : "Первый заход — пока без рекорда";

    return `
      <div class="practice-start">
        <div class="practice-copy">
          <p class="eyebrow">Тест · ${QUIZ_LENGTH} вопросов</p>
          <h3>Проверьте, что осталось в памяти.</h3>
          <p class="practice-lead">Десять смешанных вопросов по диапазону ${escapeHtml(
            range.label
          )}: перевод, две формы и поиск инфинитива. Без таймера — думайте спокойно.</p>
          <div class="practice-chips">
            <span class="practice-chip">${icon("spark")} Перевод</span>
            <span class="practice-chip">${icon("spark")} Формы</span>
            <span class="practice-chip">${icon("spark")} Инфинитив</span>
          </div>
          <div class="practice-best ${hasBest ? "" : "is-empty"}">
            ${icon(hasBest ? "check-circle" : "spark")}
            <span>${bestText}</span>
          </div>
          <div class="practice-actions">
            <button type="button" class="btn btn-primary btn-large" data-action="quiz-start">
              Начать тест
              ${icon("arrow-right")}
            </button>
            <span class="practice-note">10 вопросов · примерно 3 минуты</span>
          </div>
        </div>
        <div class="practice-visual" data-kind="quiz" aria-hidden="true">
          <div>
            <span class="visual-kicker">Раунд</span>
            <strong class="visual-number">10</strong>
            <span class="visual-caption">вопросов<br>примерно 3 минуты</span>
          </div>
          <div class="visual-stack">
            <span class="visual-option"><i>A</i> arise / arose</span>
            <span class="visual-option"><i>B</i> broke / broken</span>
            <span class="visual-option"><i>C</i> wrote / written</span>
          </div>
        </div>
      </div>
    `;
  }

  function quizPlayingHTML() {
    const quiz = state.quiz;
    const question = currentQuizQuestion();
    const total = quiz.questions.length;
    const number = quiz.index + 1;
    const answered = quiz.answered;
    const selected = quiz.selected;
    const isCorrectSelected = answered && selected !== null && selected >= 0
      ? Boolean(question.options[selected].isCorrect)
      : false;
    const correctOption = question.options[question.correctIndex];
    const verb = getVerb(question.verbNumber);
    const progress = Math.round(((quiz.index + (answered ? 1 : 0)) / total) * 100);
    const promptClass = question.promptMain.length >= 9 ? " is-long" : "";
    const nextLabel = number >= total ? "Показать результат" : "Следующий вопрос";

    const optionsHTML = question.options
      .map((option, index) => {
        const classes = ["quiz-option"];
        const isCorrect = answered && option.isCorrect;
        const isWrong = answered && selected === index && !option.isCorrect;

        if (isCorrect) classes.push("is-correct");
        if (isWrong) classes.push("is-wrong");
        if (answered && !isCorrect && !isWrong) classes.push("is-muted");

        const mark = isCorrect
          ? `<span class="option-mark">${icon("check")}</span>`
          : isWrong
          ? `<span class="option-mark">${icon("close")}</span>`
          : "";

        return `
          <button type="button" class="${classes.join(" ")}" data-action="quiz-answer" data-option="${index}" ${
          answered ? "disabled" : ""
        }>
            <span class="option-letter">${"ABCD"[index]}</span>
            <span class="option-text">${escapeHtml(option.label)}</span>
            ${mark}
          </button>
        `;
      })
      .join("");

    const feedback = answered
      ? `
        <div class="feedback ${isCorrectSelected ? "is-correct" : "is-wrong"}" role="status">
          <span class="feedback-icon">${icon(isCorrectSelected ? "check" : "close")}</span>
          <div>
            <p class="feedback-title">${
              isCorrectSelected
                ? "Верно!"
                : `Правильный ответ: ${escapeHtml(correctOption.label)}`
            }</p>
            <p class="feedback-detail">${escapeHtml(verbLine(verb))}</p>
          </div>
        </div>
      `
      : "";

    const actions = answered
      ? `
        <div class="quiz-actions">
          <p class="quiz-shortcut-note"><kbd>Enter</kbd> — дальше</p>
          <button type="button" class="btn btn-primary" data-action="quiz-next">
            ${nextLabel}
            ${icon("arrow-right")}
          </button>
        </div>
      `
      : `
        <div class="quiz-actions">
          <p class="quiz-shortcut-note">Клавиши <kbd>1</kbd>–<kbd>4</kbd> тоже работают</p>
        </div>
      `;

    return `
      <div class="quiz-shell">
        <div class="quiz-top">
          <div>
            <span class="quiz-kicker">${escapeHtml(question.kicker)}</span>
            <h3>${escapeHtml(question.question)}</h3>
          </div>
          <span class="quiz-counter">Вопрос ${number} из ${total}</span>
        </div>
        <div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>
        <div class="quiz-prompt">
          <div class="quiz-prompt-main${promptClass}">${escapeHtml(question.promptMain)}</div>
          <div class="quiz-prompt-sub">${escapeHtml(question.promptSub)}</div>
        </div>
        <div class="quiz-options" role="group" aria-label="Варианты ответа">${optionsHTML}</div>
        ${feedback}
        ${actions}
      </div>
    `;
  }

  function quizResultCopy(score, total) {
    const ratio = total ? score / total : 0;
    if (score === total) {
      return {
        title: "Идеально. Формы на месте.",
        text: `Все ${total} ответов верны. Теперь эти глаголы можно проверить в письме — попробуйте вспомнить формы без вариантов.`,
      };
    }
    if (ratio >= 0.8) {
      return {
        title: "Почти идеально.",
        text: `Верно ${score} из ${total}. Осталось подтянуть пару форм — и можно переходить к письменной практике.`,
      };
    }
    if (ratio >= 0.6) {
      return {
        title: "Хорошая база.",
        text: `Верно ${score} из ${total}. Загляните в разбор ошибок ниже, а затем повторите карточки.`,
      };
    }
    return {
      title: "Есть куда расти.",
      text: `Верно ${score} из ${total}. Это нормальная точка старта: разберите ошибки и вернитесь к карточкам.`,
    };
  }

  function wrongListHTML(numbers) {
    if (!numbers.length) {
      return '<div class="wrong-empty">Ошибок нет — все ответы верны.</div>';
    }

    const items = numbers
      .map((number) => {
        const verb = getVerb(number);
        if (!verb) return "";
        return `
          <div class="result-wrong-item">
            <span class="wrong-number">№ ${verb.number}</span>
            <div class="wrong-main">
              <div class="wrong-word">${escapeHtml(verb.inf)}</div>
              <div class="wrong-forms">${escapeHtml(verb.past)} — ${escapeHtml(verb.pp)}</div>
            </div>
            <div class="wrong-translation">${escapeHtml(verb.translation)}</div>
          </div>
        `;
      })
      .join("");

    return `<div class="result-wrong-list">${items}</div>`;
  }

  function quizResultHTML() {
    const quiz = state.quiz;
    const total = quiz.questions.length;
    const score = quiz.correct;
    const copy = quizResultCopy(score, total);
    const ratio = total ? score / total : 0;
    const best = state.quizBest[state.range];

    return `
      <section class="result-shell" aria-labelledby="quiz-result-title">
        ${ratio >= 0.8 ? confettiMarkup(24) : ""}
        <div class="result-head">
          <div class="result-score" aria-hidden="true">
            <strong>${score}</strong>
            <span>из ${total}</span>
          </div>
          <div class="result-copy">
            <p class="eyebrow">Результат теста</p>
            <h3 id="quiz-result-title" tabindex="-1">${escapeHtml(copy.title)}</h3>
            <p>${escapeHtml(copy.text)}</p>
            <div class="result-best">
              ${icon("check-circle")}
              <span>Лучший результат: ${best} / ${total}</span>
            </div>
          </div>
        </div>
        <div class="result-wrong">
          <h4>Разобрать ошибки</h4>
          <p class="result-wrong-note">Эти глаголы стоит повторить в карточках.</p>
          ${wrongListHTML(quiz.wrong)}
        </div>
        <div class="result-actions">
          <button type="button" class="btn btn-primary btn-large" data-action="quiz-start">
            Пройти ещё раз
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-mode="cards" data-scroll="true">
            К карточкам
          </button>
        </div>
      </section>
    `;
  }

  function renderQuiz(options = {}) {
    const panel = $("#panel-quiz");

    if (state.quiz.stage === "start") {
      panel.innerHTML = quizStartHTML();
      if (options.focusStart) focusAfterRender('[data-action="quiz-start"]');
      return;
    }

    if (state.quiz.stage === "playing") {
      panel.innerHTML = quizPlayingHTML();
      if (options.focusOption) focusAfterRender("#panel-quiz .quiz-option");
      if (options.focusNext) focusAfterRender('#panel-quiz [data-action="quiz-next"]');
      return;
    }

    panel.innerHTML = quizResultHTML();
    if (options.focusHeading) focusAfterRender("#quiz-result-title");
  }

  function answerQuiz(optionIndex) {
    const quiz = state.quiz;
    if (quiz.stage !== "playing" || quiz.answered) return;
    const question = currentQuizQuestion();
    if (!question || optionIndex < 0 || optionIndex >= question.options.length) return;

    quiz.answered = true;
    quiz.selected = optionIndex;
    const isCorrect = Boolean(question.options[optionIndex].isCorrect);

    if (isCorrect) {
      quiz.correct += 1;
    } else {
      quiz.wrong.push(question.verbNumber);
    }

    const verb = getVerb(question.verbNumber);
    announce(
      isCorrect
        ? `Верно. ${verb.inf} — ${verb.past} — ${verb.pp}.`
        : `Неверно. Правильный ответ: ${question.options[question.correctIndex].label}.`
    );

    renderQuiz({ focusNext: true });
  }

  function nextQuiz() {
    const quiz = state.quiz;
    if (quiz.stage !== "playing" || !quiz.answered) return;

    if (quiz.index + 1 < quiz.questions.length) {
      quiz.index += 1;
      quiz.selected = null;
      quiz.answered = false;
      renderQuiz({ focusOption: true });
      return;
    }

    quiz.stage = "result";
    const previousBest = state.quizBest[state.range];
    if (typeof previousBest !== "number" || quiz.correct > previousBest) {
      state.quizBest[state.range] = quiz.correct;
    }
    persistState();
    renderQuiz({ focusHeading: true });
  }

  // ---------------------------------------------------------------------------
  // Triples: Russian translation → choose the three forms
  // ---------------------------------------------------------------------------
  function resetTriples() {
    state.triples = {
      stage: "start",
      endless: false,
      questions: [],
      index: 0,
      correct: 0,
      total: 0,
      wrong: [],
      selected: [],
      checked: false,
      currentCorrect: false,
      streak: 0,
      bestStreak: 0,
    };
  }

  function currentTripleQuestion() {
    if (!state.triples || !state.triples.questions.length) return null;
    return state.triples.questions[state.triples.index];
  }

  function buildTripleQuestion(verb, pool) {
    const others = shuffle(pool.filter((item) => item.number !== verb.number));
    const options = [];

    for (const role of TRIPLE_ROLES) {
      const correctText = verb[role.key];
      options.push({
        roleKey: role.key,
        roleLabel: role.label,
        text: correctText,
        isCorrect: true,
      });

      let distractor = null;
      for (const other of others) {
        const candidate = other[role.key];
        if (
          candidate !== correctText &&
          !options.some(
            (option) => option.roleKey === role.key && option.text === candidate
          )
        ) {
          distractor = candidate;
          break;
        }
      }

      if (!distractor) {
        outer: for (const other of others) {
          for (const altRole of TRIPLE_ROLES) {
            const candidate = other[altRole.key];
            if (
              candidate !== correctText &&
              !options.some(
                (option) => option.roleKey === role.key && option.text === candidate
              )
            ) {
              distractor = candidate;
              break outer;
            }
          }
        }
      }

      if (!distractor) {
        distractor = `—${verb.number}`;
      }

      options.push({
        roleKey: role.key,
        roleLabel: role.label,
        text: distractor,
        isCorrect: false,
      });
    }

    return {
      verbNumber: verb.number,
      options: shuffle(options),
    };
  }

  function buildTripleDeck(pool) {
    return shuffle(pool).map((verb) => buildTripleQuestion(verb, pool));
  }

  function startTriplesRound(endless = false) {
    const pool = getRangeVerbs(state.range);
    const questions = endless
      ? buildTripleDeck(pool)
      : sample(pool, TRIPLE_LENGTH).map((verb) => buildTripleQuestion(verb, pool));

    state.triples = {
      stage: "playing",
      endless: Boolean(endless),
      questions,
      index: 0,
      correct: 0,
      total: 0,
      wrong: [],
      selected: [],
      checked: false,
      currentCorrect: false,
      streak: 0,
      bestStreak: 0,
    };

    renderTriples({ focusOption: true });
    announce(
      endless
        ? "Бесконечный тренажёр «3 формы» начат."
        : `Тренажёр «3 формы» начат. ${questions.length} вопросов.`
    );
  }

  function toggleTripleOption(optionIndex) {
    const triples = state.triples;
    if (!triples || triples.stage !== "playing" || triples.checked) return;
    const question = currentTripleQuestion();
    if (!question || optionIndex < 0 || optionIndex >= question.options.length) return;

    if (triples.selected.includes(optionIndex)) {
      triples.selected = triples.selected.filter((index) => index !== optionIndex);
    } else {
      if (triples.selected.length >= 3) return;
      triples.selected = [...triples.selected, optionIndex];
    }

    renderTriples({ focusOptionIndex: optionIndex });
  }

  function checkTriples() {
    const triples = state.triples;
    if (!triples || triples.stage !== "playing" || triples.checked) return;
    if (triples.selected.length !== 3) return;

    const question = currentTripleQuestion();
    if (!question) return;

    const correctIndices = question.options
      .map((option, index) => (option.isCorrect ? index : -1))
      .filter((index) => index !== -1)
      .sort((a, b) => a - b);
    const selectedIndices = [...triples.selected].sort((a, b) => a - b);
    const isCorrect =
      correctIndices.length === selectedIndices.length &&
      correctIndices.every((index, position) => index === selectedIndices[position]);

    triples.checked = true;
    triples.currentCorrect = isCorrect;
    triples.total += 1;

    if (isCorrect) {
      triples.correct += 1;
      if (triples.endless) {
        triples.streak += 1;
        triples.bestStreak = Math.max(triples.bestStreak, triples.streak);
        const previousBest = state.tripleStreakBest[state.range];
        if (typeof previousBest !== "number" || triples.streak > previousBest) {
          state.tripleStreakBest[state.range] = triples.streak;
          persistState();
        }
      }
    } else {
      triples.wrong.push(question.verbNumber);
      if (triples.endless) triples.streak = 0;
    }

    const verb = getVerb(question.verbNumber);
    renderTriples({ focusNext: true });
    announce(
      isCorrect
        ? `Верно. ${verb.inf} — ${verb.past} — ${verb.pp}.`
        : `Неверно. Правильные формы: ${verb.past}, ${verb.pp}.`
    );
  }

  function nextTriple() {
    const triples = state.triples;
    if (!triples || triples.stage !== "playing" || !triples.checked) return;

    if (triples.endless) {
      const previousQuestion = currentTripleQuestion();
      if (triples.index + 1 >= triples.questions.length) {
        const nextDeck = buildTripleDeck(getRangeVerbs(state.range));
        if (
          nextDeck.length > 1 &&
          previousQuestion &&
          nextDeck[0].verbNumber === previousQuestion.verbNumber
        ) {
          nextDeck.push(nextDeck.shift());
        }
        triples.questions = nextDeck;
        triples.index = 0;
      } else {
        triples.index += 1;
      }

      triples.checked = false;
      triples.currentCorrect = false;
      triples.selected = [];
      renderTriples({ focusOption: true });
      return;
    }

    if (triples.index + 1 < triples.questions.length) {
      triples.index += 1;
      triples.checked = false;
      triples.currentCorrect = false;
      triples.selected = [];
      renderTriples({ focusOption: true });
      return;
    }

    triples.stage = "result";
    const previousBest = state.tripleBest[state.range];
    if (typeof previousBest !== "number" || triples.correct > previousBest) {
      state.tripleBest[state.range] = triples.correct;
    }
    persistState();
    renderTriples({ focusHeading: true });
  }

  function stopEndlessTriples() {
    const triples = state.triples;
    if (!triples || triples.stage !== "playing" || !triples.endless) return;
    triples.stage = "result";
    renderTriples({ focusResult: true });
    announce(
      `Бесконечная сессия завершена. Верно ${triples.correct} из ${triples.total}.`
    );
  }

  function renderTriples(options = {}) {
    const panel = $("#panel-triples");
    if (!panel) return;

    if (state.triples.stage === "start") {
      panel.innerHTML = triplesStartHTML();
      if (options.focusStart) {
        focusAfterRender('[data-action="triple-start-endless"]');
      }
      return;
    }

    if (state.triples.stage === "playing") {
      panel.innerHTML = triplesPlayingHTML();
      if (options.focusOptionIndex !== undefined) {
        focusAfterRender(`#panel-triples [data-option="${options.focusOptionIndex}"]`);
      } else if (options.focusOption) {
        focusAfterRender("#panel-triples .triple-option");
      }
      if (options.focusNext) {
        focusAfterRender('#panel-triples [data-action="triple-next"]');
      }
      return;
    }

    if (state.triples.endless) {
      panel.innerHTML = triplesEndlessResultHTML();
      if (options.focusHeading || options.focusResult) {
        focusAfterRender("#triple-endless-result-title");
      }
      return;
    }

    panel.innerHTML = triplesResultHTML();
    if (options.focusHeading) focusAfterRender("#triple-result-title");
  }

  function triplesStartHTML() {
    const meta = RANGE_META[state.range];
    const best = state.tripleBest[state.range];
    const hasBest = typeof best === "number";
    const streakBest = state.tripleStreakBest[state.range];
    const hasStreakBest = typeof streakBest === "number" && streakBest > 0;

    return `
      <div class="practice-start">
        <div class="practice-copy">
          <p class="eyebrow">3 формы · тренировка</p>
          <h3>Соберите три формы по русскому слову.</h3>
          <p class="practice-lead">В каждом вопросе — русское слово и шесть карточек. Выберите Infinitive, Past Simple и Participle II: ровно три правильные формы. Можно тренироваться бесконечно или пройти тест из 10 вопросов. Диапазон: ${escapeHtml(
            meta.label
          )}.</p>
          <div class="practice-chips">
            <span class="practice-chip">${icon("spark")} Русское слово</span>
            <span class="practice-chip">${icon("spark")} 3 из 6</span>
            <span class="practice-chip">${icon("spark")} ∞ без конца</span>
          </div>
          <div class="triple-bests">
            <div class="practice-best ${hasBest ? "" : "is-empty"}">
              ${icon(hasBest ? "check-circle" : "spark")}
              <span>${
                hasBest
                  ? `Лучший результат: <strong>${best} / ${TRIPLE_LENGTH}</strong>`
                  : "Первый заход — пока без рекорда"
              }</span>
            </div>
            <div class="endless-best ${hasStreakBest ? "" : "is-empty"}">
              ${icon("repeat")}
              <span>${
                hasStreakBest
                  ? `Лучшая серия: <strong>${streakBest}</strong>`
                  : "Лучшая серия: пока без рекорда"
              }</span>
            </div>
          </div>
          <div class="practice-actions">
            <button type="button" class="btn btn-primary btn-large" data-action="triple-start-endless">
              <span class="btn-infinity" aria-hidden="true">∞</span>
              Бесконечно
              ${icon("arrow-right")}
            </button>
            <button type="button" class="btn btn-secondary btn-large" data-action="triple-start">
              10 вопросов
            </button>
          </div>
          <p class="practice-note triple-mode-note">Бесконечно — без лимита; тест — 10 вопросов.</p>
        </div>
        <div class="practice-visual" data-kind="quiz" aria-hidden="true">
          <div>
            <span class="visual-kicker">Тренировка</span>
            <strong class="visual-number">3</strong>
            <span class="visual-caption">формы<br>из шести вариантов</span>
          </div>
          <div class="visual-stack">
            <span class="visual-option"><i>1</i> Infinitive</span>
            <span class="visual-option"><i>2</i> Past Simple</span>
            <span class="visual-option"><i>3</i> Participle II</span>
          </div>
        </div>
      </div>
    `;
  }

  function triplesPlayingHTML() {
    const triples = state.triples;
    const question = currentTripleQuestion();
    const verb = getVerb(question.verbNumber);
    const isEndless = triples.endless;
    const total = triples.questions.length;
    const number = isEndless ? triples.total + 1 : triples.index + 1;
    const checked = triples.checked;
    const selected = triples.selected;
    const nextLabel = isEndless
      ? "Следующий вопрос"
      : number >= total
        ? "Показать результат"
        : "Следующий вопрос";
    const progress = isEndless
      ? 0
      : Math.round(((triples.index + (checked ? 1 : 0)) / total) * 100);

    const optionsHTML = question.options
      .map((option, index) => {
        const isSelected = selected.includes(index);
        const isCorrectOption = checked && option.isCorrect;
        const isWrongSelected = checked && isSelected && !option.isCorrect;
        const isMuted = checked && !option.isCorrect && !isSelected;
        const locked = checked || (!isSelected && selected.length >= 3);
        const classes = ["triple-option"];

        if (isSelected) classes.push("is-selected");
        if (isCorrectOption) classes.push("is-correct");
        if (isWrongSelected) classes.push("is-wrong");
        if (isMuted) classes.push("is-muted");

        let marker = "";
        if (checked) {
          if (isCorrectOption) marker = `<span class="triple-mark">${icon("check")}</span>`;
          else if (isWrongSelected) marker = `<span class="triple-mark">${icon("close")}</span>`;
        } else if (isSelected) {
          marker = `<span class="triple-mark">${icon("check")}</span>`;
        }

        return `
          <button type="button" class="${classes.join(" ")}" data-action="triple-toggle" data-option="${index}" data-role-key="${option.roleKey}" aria-pressed="${isSelected}" ${
          locked ? "disabled" : ""
        }>
            <span class="triple-role">${escapeHtml(option.roleLabel)}</span>
            <span class="triple-form">${escapeHtml(option.text)}</span>
            ${marker}
          </button>
        `;
      })
      .join("");

    const feedback = checked
      ? `
        <div class="feedback ${triples.currentCorrect ? "is-correct" : "is-wrong"}" role="status">
          <span class="feedback-icon">${icon(triples.currentCorrect ? "check" : "close")}</span>
          <div>
            <p class="feedback-title">${
              triples.currentCorrect
                ? "Верно! Все три формы выбраны правильно."
                : "Не совсем."
            }</p>
            <p class="feedback-detail">${escapeHtml(
              triples.currentCorrect
                ? `${verb.inf} — ${verb.past} — ${verb.pp} · ${verb.translation}`
                : `Правильные формы: ${verb.inf} — ${verb.past} — ${verb.pp}. ${verb.translation}`
            )}</p>
          </div>
        </div>
      `
      : "";

    const actions = checked
      ? isEndless
        ? `
          <div class="quiz-actions">
            <p class="quiz-shortcut-note"><kbd>Enter</kbd> — дальше</p>
            <div class="quiz-action-group">
              <button type="button" class="btn btn-secondary" data-action="triple-stop">
                Завершить
              </button>
              <button type="button" class="btn btn-primary" data-action="triple-next">
                ${nextLabel}
                ${icon("arrow-right")}
              </button>
            </div>
          </div>
        `
        : `
          <div class="quiz-actions">
            <p class="quiz-shortcut-note"><kbd>Enter</kbd> — дальше</p>
            <button type="button" class="btn btn-primary" data-action="triple-next">
              ${nextLabel}
              ${icon("arrow-right")}
            </button>
          </div>
        `
      : `
        <div class="quiz-actions">
          <p class="quiz-shortcut-note">${
            isEndless
              ? "Бесконечный режим: выберите ровно три варианта"
              : "Выберите ровно три варианта"
          }</p>
          <button type="button" class="btn btn-primary" data-action="triple-check" ${
            selected.length === 3 ? "" : "disabled"
          }>
            Проверить
            ${icon("check")}
          </button>
        </div>
      `;

    return `
      <div class="quiz-shell">
        <div class="quiz-top">
          <div>
            <span class="quiz-kicker">${
              isEndless ? "Бесконечный режим" : "3 формы"
            } · № ${verb.number}</span>
            <h3>Выберите три правильные формы</h3>
          </div>
          ${
            isEndless
              ? `<div class="endless-stats" aria-label="Статистика бесконечной тренировки" aria-live="polite">
                  <span class="quiz-counter">Серия: ${triples.streak}</span>
                  <span class="quiz-counter">Верно: ${triples.correct} / ${triples.total}</span>
                </div>`
              : `<span class="quiz-counter">Вопрос ${number} из ${total}</span>`
          }
        </div>
        ${
          isEndless
            ? '<div class="endless-divider" aria-hidden="true"></div>'
            : `<div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>`
        }
        <div class="quiz-prompt triple-prompt">
          <p class="triple-prompt-label">Русское слово</p>
          <div class="triple-prompt-word">${escapeHtml(verb.translation)}</div>
          <p class="triple-prompt-hint">Infinitive · Past Simple · Participle II</p>
        </div>
        <div class="triple-meta">
          <p>${checked ? (triples.currentCorrect ? "Комплект собран верно." : "Посмотрите на правильные варианты.") : "Отметьте три карточки и проверьте себя."}</p>
          <p class="triple-counter" aria-live="polite">Выбрано ${selected.length} из 3</p>
        </div>
        <div class="triple-options" role="group" aria-label="Варианты форм">${optionsHTML}</div>
        ${feedback}
        ${actions}
      </div>
    `;
  }

  function tripleResultCopy(score, total) {
    const ratio = total ? score / total : 0;
    if (score === total) {
      return {
        title: "Идеально. Три формы на месте.",
        text: `Все ${total} вопросов собраны верно. Теперь попробуйте письмо: там формы нужно вписать самостоятельно.`,
      };
    }
    if (ratio >= 0.8) {
      return {
        title: "Почти идеально.",
        text: `Верно ${score} из ${total}. Осталось подтянуть пару форм — посмотрите разбор ниже.`,
      };
    }
    if (ratio >= 0.6) {
      return {
        title: "Хорошая база.",
        text: `Верно ${score} из ${total}. Загляните в разбор ошибок и повторите карточки.`,
      };
    }
    return {
      title: "Есть куда расти.",
      text: `Верно ${score} из ${total}. Начните с разбора ошибок, затем вернитесь к карточкам.`,
    };
  }

  function triplesResultHTML() {
    const triples = state.triples;
    const total = triples.questions.length;
    const score = triples.correct;
    const copy = tripleResultCopy(score, total);
    const ratio = total ? score / total : 0;
    const best = state.tripleBest[state.range];

    return `
      <section class="result-shell" aria-labelledby="triple-result-title">
        ${ratio >= 0.8 ? confettiMarkup(24) : ""}
        <div class="result-head">
          <div class="result-score" aria-hidden="true">
            <strong>${score}</strong>
            <span>из ${total}</span>
          </div>
          <div class="result-copy">
            <p class="eyebrow">Результат · 3 формы</p>
            <h3 id="triple-result-title" tabindex="-1">${escapeHtml(copy.title)}</h3>
            <p>${escapeHtml(copy.text)}</p>
            <div class="result-best">
              ${icon("check-circle")}
              <span>Лучший результат: ${best} / ${total}</span>
            </div>
          </div>
        </div>
        <div class="result-wrong">
          <h4>Разобрать ошибки</h4>
          <p class="result-wrong-note">Эти глаголы стоит повторить в карточках.</p>
          ${wrongListHTML(triples.wrong)}
        </div>
        <div class="result-actions">
          <button type="button" class="btn btn-primary btn-large" data-action="triple-start">
            Пройти ещё раз
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-action="triple-start-endless">
            <span class="btn-infinity" aria-hidden="true">∞</span>
            Бесконечно
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-mode="cards" data-scroll="true">
            К карточкам
          </button>
        </div>
      </section>
    `;
  }

  function triplesEndlessResultHTML() {
    const triples = state.triples;
    const total = triples.total;
    const score = triples.correct;
    const accuracy = total ? Math.round((score / total) * 100) : 0;
    const bestStreak = triples.bestStreak;
    const rangeBest = state.tripleStreakBest[state.range] || 0;
    const wrongNumbers = [...new Set(triples.wrong)];
    const title =
      accuracy >= 80
        ? "Сильная сессия."
        : accuracy >= 60
          ? "Сессия завершена."
          : "Есть над чем поработать.";

    return `
      <section class="result-shell" aria-labelledby="triple-endless-result-title">
        <div class="result-head">
          <div class="result-score" aria-hidden="true">
            <strong>${bestStreak}</strong>
            <span>серия</span>
          </div>
          <div class="result-copy">
            <p class="eyebrow">Бесконечный режим · итог</p>
            <h3 id="triple-endless-result-title" tabindex="-1">${escapeHtml(title)}</h3>
            <p>${escapeHtml(
              `Верно ${score} из ${total} (${accuracy}%). Лучшая серия в этой сессии — ${bestStreak}.`
            )}</p>
            <div class="result-best">
              ${icon("check-circle")}
              <span>Рекорд диапазона: ${rangeBest}</span>
            </div>
          </div>
        </div>
        <div class="result-wrong">
          <h4>Разобрать ошибки</h4>
          <p class="result-wrong-note">Эти глаголы стоит повторить в карточках.</p>
          ${wrongListHTML(wrongNumbers)}
        </div>
        <div class="result-actions">
          <button type="button" class="btn btn-primary btn-large" data-action="triple-start-endless">
            Ещё бесконечно
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-action="triple-start">
            10 вопросов
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-mode="cards" data-scroll="true">
            К карточкам
          </button>
        </div>
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------
  function blankWritingDraft() {
    return { inf: "", past: "", pp: "" };
  }

  function resetWriting() {
    state.writing = {
      stage: "start",
      endless: false,
      queue: [],
      index: 0,
      correct: 0,
      total: 0,
      wrong: [],
      checked: false,
      infOk: false,
      pastOk: false,
      ppOk: false,
      streak: 0,
      bestStreak: 0,
      draft: blankWritingDraft(),
    };
  }

  function startWritingRound(endless = false) {
    const pool = getRangeVerbs(state.range);
    const queue = endless
      ? shuffle(pool).map((verb) => verb.number)
      : sample(pool, WRITE_LENGTH).map((verb) => verb.number);

    state.writing = {
      stage: "playing",
      endless: Boolean(endless),
      queue,
      index: 0,
      correct: 0,
      total: 0,
      wrong: [],
      checked: false,
      infOk: false,
      pastOk: false,
      ppOk: false,
      streak: 0,
      bestStreak: 0,
      draft: blankWritingDraft(),
    };

    renderWriting({ focusInput: true });
    announce(
      endless
        ? "Бесконечный режим письма начат."
        : `Письменная практика начата. ${queue.length} глаголов.`
    );
  }

  function currentWritingVerb() {
    if (!state.writing || !state.writing.queue.length) return null;
    return getVerb(state.writing.queue[state.writing.index]);
  }

  function writingStartHTML() {
    const range = RANGE_META[state.range];
    const best = state.writeBest[state.range];
    const hasBest = typeof best === "number";
    const bestText = hasBest
      ? `Лучший результат в разделе: <strong>${best} / ${WRITE_LENGTH}</strong>`
      : "Первый заход — пока без рекорда";
    const streakBest = state.writeStreakBest[state.range];
    const hasStreakBest = typeof streakBest === "number" && streakBest > 0;

    return `
      <div class="practice-start">
        <div class="practice-copy">
          <p class="eyebrow">Письмо · тренировка</p>
          <h3>Напишите три формы по русскому слову.</h3>
          <p class="practice-lead">Вы увидите только русское слово. Впишите Infinitive, Past Simple и Participle II — регистр и лишние пробелы не важны. Пройдите тест из 10 глаголов или бесконечную цепочку: ошибка возвращает к первому слову.</p>
          <div class="practice-chips">
            <span class="practice-chip">${icon("spark")} ${escapeHtml(range.label)}</span>
            <span class="practice-chip">${icon("spark")} 3 формы</span>
            <span class="practice-chip">${icon("spark")} ошибка → с начала</span>
          </div>
          <div class="writing-bests">
            <div class="practice-best ${hasBest ? "" : "is-empty"}">
              ${icon(hasBest ? "check-circle" : "spark")}
              <span>${bestText}</span>
            </div>
            <div class="endless-best ${hasStreakBest ? "" : "is-empty"}">
              ${icon("repeat")}
              <span>${
                hasStreakBest
                  ? `Рекорд цепочки: <strong>${streakBest}</strong>`
                  : "Рекорд цепочки: пока без рекорда"
              }</span>
            </div>
          </div>
          <div class="practice-actions">
            <button type="button" class="btn btn-primary btn-large" data-action="write-start-endless">
              <span class="btn-infinity" aria-hidden="true">∞</span>
              Бесконечно
              ${icon("arrow-right")}
            </button>
            <button type="button" class="btn btn-secondary btn-large" data-action="write-start">
              10 глаголов
            </button>
          </div>
          <p class="practice-note">Бесконечно — без лимита; ошибка возвращает к первому слову.</p>
        </div>
        <div class="practice-visual" data-kind="write" aria-hidden="true">
          <div>
            <span class="visual-kicker">Письмо</span>
            <strong class="visual-number">3</strong>
            <span class="visual-caption">формы<br>на каждый глагол</span>
          </div>
          <div class="visual-stack">
            <span class="visual-field"><span>Infinitive</span><i></i></span>
            <span class="visual-field"><span>Past Simple</span><i></i></span>
            <span class="visual-field"><span>Participle II</span><i></i></span>
          </div>
        </div>
      </div>
    `;
  }

  function writingPlayingHTML() {
    const writing = state.writing;
    const verb = currentWritingVerb();
    const isEndless = writing.endless;
    const total = writing.queue.length;
    const number = isEndless ? writing.total + 1 : writing.index + 1;
    const checked = writing.checked;
    const record = Math.max(
      writing.bestStreak,
      state.writeStreakBest[state.range] || 0
    );
    const allCorrect = writing.infOk && writing.pastOk && writing.ppOk;
    const chainBroken = isEndless && checked && !allCorrect;
    const progress = isEndless
      ? 0
      : Math.round(((writing.index + (checked ? 1 : 0)) / total) * 100);
    const nextLabel = isEndless
      ? chainBroken
        ? "С первого слова"
        : "Следующее слово"
      : number >= total
        ? "Показать результат"
        : "Следующее слово";

    const infValue = escapeHtml(writing.draft.inf);
    const pastValue = escapeHtml(writing.draft.past);
    const ppValue = escapeHtml(writing.draft.pp);

    const infMark = checked
      ? `<span class="field-mark is-visible ${writing.infOk ? "is-correct" : "is-wrong"}">${icon(
          writing.infOk ? "check" : "close"
        )}</span>`
      : `<span class="field-mark"></span>`;
    const pastMark = checked
      ? `<span class="field-mark is-visible ${writing.pastOk ? "is-correct" : "is-wrong"}">${icon(
          writing.pastOk ? "check" : "close"
        )}</span>`
      : `<span class="field-mark"></span>`;
    const ppMark = checked
      ? `<span class="field-mark is-visible ${writing.ppOk ? "is-correct" : "is-wrong"}">${icon(
          writing.ppOk ? "check" : "close"
        )}</span>`
      : `<span class="field-mark"></span>`;

    const feedback = checked
      ? `
        <div class="feedback writing-feedback ${allCorrect ? "is-correct" : "is-wrong"}" role="status">
          <span class="feedback-icon">${icon(allCorrect ? "check" : "close")}</span>
          <div>
            <p class="feedback-title">${
              allCorrect
                ? "Все три формы верны."
                : `Правильный ответ: ${escapeHtml(verb.inf)} / ${escapeHtml(verb.past)} / ${escapeHtml(
                    verb.pp
                  )}`
            }</p>
            <p class="feedback-detail">${escapeHtml(verbLine(verb))}</p>
            ${
              chainBroken
                ? '<p class="writing-chain-note">Цепочка прервана — следующее слово будет первым.</p>'
                : ""
            }
          </div>
        </div>
      `
      : "";

    const actions = checked
      ? isEndless
        ? `
          <div class="writing-form-actions">
            <span class="writing-hint"><kbd>Enter</kbd> — дальше</span>
            <div class="quiz-action-group">
              <button type="button" class="btn btn-secondary" data-action="write-stop">
                Завершить
              </button>
              <button type="button" class="btn btn-primary" data-action="write-next">
                ${nextLabel}
                ${icon("arrow-right")}
              </button>
            </div>
          </div>
        `
        : `
          <div class="writing-form-actions">
            <span class="writing-hint"><kbd>Enter</kbd> — дальше</span>
            <button type="button" class="btn btn-primary" data-action="write-next">
              ${nextLabel}
              ${icon("arrow-right")}
            </button>
          </div>
        `
      : `
        <div class="writing-form-actions">
          <button type="submit" class="btn btn-primary" id="write-check">
            Проверить
            ${icon("check")}
          </button>
          <button type="button" class="btn btn-quiet" data-action="write-reveal">Не помню</button>
          <span class="writing-hint"><kbd>Enter</kbd> — проверить</span>
        </div>
      `;

    const errorNumbers = [...new Set(writing.wrong)];
    const errors = errorNumbers.length
      ? `
        <details class="writing-errors" ${checked ? "open" : ""}>
          <summary>Список ошибок <span>${errorNumbers.length}</span></summary>
          ${wrongListHTML(errorNumbers)}
        </details>
      `
      : "";

    return `
      <div class="writing-shell">
        <div class="quiz-top">
          <div>
            <span class="quiz-kicker">${
              isEndless ? "Бесконечная цепочка" : "Письменная практика"
            }</span>
            <h3>Напишите три формы</h3>
          </div>
          ${
            isEndless
              ? `<div class="endless-stats" aria-label="Статистика бесконечной цепочки" aria-live="polite">
                  <span class="quiz-counter">Цепочка: ${writing.streak}</span>
                  <span class="quiz-counter">Рекорд: ${record}</span>
                </div>`
              : `<span class="quiz-counter">Слово ${number} из ${total}</span>`
          }
        </div>
        ${
          isEndless
            ? '<div class="endless-divider" aria-hidden="true"></div>'
            : `<div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>`
        }

        <div class="writing-prompt is-word-only">
          <div>
            <span class="card-label">Русское слово</span>
            <h3 class="writing-prompt-word" lang="ru">${escapeHtml(verb.translation)}</h3>
          </div>
        </div>

        <form class="writing-form" id="writing-form" novalidate autocomplete="off">
          <div class="writing-fields">
            <div class="field">
              <label for="write-inf">Infinitive</label>
              <div class="field-input-wrap">
                <input
                  id="write-inf"
                  name="inf"
                  type="text"
                  value="${infValue}"
                  placeholder="Впишите форму"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-write-input
                  ${checked ? "disabled" : ""}
                  class="${checked ? (writing.infOk ? "is-correct" : "is-wrong") : ""}"
                >
                ${infMark}
              </div>
              ${
                checked && !writing.infOk
                  ? `<p class="field-note">Верно: ${escapeHtml(verb.inf)} ${escapeHtml(verb.infTr)}</p>`
                  : ""
              }
            </div>
            <div class="field">
              <label for="write-past">Past Simple</label>
              <div class="field-input-wrap">
                <input
                  id="write-past"
                  name="past"
                  type="text"
                  value="${pastValue}"
                  placeholder="Впишите форму"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-write-input
                  ${checked ? "disabled" : ""}
                  class="${checked ? (writing.pastOk ? "is-correct" : "is-wrong") : ""}"
                >
                ${pastMark}
              </div>
              ${
                checked && !writing.pastOk
                  ? `<p class="field-note">Верно: ${escapeHtml(verb.past)} ${escapeHtml(verb.pastTr)}</p>`
                  : ""
              }
            </div>
            <div class="field">
              <label for="write-pp">Participle II</label>
              <div class="field-input-wrap">
                <input
                  id="write-pp"
                  name="pp"
                  type="text"
                  value="${ppValue}"
                  placeholder="Впишите форму"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-write-input
                  ${checked ? "disabled" : ""}
                  class="${checked ? (writing.ppOk ? "is-correct" : "is-wrong") : ""}"
                >
                ${ppMark}
              </div>
              ${
                checked && !writing.ppOk
                  ? `<p class="field-note">Верно: ${escapeHtml(verb.pp)} ${escapeHtml(verb.ppTr)}</p>`
                  : ""
              }
            </div>
          </div>
          ${feedback}
          ${actions}
        </form>
        ${errors}
      </div>
    `;
  }

  function writingResultCopy(score, total) {
    const ratio = total ? score / total : 0;
    if (score === total) {
      return {
        title: "Идеально. Формы на месте.",
        text: `Все ${total} глаголов написаны без ошибок. Отличный повод вернуться к карточкам и отметить уверенно знакомые глаголы.`,
      };
    }
    if (ratio >= 0.8) {
      return {
        title: "Почти идеально.",
        text: `Верно ${score} из ${total}. Пара форм ещё просит внимания — посмотрите разбор ниже.`,
      };
    }
    if (ratio >= 0.6) {
      return {
        title: "Хорошая работа.",
        text: `Верно ${score} из ${total}. Ошибки — не повод расстраиваться, а готовый список для следующего круга.`,
      };
    }
    return {
      title: "Всё впереди.",
      text: `Верно ${score} из ${total}. Начните с разбора ошибок, затем повторите карточки — и возвращайтесь к письму.`,
    };
  }

  function writingResultHTML() {
    const writing = state.writing;
    const total = writing.queue.length;
    const score = writing.correct;
    const copy = writingResultCopy(score, total);
    const ratio = total ? score / total : 0;
    const best = state.writeBest[state.range];

    return `
      <section class="result-shell" aria-labelledby="writing-result-title">
        ${ratio >= 0.8 ? confettiMarkup(24) : ""}
        <div class="result-head">
          <div class="result-score" aria-hidden="true">
            <strong>${score}</strong>
            <span>из ${total}</span>
          </div>
          <div class="result-copy">
            <p class="eyebrow">Результат письма</p>
            <h3 id="writing-result-title" tabindex="-1">${escapeHtml(copy.title)}</h3>
            <p>${escapeHtml(copy.text)}</p>
            <div class="result-best">
              ${icon("check-circle")}
              <span>Лучший результат: ${best} / ${total}</span>
            </div>
          </div>
        </div>
        <div class="result-wrong">
          <h4>Список ошибок</h4>
          <p class="result-wrong-note">Эти глаголы стоит повторить в карточках.</p>
          ${wrongListHTML(writing.wrong)}
        </div>
        <div class="result-actions">
          <button type="button" class="btn btn-primary btn-large" data-action="write-start">
            Написать ещё раз
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-action="write-start-endless">
            <span class="btn-infinity" aria-hidden="true">∞</span>
            Бесконечно
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-mode="cards" data-scroll="true">
            К карточкам
          </button>
        </div>
      </section>
    `;
  }

  function writingEndlessResultHTML() {
    const writing = state.writing;
    const total = writing.total;
    const score = writing.correct;
    const accuracy = total ? Math.round((score / total) * 100) : 0;
    const bestStreak = writing.bestStreak;
    const rangeBest = state.writeStreakBest[state.range] || 0;
    const wrongNumbers = [...new Set(writing.wrong)];
    const title =
      accuracy >= 80
        ? "Сильная сессия."
        : accuracy >= 60
          ? "Сессия завершена."
          : "Есть над чем поработать.";

    return `
      <section class="result-shell" aria-labelledby="writing-endless-result-title">
        <div class="result-head">
          <div class="result-score" aria-hidden="true">
            <strong>${bestStreak}</strong>
            <span>цепочка</span>
          </div>
          <div class="result-copy">
            <p class="eyebrow">Бесконечный режим письма · итог</p>
            <h3 id="writing-endless-result-title" tabindex="-1">${escapeHtml(title)}</h3>
            <p>${escapeHtml(
              `Верно ${score} из ${total} (${accuracy}%). Лучшая цепочка в этой сессии — ${bestStreak}.`
            )}</p>
            <div class="result-best">
              ${icon("check-circle")}
              <span>Рекорд диапазона: ${rangeBest}</span>
            </div>
          </div>
        </div>
        <div class="result-wrong">
          <h4>Список ошибок</h4>
          <p class="result-wrong-note">Эти глаголы стоит повторить в карточках.</p>
          ${wrongListHTML(wrongNumbers)}
        </div>
        <div class="result-actions">
          <button type="button" class="btn btn-primary btn-large" data-action="write-start-endless">
            Ещё бесконечно
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-action="write-start">
            10 глаголов
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-mode="cards" data-scroll="true">
            К карточкам
          </button>
        </div>
      </section>
    `;
  }

  function renderWriting(options = {}) {
    const panel = $("#panel-write");

    if (state.writing.stage === "start") {
      panel.innerHTML = writingStartHTML();
      if (options.focusStart) {
        focusAfterRender('[data-action="write-start-endless"]');
      }
      return;
    }

    if (state.writing.stage === "playing") {
      panel.innerHTML = writingPlayingHTML();
      if (options.focusInput) focusAfterRender("#write-inf");
      if (options.focusNext) focusAfterRender('#panel-write [data-action="write-next"]');
      return;
    }

    if (state.writing.endless) {
      panel.innerHTML = writingEndlessResultHTML();
      if (options.focusHeading) focusAfterRender("#writing-endless-result-title");
      return;
    }

    panel.innerHTML = writingResultHTML();
    if (options.focusHeading) focusAfterRender("#writing-result-title");
  }

  function finishWritingCheck(revealed = false) {
    const writing = state.writing;
    if (writing.stage !== "playing" || writing.checked) return;

    const verb = currentWritingVerb();
    if (!verb) return;

    if (!revealed) {
      const infValue = writing.draft.inf;
      const pastValue = writing.draft.past;
      const ppValue = writing.draft.pp;
      if (!infValue.trim() || !pastValue.trim() || !ppValue.trim()) {
        showToast("Впишите все три формы");
        const emptyInput = !infValue.trim()
          ? $("#write-inf")
          : !pastValue.trim()
            ? $("#write-past")
            : $("#write-pp");
        if (emptyInput) emptyInput.focus();
        return;
      }

      writing.infOk = isFormCorrect(infValue, verb.inf);
      writing.pastOk = isFormCorrect(pastValue, verb.past);
      writing.ppOk = isFormCorrect(ppValue, verb.pp);
    } else {
      writing.infOk = false;
      writing.pastOk = false;
      writing.ppOk = false;
    }

    writing.checked = true;
    writing.total += 1;
    const allCorrect = writing.infOk && writing.pastOk && writing.ppOk;

    if (allCorrect) {
      writing.correct += 1;
      if (writing.endless) {
        writing.streak += 1;
        writing.bestStreak = Math.max(writing.bestStreak, writing.streak);
        const previousBest = state.writeStreakBest[state.range];
        if (typeof previousBest !== "number" || writing.streak > previousBest) {
          state.writeStreakBest[state.range] = writing.streak;
          persistState();
        }
      }
    } else {
      writing.wrong.push(verb.number);
      if (writing.endless) writing.streak = 0;
    }

    renderWriting({ focusNext: true });
    announce(
      revealed
        ? `Правильный ответ: ${verb.inf}, ${verb.past}, ${verb.pp}.`
        : allCorrect
        ? "Все три формы верны."
        : `Правильный ответ: ${verb.inf}, ${verb.past}, ${verb.pp}.`
    );
  }

  function nextWriting() {
    const writing = state.writing;
    if (writing.stage !== "playing" || !writing.checked) return;

    if (writing.endless) {
      const allCorrect = writing.infOk && writing.pastOk && writing.ppOk;
      if (!allCorrect || writing.index + 1 >= writing.queue.length) {
        writing.index = 0;
      } else {
        writing.index += 1;
      }

      writing.checked = false;
      writing.infOk = false;
      writing.pastOk = false;
      writing.ppOk = false;
      writing.draft = blankWritingDraft();
      renderWriting({ focusInput: true });
      return;
    }

    if (writing.index + 1 < writing.queue.length) {
      writing.index += 1;
      writing.checked = false;
      writing.infOk = false;
      writing.pastOk = false;
      writing.ppOk = false;
      writing.draft = blankWritingDraft();
      renderWriting({ focusInput: true });
      return;
    }

    writing.stage = "result";
    const previousBest = state.writeBest[state.range];
    if (typeof previousBest !== "number" || writing.correct > previousBest) {
      state.writeBest[state.range] = writing.correct;
    }
    persistState();
    renderWriting({ focusHeading: true });
  }

  function stopEndlessWriting() {
    const writing = state.writing;
    if (!writing || writing.stage !== "playing" || !writing.endless) return;
    writing.stage = "result";
    renderWriting({ focusHeading: true });
    announce(
      `Бесконечная сессия письма завершена. Верно ${writing.correct} из ${writing.total}.`
    );
  }

  // ---------------------------------------------------------------------------
  // Error diagnostic and error chain
  // ---------------------------------------------------------------------------
  function blankErrorDraft() {
    return { inf: "", past: "", pp: "" };
  }

  function resetErrors() {
    state.errors = {
      stage: "start",
      queue: [],
      index: 0,
      correct: 0,
      wrong: [],
      checked: false,
      infOk: false,
      pastOk: false,
      ppOk: false,
      draft: blankErrorDraft(),
      streak: 0,
      bestStreak: 0,
      mastered: false,
      selected: [],
      question: null,
    };
  }

  function errorRangeData() {
    return state.errorData[state.range] || null;
  }

  function currentErrorTarget() {
    return sanitizeErrorTarget(state.errorTargets && state.errorTargets[state.range]);
  }

  function setErrorTarget(value, input) {
    const raw = typeof value === "string" ? value.trim() : value;
    const target = Number(raw);
    if (
      raw === "" ||
      !Number.isInteger(target) ||
      target < ERROR_TARGET_MIN ||
      target > ERROR_TARGET_MAX
    ) {
      showToast(`Введите число от ${ERROR_TARGET_MIN} до ${ERROR_TARGET_MAX}`);
      if (input) {
        input.focus();
        input.select();
      }
      return false;
    }

    state.errorTargets[state.range] = target;
    const data = errorRangeData();
    if (data) {
      const removed = data.numbers.filter(
        (number) => (data.streaks?.[number] || 0) >= target
      );
      if (removed.length) {
        data.numbers = data.numbers.filter(
          (number) => (data.streaks?.[number] || 0) < target
        );
        for (const number of removed) delete data.streaks?.[number];
      }
    }
    persistState();
    renderErrors({ focusTarget: true });
    announce(`Порог снятия: ${target} правильных ответов подряд.`);
    return true;
  }

  function startErrorDiagnostic() {
    const queue = shuffle(getRangeNumbers(state.range));
    state.errors = {
      stage: "diagnostic",
      format: state.errorFormat || "write",
      queue,
      index: 0,
      correct: 0,
      wrong: [],
      checked: false,
      infOk: false,
      pastOk: false,
      ppOk: false,
      draft: blankErrorDraft(),
      streak: 0,
      bestStreak: 0,
      mastered: false,
      selected: [],
      question: null,
    };
    prepareErrorQuestion();
    renderErrors({
      focusInput: state.errors.format !== "triples",
      focusOption: state.errors.format === "triples",
    });
    announce(`Полный прогон начат. ${pluralizeVerbs(queue.length)}.`);
  }

  function startErrorChain() {
    const data = errorRangeData();
    if (!data || !data.numbers.length) return;
    state.errors = {
      stage: "chain",
      format: state.errorFormat || "write",
      queue: [...data.numbers],
      index: 0,
      correct: 0,
      wrong: [],
      checked: false,
      infOk: false,
      pastOk: false,
      ppOk: false,
      draft: blankErrorDraft(),
      streak: 0,
      bestStreak: data.best || 0,
      mastered: false,
      selected: [],
      question: null,
    };
    prepareErrorQuestion();
    renderErrors({
      focusInput: state.errors.format !== "triples",
      focusOption: state.errors.format === "triples",
    });
    announce(`Цепочка ошибок начата. ${pluralizeVerbs(data.numbers.length)}.`);
  }

  function currentErrorVerb() {
    if (!state.errors || !state.errors.queue.length) return null;
    return getVerb(state.errors.queue[state.errors.index]);
  }

  function prepareErrorQuestion() {
    const session = state.errors;
    if (!session) return;
    const verb = currentErrorVerb();
    session.question =
      session.format === "triples" && verb ? buildTripleQuestion(verb, VERBS) : null;
    session.selected = [];
    session.currentCorrect = false;
  }

  function errorStartHTML() {
    const data = errorRangeData();
    const hasRun = Boolean(data && data.ran);
    const errorCount = data ? data.numbers.length : 0;
    const best = data ? data.best : 0;
    const hasBest = best > 0;
    const hasErrors = errorCount > 0;
    const range = RANGE_META[state.range];
    const blockLabel =
      state.range === "all" ? "Весь список · 88 глаголов" : `${range.title} · ${range.label}`;
    const rangePhrase =
      state.range === "all" ? "из полного списка" : `из блока «${range.title}»`;
    const format = ERROR_FORMATS.includes(state.errorFormat)
      ? state.errorFormat
      : "write";
    const target = currentErrorTarget();
    const status = hasRun
      ? errorCount > 0
        ? `Ошибок в цепочке: <strong>${errorCount}</strong>`
        : hasBest
          ? "Ошибок нет — цепочка разобрана"
          : "Ошибок нет — отличный прогон"
      : "Полный прогон выбранного блока ещё не запускался";

    const actions = hasErrors
      ? `
        <button type="button" class="btn btn-primary btn-large" data-action="errors-start-chain">
          Цепочка ошибок (${errorCount})
          ${icon("arrow-right")}
        </button>
        <button type="button" class="btn btn-secondary btn-large" data-action="errors-start-diagnostic">
          Прогнать все ${range.count}
        </button>
      `
      : `
        <button type="button" class="btn btn-primary btn-large" data-action="errors-start-diagnostic">
          ${hasRun ? "Прогнать ещё раз" : `Прогнать все ${range.count}`}
          ${icon("arrow-right")}
        </button>
      `;

    return `
      <div class="practice-start">
        <div class="practice-copy">
          <p class="eyebrow">Ошибки · цепочка</p>
          <h3>Сначала прогон, потом цепочка ошибок.</h3>
          <p class="practice-lead">Пройдите все ${pluralizeVerbs(range.count)} ${rangePhrase} один раз: выберите формат — вписать формы или выбрать три из шести. Слова, где ошиблись, попадут в отдельную цепочку. Она идёт по кругу, пока не разберутся ошибки. Слово уходит из цепочки после заданного числа правильных ответов подряд — порог настраивается ниже; первые слова за счёт возвратов к началу могут уйти раньше.</p>
          <div class="practice-chips">
            <span class="practice-chip">${icon("spark")} ${escapeHtml(blockLabel)}</span>
            <span class="practice-chip">${icon("spark")} 1 полный прогон</span>
            <span class="practice-chip">${icon("spark")} ошибки → цепочка</span>
          </div>
          <div class="error-format-row" role="group" aria-label="Формат ответа">
            <span class="error-format-label">Формат</span>
            <button type="button" class="error-format-button ${format === "write" ? "is-active" : ""}" data-action="errors-format" data-format="write" aria-pressed="${format === "write"}">
              Письмо
            </button>
            <button type="button" class="error-format-button ${format === "triples" ? "is-active" : ""}" data-action="errors-format" data-format="triples" aria-pressed="${format === "triples"}">
              3 формы
            </button>
          </div>
          <form class="error-target-form" id="error-target-form">
            <label class="error-target-label" for="error-target">Убирать слово после</label>
            <input
              class="error-target-input"
              id="error-target"
              name="errorTarget"
              type="number"
              inputmode="numeric"
              min="${ERROR_TARGET_MIN}"
              max="${ERROR_TARGET_MAX}"
              step="1"
              value="${target}"
              required
            >
            <span class="error-target-hint">правильных подряд</span>
            <button type="submit" class="error-target-submit">ОК</button>
          </form>
          <div class="writing-bests">
            <div class="practice-best ${hasRun ? "" : "is-empty"}">
              ${icon(hasRun ? "check-circle" : "spark")}
              <span>${status}</span>
            </div>
            <div class="endless-best ${hasBest ? "" : "is-empty"}">
              ${icon("repeat")}
              <span>${
                hasBest
                  ? `Рекорд цепочки: <strong>${best}</strong>`
                  : "Рекорд цепочки: пока без рекорда"
              }</span>
            </div>
          </div>
          <div class="practice-actions">${actions}</div>
          <p class="practice-note">Один прогон — ${pluralizeVerbs(range.count)}. Ошибки попадут в цепочку.</p>
        </div>
        <div class="practice-visual" data-kind="${format === "triples" ? "quiz" : "write"}" aria-hidden="true">
          <div>
            <span class="visual-kicker">Цепочка</span>
            <strong class="visual-number">${errorCount}</strong>
            <span class="visual-caption">ошибок<br>в цепочке</span>
          </div>
          <div class="visual-stack">
            ${
              format === "triples"
                ? '<span class="visual-option"><i>1</i> Infinitive</span><span class="visual-option"><i>2</i> Past Simple</span><span class="visual-option"><i>3</i> Participle II</span>'
                : '<span class="visual-field"><span>Infinitive</span><i></i></span><span class="visual-field"><span>Past Simple</span><i></i></span><span class="visual-field"><span>Participle II</span><i></i></span>'
            }
          </div>
        </div>
      </div>
    `;
  }

  function errorPlayingHTML() {
    const session = state.errors;
    if (session.format === "triples") return errorTriplesPlayingHTML();
    const verb = currentErrorVerb();
    if (!verb) return errorStartHTML();
    const isChain = session.stage === "chain";
    const total = session.queue.length;
    const number = session.index + 1;
    const checked = session.checked;
    const allCorrect = session.infOk && session.pastOk && session.ppOk;
    const chainBroken = isChain && checked && !allCorrect;
    const data = errorRangeData();
    const target = currentErrorTarget();
    const wordStreak = isChain && data ? data.streaks?.[verb.number] || 0 : 0;
    const progress = isChain
      ? 0
      : Math.round(((session.index + (checked ? 1 : 0)) / total) * 100);
    const nextLabel = isChain
      ? chainBroken
        ? "С первого слова"
        : "Следующее слово"
      : number >= total
        ? "Показать результат"
        : "Следующее слово";

    const infValue = escapeHtml(session.draft.inf);
    const pastValue = escapeHtml(session.draft.past);
    const ppValue = escapeHtml(session.draft.pp);

    const infMark = checked
      ? `<span class="field-mark is-visible ${session.infOk ? "is-correct" : "is-wrong"}">${icon(
          session.infOk ? "check" : "close"
        )}</span>`
      : `<span class="field-mark"></span>`;
    const pastMark = checked
      ? `<span class="field-mark is-visible ${session.pastOk ? "is-correct" : "is-wrong"}">${icon(
          session.pastOk ? "check" : "close"
        )}</span>`
      : `<span class="field-mark"></span>`;
    const ppMark = checked
      ? `<span class="field-mark is-visible ${session.ppOk ? "is-correct" : "is-wrong"}">${icon(
          session.ppOk ? "check" : "close"
        )}</span>`
      : `<span class="field-mark"></span>`;

    const feedback = checked
      ? `
        <div class="feedback writing-feedback ${allCorrect ? "is-correct" : "is-wrong"}" role="status">
          <span class="feedback-icon">${icon(allCorrect ? "check" : "close")}</span>
          <div>
            <p class="feedback-title">${
              allCorrect
                ? "Все три формы верны."
                : `Правильный ответ: ${escapeHtml(verb.inf)} / ${escapeHtml(verb.past)} / ${escapeHtml(
                    verb.pp
                  )}`
            }</p>
            <p class="feedback-detail">${escapeHtml(verbLine(verb))}</p>
            ${
              chainBroken
                ? '<p class="writing-chain-note">Цепочка прервана — следующее слово будет первым.</p>'
                : session.mastered
                  ? '<p class="writing-chain-note">Порог снятия достигнут — слово убрано из цепочки.</p>'
                  : ""
            }
          </div>
        </div>
      `
      : "";

    const actions = checked
      ? `
        <div class="writing-form-actions">
          <span class="writing-hint"><kbd>Enter</kbd> — дальше</span>
          <button type="button" class="btn btn-primary" data-action="errors-next">
            ${nextLabel}
            ${icon("arrow-right")}
          </button>
        </div>
      `
      : `
        <div class="writing-form-actions">
          <button type="submit" class="btn btn-primary">
            Проверить
            ${icon("check")}
          </button>
          <button type="button" class="btn btn-quiet" data-action="errors-reveal">Не помню</button>
          <span class="writing-hint"><kbd>Enter</kbd> — проверить</span>
        </div>
      `;

    return `
      <div class="writing-shell">
        <div class="errors-back-row">
          <button type="button" class="text-button" data-action="errors-back">
            ${icon("arrow-left")}
            К ошибкам
          </button>
        </div>
        <div class="quiz-top">
          <div>
            <span class="quiz-kicker">${isChain ? "Цепочка ошибок" : "Полный прогон"}</span>
            <h3>Напишите три формы</h3>
          </div>
          ${
            isChain
              ? `<div class="endless-stats" aria-label="Статистика цепочки ошибок" aria-live="polite">
                  <span class="quiz-counter">Цепочка: ${session.streak}</span>
                  <span class="quiz-counter">Рекорд: ${session.bestStreak}</span>
                  <span class="quiz-counter">Подряд: ${wordStreak} / ${target}</span>
                </div>`
              : `<span class="quiz-counter">Слово ${number} из ${total}</span>`
          }
        </div>
        ${
          isChain
            ? '<div class="endless-divider" aria-hidden="true"></div>'
            : `<div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>`
        }

        <div class="writing-prompt is-word-only">
          <div>
            <span class="card-label">Русское слово</span>
            <h3 class="writing-prompt-word" lang="ru">${escapeHtml(verb.translation)}</h3>
          </div>
        </div>

        <form class="writing-form" id="errors-form" novalidate autocomplete="off">
          <div class="writing-fields">
            <div class="field">
              <label for="error-inf">Infinitive</label>
              <div class="field-input-wrap">
                <input
                  id="error-inf"
                  name="inf"
                  type="text"
                  value="${infValue}"
                  placeholder="Впишите форму"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-error-input
                  ${checked ? "disabled" : ""}
                  class="${checked ? (session.infOk ? "is-correct" : "is-wrong") : ""}"
                >
                ${infMark}
              </div>
              ${
                checked && !session.infOk
                  ? `<p class="field-note">Верно: ${escapeHtml(verb.inf)} ${escapeHtml(verb.infTr)}</p>`
                  : ""
              }
            </div>
            <div class="field">
              <label for="error-past">Past Simple</label>
              <div class="field-input-wrap">
                <input
                  id="error-past"
                  name="past"
                  type="text"
                  value="${pastValue}"
                  placeholder="Впишите форму"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-error-input
                  ${checked ? "disabled" : ""}
                  class="${checked ? (session.pastOk ? "is-correct" : "is-wrong") : ""}"
                >
                ${pastMark}
              </div>
              ${
                checked && !session.pastOk
                  ? `<p class="field-note">Верно: ${escapeHtml(verb.past)} ${escapeHtml(verb.pastTr)}</p>`
                  : ""
              }
            </div>
            <div class="field">
              <label for="error-pp">Participle II</label>
              <div class="field-input-wrap">
                <input
                  id="error-pp"
                  name="pp"
                  type="text"
                  value="${ppValue}"
                  placeholder="Впишите форму"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-error-input
                  ${checked ? "disabled" : ""}
                  class="${checked ? (session.ppOk ? "is-correct" : "is-wrong") : ""}"
                >
                ${ppMark}
              </div>
              ${
                checked && !session.ppOk
                  ? `<p class="field-note">Верно: ${escapeHtml(verb.pp)} ${escapeHtml(verb.ppTr)}</p>`
                  : ""
              }
            </div>
          </div>
          ${feedback}
          ${actions}
        </form>
      </div>
    `;
  }

  function errorTriplesPlayingHTML() {
    const session = state.errors;
    const verb = currentErrorVerb();
    const question = session.question;
    if (!verb || !question) return errorStartHTML();
    const isChain = session.stage === "chain";
    const total = session.queue.length;
    const number = session.index + 1;
    const checked = session.checked;
    const selected = session.selected;
    const data = errorRangeData();
    const target = currentErrorTarget();
    const wordStreak = isChain && data ? data.streaks?.[verb.number] || 0 : 0;
    const chainBroken = isChain && checked && !session.currentCorrect;
    const progress = isChain
      ? 0
      : Math.round(((session.index + (checked ? 1 : 0)) / total) * 100);
    const nextLabel = isChain
      ? chainBroken
        ? "С первого слова"
        : "Следующее слово"
      : number >= total
        ? "Показать результат"
        : "Следующее слово";

    const optionsHTML = question.options
      .map((option, index) => {
        const isSelected = selected.includes(index);
        const isCorrectOption = checked && option.isCorrect;
        const isWrongSelected = checked && isSelected && !option.isCorrect;
        const isMuted = checked && !option.isCorrect && !isSelected;
        const locked = checked || (!isSelected && selected.length >= 3);
        const classes = ["triple-option"];

        if (isSelected) classes.push("is-selected");
        if (isCorrectOption) classes.push("is-correct");
        if (isWrongSelected) classes.push("is-wrong");
        if (isMuted) classes.push("is-muted");

        let marker = "";
        if (checked) {
          if (isCorrectOption) marker = `<span class="triple-mark">${icon("check")}</span>`;
          else if (isWrongSelected) marker = `<span class="triple-mark">${icon("close")}</span>`;
        } else if (isSelected) {
          marker = `<span class="triple-mark">${icon("check")}</span>`;
        }

        return `
          <button type="button" class="${classes.join(" ")}" data-action="errors-triple-toggle" data-option="${index}" data-role-key="${option.roleKey}" aria-pressed="${isSelected}" ${
          locked ? "disabled" : ""
        }>
            <span class="triple-role">${escapeHtml(option.roleLabel)}</span>
            <span class="triple-form">${escapeHtml(option.text)}</span>
            ${marker}
          </button>
        `;
      })
      .join("");

    const feedback = checked
      ? `
        <div class="feedback ${session.currentCorrect ? "is-correct" : "is-wrong"}" role="status">
          <span class="feedback-icon">${icon(session.currentCorrect ? "check" : "close")}</span>
          <div>
            <p class="feedback-title">${
              session.currentCorrect
                ? "Верно! Все три формы выбраны правильно."
                : "Не совсем."
            }</p>
            <p class="feedback-detail">${escapeHtml(
              session.currentCorrect
                ? `${verb.inf} — ${verb.past} — ${verb.pp} · ${verb.translation}`
                : `Правильные формы: ${verb.inf} — ${verb.past} — ${verb.pp}. ${verb.translation}`
            )}</p>
            ${
              chainBroken
                ? '<p class="writing-chain-note">Цепочка прервана — следующее слово будет первым.</p>'
                : session.mastered
                  ? '<p class="writing-chain-note">Порог снятия достигнут — слово убрано из цепочки.</p>'
                  : ""
            }
          </div>
        </div>
      `
      : "";

    const actions = checked
      ? `
        <div class="quiz-actions">
          <p class="quiz-shortcut-note"><kbd>Enter</kbd> — дальше</p>
          <button type="button" class="btn btn-primary" data-action="errors-next">
            ${nextLabel}
            ${icon("arrow-right")}
          </button>
        </div>
      `
      : `
        <div class="quiz-actions">
          <p class="quiz-shortcut-note">Выберите ровно три варианта</p>
          <button type="button" class="btn btn-primary" data-action="errors-triple-check" ${
            selected.length === 3 ? "" : "disabled"
          }>
            Проверить
            ${icon("check")}
          </button>
        </div>
      `;

    return `
      <div class="quiz-shell">
        <div class="errors-back-row">
          <button type="button" class="text-button" data-action="errors-back">
            ${icon("arrow-left")}
            К ошибкам
          </button>
        </div>
        <div class="quiz-top">
          <div>
            <span class="quiz-kicker">${
              isChain ? "Цепочка ошибок" : "Полный прогон"
            } · № ${verb.number}</span>
            <h3>Выберите три правильные формы</h3>
          </div>
          ${
            isChain
              ? `<div class="endless-stats" aria-label="Статистика цепочки ошибок" aria-live="polite">
                  <span class="quiz-counter">Цепочка: ${session.streak}</span>
                  <span class="quiz-counter">Рекорд: ${session.bestStreak}</span>
                  <span class="quiz-counter">Подряд: ${wordStreak} / ${target}</span>
                </div>`
              : `<span class="quiz-counter">Слово ${number} из ${total}</span>`
          }
        </div>
        ${
          isChain
            ? '<div class="endless-divider" aria-hidden="true"></div>'
            : `<div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>`
        }
        <div class="quiz-prompt triple-prompt">
          <p class="triple-prompt-label">Русское слово</p>
          <div class="triple-prompt-word">${escapeHtml(verb.translation)}</div>
          <p class="triple-prompt-hint">Infinitive · Past Simple · Participle II</p>
        </div>
        <div class="triple-meta">
          <p>${
            checked
              ? session.currentCorrect
                ? "Комплект собран верно."
                : "Посмотрите на правильные варианты."
              : "Отметьте три карточки и проверьте себя."
          }</p>
          <p class="triple-counter" aria-live="polite">Выбрано ${selected.length} из 3</p>
        </div>
        <div class="triple-options" role="group" aria-label="Варианты форм">${optionsHTML}</div>
        ${feedback}
        ${actions}
      </div>
    `;
  }

  function toggleErrorTripleOption(optionIndex) {
    const session = state.errors;
    if (!session || session.format !== "triples" || session.checked) return;
    if (session.stage !== "diagnostic" && session.stage !== "chain") return;
    const question = session.question;
    if (!question || optionIndex < 0 || optionIndex >= question.options.length) return;

    if (session.selected.includes(optionIndex)) {
      session.selected = session.selected.filter((index) => index !== optionIndex);
    } else {
      if (session.selected.length >= 3) return;
      session.selected = [...session.selected, optionIndex];
    }
    renderErrors({ focusOptionIndex: optionIndex });
  }

  function checkErrorTriples() {
    const session = state.errors;
    if (!session || session.format !== "triples" || session.checked) return;
    if (session.stage !== "diagnostic" && session.stage !== "chain") return;
    if (session.selected.length !== 3) {
      showToast("Выберите ровно три формы");
      return;
    }
    const question = session.question;
    const verb = currentErrorVerb();
    if (!question || !verb) return;

    const correctIndices = question.options
      .map((option, index) => (option.isCorrect ? index : -1))
      .filter((index) => index !== -1)
      .sort((a, b) => a - b);
    const selectedIndices = [...session.selected].sort((a, b) => a - b);
    const isCorrect =
      correctIndices.length === selectedIndices.length &&
      correctIndices.every((index, position) => index === selectedIndices[position]);

    session.checked = true;
    session.currentCorrect = isCorrect;
    recordErrorOutcome(verb, isCorrect);
    renderErrors({ focusNext: true });
    announce(
      isCorrect
        ? session.mastered
          ? "Все три формы выбраны правильно. Слово убрано из цепочки."
          : "Все три формы выбраны правильно."
        : `Неверно. Правильные формы: ${verb.inf}, ${verb.past}, ${verb.pp}.`
    );
  }

  function recordErrorOutcome(verb, allCorrect) {
    const session = state.errors;
    if (session.stage === "diagnostic") {
      if (allCorrect) session.correct += 1;
      else session.wrong.push(verb.number);
    } else if (session.stage === "chain") {
      const data = errorRangeData();
      session.mastered = false;
      if (allCorrect) {
        session.streak += 1;
        session.bestStreak = Math.max(session.bestStreak, session.streak);
        if (data) {
          data.streaks = data.streaks || {};
          const wordStreak = (data.streaks[verb.number] || 0) + 1;
          const target = currentErrorTarget();
          data.streaks[verb.number] = Math.min(ERROR_TARGET_MAX, wordStreak);
          if (wordStreak >= target) {
            data.numbers = data.numbers.filter((number) => number !== verb.number);
            session.mastered = true;
          }
          if (session.bestStreak > data.best) data.best = session.bestStreak;
          persistState();
        }
      } else {
        session.streak = 0;
        if (data) {
          data.streaks = data.streaks || {};
          data.streaks[verb.number] = 0;
          persistState();
        }
      }
    }
  }

  function finishErrorCheck(revealed = false) {
    const session = state.errors;
    if (!session || (session.stage !== "diagnostic" && session.stage !== "chain")) return;
    if (session.checked) return;
    const verb = currentErrorVerb();
    if (!verb) return;

    if (!revealed) {
      const infValue = session.draft.inf;
      const pastValue = session.draft.past;
      const ppValue = session.draft.pp;
      if (!infValue.trim() || !pastValue.trim() || !ppValue.trim()) {
        showToast("Впишите все три формы");
        const emptyInput = !infValue.trim()
          ? $("#error-inf")
          : !pastValue.trim()
            ? $("#error-past")
            : $("#error-pp");
        if (emptyInput) emptyInput.focus();
        return;
      }
      session.infOk = isFormCorrect(infValue, verb.inf);
      session.pastOk = isFormCorrect(pastValue, verb.past);
      session.ppOk = isFormCorrect(ppValue, verb.pp);
    } else {
      session.infOk = false;
      session.pastOk = false;
      session.ppOk = false;
    }

    session.checked = true;
    const allCorrect = session.infOk && session.pastOk && session.ppOk;
    recordErrorOutcome(verb, allCorrect);

    renderErrors({ focusNext: true });
    announce(
      revealed
        ? `Правильный ответ: ${verb.inf}, ${verb.past}, ${verb.pp}.`
        : allCorrect
          ? session.mastered
            ? "Все три формы верны. Слово убрано из цепочки."
            : "Все три формы верны."
          : `Правильный ответ: ${verb.inf}, ${verb.past}, ${verb.pp}.`
    );
  }

  function nextErrors() {
    const session = state.errors;
    if (!session || !session.checked) return;
    const allCorrect =
      session.format === "triples"
        ? session.currentCorrect
        : session.infOk && session.pastOk && session.ppOk;

    if (session.stage === "diagnostic") {
      if (session.index + 1 < session.queue.length) {
        session.index += 1;
        session.checked = false;
        session.infOk = false;
        session.pastOk = false;
        session.ppOk = false;
        session.draft = blankErrorDraft();
        prepareErrorQuestion();
        renderErrors(
          session.format === "triples" ? { focusOption: true } : { focusInput: true }
        );
        return;
      }
      const numbers = [...new Set(session.wrong)];
      state.errorData[state.range] = {
        ran: true,
        numbers,
        best: 0,
        streaks: {},
      };
      persistState();
      session.stage = "diagnostic-result";
      renderErrors({ focusHeading: true });
      return;
    }

    if (session.stage === "chain") {
      if (session.mastered) {
        const mastered = currentErrorVerb();
        if (mastered) {
          session.queue.splice(session.index, 1);
          const data = errorRangeData();
          if (data && data.streaks) delete data.streaks[mastered.number];
        }
        if (!session.queue.length) {
          session.stage = "chain-result";
          persistState();
          renderErrors({ focusHeading: true });
          return;
        }
        if (session.index >= session.queue.length) session.index = 0;
      } else if (!allCorrect) {
        session.index = 0;
      } else if (session.index + 1 < session.queue.length) {
        session.index += 1;
      } else {
        session.index = 0;
      }
      session.mastered = false;
      session.checked = false;
      session.infOk = false;
      session.pastOk = false;
      session.ppOk = false;
      session.draft = blankErrorDraft();
      prepareErrorQuestion();
      renderErrors(
        session.format === "triples" ? { focusOption: true } : { focusInput: true }
      );
    }
  }

  function errorDiagnosticResultHTML() {
    const session = state.errors;
    const total = session.queue.length;
    const errorsCount = session.wrong.length;
    const ratio = total ? session.correct / total : 0;
    const actions = `
      ${
        errorsCount
          ? `<button type="button" class="btn btn-primary btn-large" data-action="errors-start-chain">
              Цепочка ошибок (${errorsCount})
              ${icon("arrow-right")}
            </button>`
          : ""
      }
      <button type="button" class="btn ${errorsCount ? "btn-secondary" : "btn-primary"} btn-large" data-action="errors-start-diagnostic">
        ${errorsCount ? "Прогнать заново" : "Прогнать ещё раз"}
        ${errorsCount ? "" : icon("repeat")}
      </button>
      <button type="button" class="btn btn-secondary btn-large" data-action="errors-back">
        К ошибкам
      </button>
    `;

    return `
      <section class="result-shell" aria-labelledby="errors-diagnostic-result-title">
        ${ratio >= 0.8 ? confettiMarkup(24) : ""}
        <div class="result-head">
          <div class="result-score" aria-hidden="true">
            <strong>${session.correct}</strong>
            <span>из ${total}</span>
          </div>
          <div class="result-copy">
            <p class="eyebrow">Ошибки · полный прогон</p>
            <h3 id="errors-diagnostic-result-title" tabindex="-1">${
              errorsCount ? "Прогон завершён." : "Ошибок нет — отличный прогон."
            }</h3>
            <p>${
              errorsCount
                ? `Ошибок: ${errorsCount}. Они добавлены в цепочку.`
                : `Все ${pluralizeVerbs(total)} написаны без ошибок.`
            }</p>
          </div>
        </div>
        <div class="result-wrong">
          <h4>Ошибки в цепочке</h4>
          <p class="result-wrong-note">${
            errorsCount
              ? "Эти глаголы теперь в отдельной цепочке."
              : "Здесь нечего разбирать."
          }</p>
          ${wrongListHTML(session.wrong)}
        </div>
        <div class="result-actions">${actions}</div>
      </section>
    `;
  }

  function errorChainResultHTML() {
    const session = state.errors;
    return `
      <section class="result-shell" aria-labelledby="errors-chain-result-title">
        ${confettiMarkup(24)}
        <div class="result-head">
          <div class="result-score" aria-hidden="true">
            <strong>${session.bestStreak}</strong>
            <span>рекорд</span>
          </div>
          <div class="result-copy">
            <p class="eyebrow">Ошибки · цепочка</p>
            <h3 id="errors-chain-result-title" tabindex="-1">Все ошибки разобраны.</h3>
            <p>В цепочке не осталось ошибок. Рекорд цепочки — ${session.bestStreak}.</p>
          </div>
        </div>
        <div class="result-actions">
          <button type="button" class="btn btn-primary btn-large" data-action="errors-start-diagnostic">
            Прогнать заново
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-action="errors-back">
            К ошибкам
          </button>
        </div>
      </section>
    `;
  }

  function renderErrors(options = {}) {
    const panel = $("#panel-errors");
    if (!panel) return;
    if (!state.errors) resetErrors();
    const stage = state.errors.stage;
    if (stage === "start") {
      panel.innerHTML = errorStartHTML();
      if (options.focusStart) {
        focusAfterRender("#panel-errors .practice-actions .btn-primary");
      } else if (options.focusFormat) {
        focusAfterRender(
          `#panel-errors .error-format-button[data-format="${options.focusFormat}"]`
        );
      } else if (options.focusTarget) {
        focusAfterRender("#panel-errors #error-target");
      }
      return;
    }
    if (stage === "diagnostic" || stage === "chain") {
      panel.innerHTML = errorPlayingHTML();
      if (options.focusInput && state.errors.format !== "triples") {
        focusAfterRender("#panel-errors .writing-fields input");
      }
      if (options.focusOptionIndex !== undefined) {
        focusAfterRender(
          `#panel-errors [data-action="errors-triple-toggle"][data-option="${options.focusOptionIndex}"]`
        );
      } else if (options.focusOption) {
        focusAfterRender('#panel-errors [data-action="errors-triple-toggle"]');
      }
      if (options.focusNext) focusAfterRender('#panel-errors [data-action="errors-next"]');
      return;
    }
    if (stage === "diagnostic-result") {
      panel.innerHTML = errorDiagnosticResultHTML();
      if (options.focusHeading) focusAfterRender("#errors-diagnostic-result-title");
      return;
    }
    if (stage === "chain-result") {
      panel.innerHTML = errorChainResultHTML();
      if (options.focusHeading) focusAfterRender("#errors-chain-result-title");
    }
  }

  // ---------------------------------------------------------------------------
  // Dictionary
  // ---------------------------------------------------------------------------
  function dictionaryFilteredVerbs() {
    const query = state.dictionary.query.trim().toLowerCase();

    return getRangeVerbs(state.range).filter((verb) => {
      const known = state.known.has(verb.number);

      if (state.dictionary.filter === "known" && !known) return false;
      if (state.dictionary.filter === "learning" && known) return false;

      if (!query) return true;

      return [
        String(verb.number),
        verb.inf,
        verb.past,
        verb.pp,
        verb.translation,
      ].some((value) => value.toLowerCase().includes(query));
    });
  }

  function dictionaryRowHTML(verb) {
    const known = state.known.has(verb.number);
    const knownMark = known
      ? `<span class="known-dot" role="img" aria-label="Выучено">${icon("check")}</span>`
      : "";

    return `
      <article class="verb-row">
        <div class="dict-number">
          <span>${verb.number}</span>
          ${knownMark}
        </div>
        <div class="dict-form dict-word-cell">
          <span class="dict-field-label">Infinitive</span>
          <div class="dict-word">${escapeHtml(verb.inf)}</div>
          <div class="dict-tr">${escapeHtml(verb.infTr)}</div>
        </div>
        <div class="dict-form dict-past-cell">
          <span class="dict-field-label">Past Simple</span>
          <div class="dict-simple-form">${escapeHtml(verb.past)}</div>
          <div class="dict-simple-tr">${escapeHtml(verb.pastTr)}</div>
        </div>
        <div class="dict-form dict-pp-cell">
          <span class="dict-field-label">Participle II</span>
          <div class="dict-simple-form">${escapeHtml(verb.pp)}</div>
          <div class="dict-simple-tr">${escapeHtml(verb.ppTr)}</div>
        </div>
        <div class="dict-translation-cell">
          <span class="dict-field-label">Перевод</span>
          <div class="dict-translation">${escapeHtml(verb.translation)}</div>
        </div>
        <div class="dict-audio">
          ${audioButton(
            allFormsSpeech(verb),
            `Прослушать три формы: ${verb.inf}, ${verb.past}, ${verb.pp}`
          )}
        </div>
      </article>
    `;
  }

  function renderDictionary(options = {}) {
    const panel = $("#panel-dictionary");
    const total = getRangeVerbs(state.range).length;
    const filtered = dictionaryFilteredVerbs();
    const query = state.dictionary.query;

    const activeElement = document.activeElement;
    const restoreSelection =
      activeElement && activeElement.id === "dict-search"
        ? activeElement.selectionStart
        : null;

    const rows = filtered.length
      ? filtered.map(dictionaryRowHTML).join("")
      : `
        <div class="dictionary-empty">
          <strong>Ничего не найдено.</strong>
          <p>Попробуйте другой запрос или сбросьте фильтр — в выбранном диапазоне ${pluralizeVerbs(
            total
          )}.</p>
          <button type="button" class="btn btn-quiet" data-action="dict-reset">Сбросить поиск</button>
        </div>
      `;

    panel.innerHTML = `
      <div class="dictionary-surface">
        <div class="dictionary-toolbar">
          <div class="search-box">
            ${icon("search")}
            <input
              id="dict-search"
              class="search-input"
              type="text"
              inputmode="search"
              enterkeyhint="search"
              placeholder="Найти глагол или перевод"
              autocomplete="off"
              spellcheck="false"
              aria-label="Поиск по глаголам и переводу"
              value="${escapeHtml(query)}"
            >
            ${
              query
                ? `<button type="button" class="search-clear" data-action="dict-clear" aria-label="Очистить поиск">${icon(
                    "close"
                  )}</button>`
                : ""
            }
          </div>
          <div class="dictionary-filters" role="group" aria-label="Фильтр по изученности">
            <button type="button" class="filter-chip" data-dict-filter="all" aria-pressed="${
              state.dictionary.filter === "all"
            }">Все</button>
            <button type="button" class="filter-chip" data-dict-filter="learning" aria-pressed="${
              state.dictionary.filter === "learning"
            }">Не выучено</button>
            <button type="button" class="filter-chip" data-dict-filter="known" aria-pressed="${
              state.dictionary.filter === "known"
            }">Выучено</button>
          </div>
        </div>
        <div class="dictionary-count">
          Показано <strong>${filtered.length}</strong> из ${total}${query ? " · поиск по списку" : ""}
        </div>

        ${
          filtered.length
            ? `
              <div class="dictionary-head" aria-hidden="true">
                <span>№</span>
                <span>Infinitive</span>
                <span>Past Simple</span>
                <span>Participle II</span>
                <span>Перевод</span>
                <span></span>
              </div>
              <div class="dictionary-list">${rows}</div>
            `
            : rows
        }
      </div>
    `;

    if (options.focusSearch) {
      const input = $("#dict-search");
      if (input) {
        input.focus({ preventScroll: true });
        if (typeof options.selectionStart === "number") {
          const position = Math.min(options.selectionStart, input.value.length);
          try {
            input.setSelectionRange(position, position);
          } catch (error) {
            // Some input types do not support selection ranges.
          }
        }
      }
    } else if (options.focusResults) {
      focusAfterRender("#dict-search");
    }
  }

  // ---------------------------------------------------------------------------
  // Global interactions
  // ---------------------------------------------------------------------------
  const infoDialog = $("#info-dialog");

  function openInfoDialog() {
    if (!infoDialog || infoDialog.open) return;
    infoDialog.showModal();
    document.body.classList.add("modal-open");
  }

  function closeInfoDialog() {
    if (infoDialog && infoDialog.open) infoDialog.close();
  }

  function hideResetConfirm() {
    const confirm = $("#resetConfirm");
    const actions = $(".info-actions");
    if (confirm) confirm.hidden = true;
    if (actions) actions.hidden = false;
  }

  function handleDialogAction(action) {
    if (action === "close-dialog") {
      closeInfoDialog();
      return;
    }

    if (action === "reset-progress-request") {
      const confirm = $("#resetConfirm");
      const actions = $(".info-actions");
      if (confirm) confirm.hidden = false;
      if (actions) actions.hidden = true;
      return;
    }

    if (action === "reset-progress-cancel") {
      hideResetConfirm();
      return;
    }

    if (action === "reset-progress-confirm") {
      resetProgress();
      closeInfoDialog();
      window.setTimeout(() => showToast("Прогресс сброшен"), 120);
    }
  }

  function resetProgress() {
    state.known.clear();
    state.quizBest = {};
    state.tripleBest = {};
    state.tripleStreakBest = {};
    state.writeBest = {};
    state.writeStreakBest = {};
    state.errorData = {};
    state.dictionary.query = "";
    state.dictionary.filter = "all";

    startStudy("learn");
    resetQuiz();
    resetTriples();
    resetWriting();
    resetErrors();
    persistState();
    renderAll();
  }

  function handleAction(element) {
    const action = element.dataset.action;
    if (!action) return;

    if (action === "speak") {
      speak(element.dataset.speak || "");
      return;
    }

    if (action === "study-flip") {
      if (!state.study) return;
      setStudyFlip(!state.study.flipped);
      return;
    }

    if (action === "study-repeat") {
      handleStudyRepeat();
      return;
    }

    if (action === "study-know") {
      handleStudyKnow();
      return;
    }

    if (action === "study-shuffle") {
      handleStudyShuffle();
      return;
    }

    if (action === "study-start-learn") {
      if (!state.study) return;
      startStudy("learn");
      renderStudy({ focus: true });
      return;
    }

    if (action === "study-start-review") {
      startStudy("review");
      renderStudy({ focus: true });
      return;
    }

    if (action === "quiz-start") {
      startQuizRound();
      return;
    }

    if (action === "quiz-answer") {
      answerQuiz(Number(element.dataset.option));
      return;
    }

    if (action === "quiz-next") {
      nextQuiz();
      return;
    }

    if (action === "triple-start") {
      startTriplesRound();
      return;
    }

    if (action === "triple-start-endless") {
      startTriplesRound(true);
      return;
    }

    if (action === "triple-toggle") {
      toggleTripleOption(Number(element.dataset.option));
      return;
    }

    if (action === "triple-check") {
      checkTriples();
      return;
    }

    if (action === "triple-next") {
      nextTriple();
      return;
    }

    if (action === "triple-stop") {
      stopEndlessTriples();
      return;
    }

    if (action === "write-start") {
      startWritingRound();
      return;
    }

    if (action === "write-start-endless") {
      startWritingRound(true);
      return;
    }

    if (action === "write-reveal") {
      finishWritingCheck(true);
      return;
    }

    if (action === "write-next") {
      nextWriting();
      return;
    }

    if (action === "write-stop") {
      stopEndlessWriting();
      return;
    }

    if (action === "errors-format") {
      const format = element.dataset.format;
      if (ERROR_FORMATS.includes(format)) {
        state.errorFormat = format;
        persistState();
        renderErrors({ focusFormat: format });
      }
      return;
    }

    if (action === "errors-start-diagnostic") {
      startErrorDiagnostic();
      return;
    }

    if (action === "errors-start-chain") {
      startErrorChain();
      return;
    }

    if (action === "errors-reveal") {
      finishErrorCheck(true);
      return;
    }

    if (action === "errors-triple-toggle") {
      toggleErrorTripleOption(Number(element.dataset.option));
      return;
    }

    if (action === "errors-triple-check") {
      checkErrorTriples();
      return;
    }

    if (action === "errors-next") {
      nextErrors();
      return;
    }

    if (action === "errors-back") {
      resetErrors();
      renderErrors({ focusStart: true });
      return;
    }

    if (action === "dict-clear") {
      state.dictionary.query = "";
      renderDictionary({ focusSearch: true, selectionStart: 0 });
      return;
    }

    if (action === "dict-reset") {
      state.dictionary.query = "";
      state.dictionary.filter = "all";
      renderDictionary({ focusSearch: true, selectionStart: 0 });
      return;
    }

    if (
      action === "close-dialog" ||
      action === "reset-progress-request" ||
      action === "reset-progress-cancel" ||
      action === "reset-progress-confirm"
    ) {
      handleDialogAction(action);
    }
  }

  function handleClick(event) {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const dialogAction = target.closest("[data-action]");
    if (dialogAction && infoDialog && infoDialog.contains(dialogAction)) {
      handleAction(dialogAction);
      return;
    }

    const openInfo = target.closest("[data-open-info]");
    if (openInfo) {
      openInfoDialog();
      return;
    }

    const heroStart = target.closest("[data-hero-start]");
    if (heroStart) {
      setMode("cards");
      scrollToWorkspace();
      return;
    }

    const heroQuiz = target.closest("[data-hero-quiz]");
    if (heroQuiz) {
      setMode("quiz");
      scrollToWorkspace();
      return;
    }

    const rangeCard = target.closest("[data-range]");
    if (rangeCard) {
      setRange(rangeCard.dataset.range);
      return;
    }

    const modeButton = target.closest("[data-mode]");
    if (modeButton) {
      const isHeaderNav = Boolean(modeButton.closest(".main-nav"));
      const shouldScroll =
        isHeaderNav || modeButton.dataset.scroll === "true";
      setMode(modeButton.dataset.mode, { scroll: shouldScroll });
      return;
    }

    const filterButton = target.closest("[data-dict-filter]");
    if (filterButton) {
      state.dictionary.filter = filterButton.dataset.dictFilter;
      renderDictionary();
      return;
    }

    const flipSurface = target.closest("[data-card-flip]");
    if (flipSurface && !target.closest("button, a, input")) {
      if (state.study) setStudyFlip(true);
      return;
    }

    const actionElement = target.closest("[data-action]");
    if (actionElement) {
      handleAction(actionElement);
    }
  }

  function handleInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.id === "dict-search") {
      const selectionStart = target.selectionStart;
      state.dictionary.query = target.value;
      renderDictionary({ focusSearch: true, selectionStart: selectionStart ?? undefined });
      return;
    }

    if (target.matches("[data-write-input]") && state.writing && state.writing.stage === "playing") {
      const name = ["inf", "past", "pp"].includes(target.name) ? target.name : "past";
      state.writing.draft[name] = target.value;
      return;
    }

    if (
      target.matches("[data-error-input]") &&
      state.errors &&
      (state.errors.stage === "diagnostic" || state.errors.stage === "chain") &&
      !state.errors.checked
    ) {
      const name = ["inf", "past", "pp"].includes(target.name) ? target.name : "past";
      state.errors.draft[name] = target.value;
    }
  }

  function handleSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id === "writing-form") {
      event.preventDefault();
      finishWritingCheck(false);
      return;
    }
    if (form.id === "errors-form") {
      event.preventDefault();
      finishErrorCheck(false);
      return;
    }
    if (form.id === "error-target-form") {
      event.preventDefault();
      const input = form.querySelector("#error-target");
      setErrorTarget(input ? input.value : "", input);
    }
  }

  function handleKeydown(event) {
    if (event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!(event.target instanceof Element)) return;

    if (infoDialog && infoDialog.open) return;
    if (
      event.target.closest(
        'input, textarea, select, [contenteditable="true"]'
      )
    ) {
      return;
    }

    const interactive = event.target.closest(
      'button, a, [role="button"], [role="tab"], summary'
    );
    const activePanel = event.target.closest(".panel");
    const panelId = activePanel ? activePanel.id : null;

    if (state.mode === "cards" && panelId === "panel-cards") {
      if (event.target.closest(".mode-tabs")) return;

      if (event.key === " " || event.code === "Space") {
        if (interactive) return;
        if (!state.study || state.study.finished || !state.study.queue.length) return;
        event.preventDefault();
        setStudyFlip(!state.study.flipped);
        return;
      }

      if (
        !interactive &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight") &&
        state.study &&
        !state.study.finished &&
        state.study.queue.length &&
        state.study.flipped
      ) {
        event.preventDefault();
        if (event.key === "ArrowLeft") handleStudyRepeat();
        else handleStudyKnow();
        return;
      }
    }

    if (
      state.mode === "quiz" &&
      panelId === "panel-quiz" &&
      state.quiz.stage === "playing"
    ) {
      if (/^[1-4]$/.test(event.key) && !state.quiz.answered) {
        const optionIndex = Number(event.key) - 1;
        const question = currentQuizQuestion();
        if (question && optionIndex < question.options.length) {
          event.preventDefault();
          answerQuiz(optionIndex);
        }
      }
      return;
    }

    if (
      state.mode === "write" &&
      panelId === "panel-write" &&
      state.writing.stage === "playing" &&
      state.writing.checked
    ) {
      if (event.key === "Enter" && !interactive) {
        event.preventDefault();
        nextWriting();
      }
    }

    if (
      state.mode === "errors" &&
      panelId === "panel-errors" &&
      state.errors &&
      (state.errors.stage === "diagnostic" || state.errors.stage === "chain") &&
      state.errors.checked &&
      event.key === "Enter" &&
      !interactive
    ) {
      event.preventDefault();
      nextErrors();
    }
  }

  function bindEvents() {
    document.addEventListener("click", handleClick);
    document.addEventListener("input", handleInput);
    document.addEventListener("submit", handleSubmit);
    document.addEventListener("keydown", handleKeydown);

    const modeTabs = $("#trainer-irregular .mode-tabs");
    if (modeTabs) {
      modeTabs.addEventListener("keydown", (event) => {
        const tabs = $$(".mode-tab", modeTabs);
        const currentIndex = tabs.indexOf(document.activeElement);
        if (currentIndex === -1) return;

        let nextIndex = null;
        if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
        if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        if (event.key === "Home") nextIndex = 0;
        if (event.key === "End") nextIndex = tabs.length - 1;

        if (nextIndex === null) return;

        event.preventDefault();
        const nextTab = tabs[nextIndex];
        setMode(nextTab.dataset.mode);
        nextTab.focus();
      });
    }

    if (infoDialog) {
      infoDialog.addEventListener("close", () => {
        document.body.classList.remove("modal-open");
        hideResetConfirm();
      });

      infoDialog.addEventListener("click", (event) => {
        if (event.target === infoDialog) closeInfoDialog();
      });
    }

    if (speechSupported) {
      window.speechSynthesis.addEventListener("voiceschanged", () => {
        // Warm up the voice list on browsers that populate it asynchronously.
        window.speechSynthesis.getVoices();
      });
    }

    window.addEventListener("storage", (event) => {
      if (event.key !== STORAGE_KEY) return;
      const fresh = loadPersistedState();
      state.known = new Set(fresh.known);
      state.quizBest = fresh.quizBest;
      state.tripleBest = fresh.tripleBest;
      state.tripleStreakBest = fresh.tripleStreakBest;
      state.writeBest = fresh.writeBest;
      state.writeStreakBest = fresh.writeStreakBest;
      state.errorData = fresh.errorData;
      state.errorFormat = fresh.errorFormat;
      state.errorTargets = fresh.errorTargets;
      resetErrors();
      syncFlashcardFlip();
      renderAll();
    });
  }

  function init() {
    renderTicker();
    resetQuiz();
    resetTriples();
    resetWriting();
    resetErrors();
    startStudy("learn");
    bindEvents();
    renderAll();
    if (window.location.hash === "#quiz") {
      setMode("quiz");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
