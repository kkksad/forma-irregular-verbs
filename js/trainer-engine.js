/* ==========================================================================
   FORMA — a small, self-contained engine for vocabulary/grammar trainers.
   It renders its workspace into one of the trainer views on the page and
   uses its own data-tt-* hooks, so it never interferes with the irregular
   verbs app.
   ========================================================================== */
(function () {
  "use strict";

  const QUIZ_CONFETTI_COLORS = ["#171b14", "#ff6a3d", "#dff266", "#fffdf8", "#4d5dff"];

  function query(selector, root = document) {
    return root.querySelector(selector);
  }

  function queryAll(selector, root = document) {
    return [...root.querySelectorAll(selector)];
  }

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

  function icon(name, className = "icon") {
    return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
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

  function normalizeAnswer(value) {
    return String(value)
      .toLowerCase()
      .replace(/['’`]/g, "")
      .replace(/[.,;:!?]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function pluralizeRu(number, forms) {
    const mod10 = number % 10;
    const mod100 = number % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
    return forms[2];
  }

  function confettiMarkup(count = 24) {
    const pieces = Array.from({ length: count }, (_, index) => {
      const x = 4 + Math.round(Math.random() * 92);
      const delay = (Math.random() * 0.5).toFixed(2);
      const duration = (2.7 + Math.random() * 1.9).toFixed(2);
      const rotate = Math.round(Math.random() * 300 - 150);
      const drift = Math.round(Math.random() * 160 - 80);
      const color = QUIZ_CONFETTI_COLORS[index % QUIZ_CONFETTI_COLORS.length];
      return `<i style="--x:${x}%;--c:${color};--d:${duration}s;--delay:${delay}s;--r:${rotate}deg;--drift:${drift}px"></i>`;
    }).join("");
    return `<div class="confetti" aria-hidden="true">${pieces}</div>`;
  }

  function wordClass(value) {
    const length = String(value).length;
    if (length >= 24) return "is-xxlong";
    if (length >= 15) return "is-xlong";
    if (length >= 9) return "is-long";
    return "";
  }

  function answerClass(value) {
    const length = String(value).length;
    if (length >= 34) return "is-xlong";
    if (length >= 18) return "is-long";
    return "";
  }

  function focusElement(element) {
    if (element && typeof element.focus === "function") {
      element.focus({ preventScroll: true });
    }
  }

  function sanitizeBestMap(value, keys, maxScore) {
    if (!value || typeof value !== "object") return {};
    const result = {};
    for (const key of keys) {
      const score = value[key];
      if (typeof score === "number" && Number.isFinite(score)) {
        result[key] = Math.max(0, Math.min(maxScore, Math.round(score)));
      }
    }
    return result;
  }

  function createTrainer(config) {
    const root = query(config.root);
    if (!root) return null;

    const id = config.id;
    const units = Array.isArray(config.units) ? config.units : [];
    const hasUnits = units.length > 0;
    const unitKeys = hasUnits ? units.map((unit) => unit.key) : ["all"];
    const modes = Array.isArray(config.modes) ? config.modes : [];
    const modeKeys = modes.map((mode) => mode.key);
    const cardsConfig = config.cards || { items: [] };
    const cardItems = Array.isArray(cardsConfig.items) ? cardsConfig.items : [];
    const cardById = new Map(cardItems.map((item) => [item.id, item]));
    const quizConfig = config.quiz || null;
    const writingConfig = config.writing || null;
    const referenceConfig = config.reference || null;
    const lexisConfig = config.lexis || null;
    const quizBank = quizConfig && Array.isArray(quizConfig.bank) ? quizConfig.bank : [];
    const writingBank = writingConfig && Array.isArray(writingConfig.bank) ? writingConfig.bank : [];
    const quizLength = quizConfig ? Math.min(quizConfig.length || 10, quizBank.length) : 0;
    const writingLength = writingConfig
      ? Math.min(writingConfig.length || 10, writingBank.length)
      : 0;

    const storageKey = config.storageKey;
    const nodes = {
      unitsHost: query("[data-tt-units]", root),
      modesHost: query("[data-tt-modes]", root),
      modeHint: query("[data-tt-mode-hint]", root),
      panelsHost: query("[data-tt-panels]", root),
      overall: query("[data-tt-overall]", root),
      ring: query("[data-tt-ring]", root),
      percent: query("[data-tt-percent]", root),
      known: query("[data-tt-known]", root),
      total: query("[data-tt-total]", root),
    };

    const storage = (() => {
      const fallback = {
        unit: hasUnits ? config.defaultUnit || units[0].key : "all",
        mode: config.defaultMode || modeKeys[0] || "cards",
        known: [],
        quizBest: {},
        writeBest: {},
      };
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return {
          unit: unitKeys.includes(parsed.unit) ? parsed.unit : fallback.unit,
          mode: modeKeys.includes(parsed.mode) ? parsed.mode : fallback.mode,
          known: Array.isArray(parsed.known)
            ? parsed.known.filter((itemId) => cardById.has(itemId))
            : [],
          quizBest: sanitizeBestMap(parsed.quizBest, unitKeys, quizLength),
          writeBest: sanitizeBestMap(parsed.writeBest, unitKeys, writingLength),
        };
      } catch (error) {
        return fallback;
      }
    })();

    const state = {
      unit: storage.unit,
      mode: storage.mode,
      known: new Set(storage.known),
      quizBest: storage.quizBest,
      writeBest: storage.writeBest,
      reference: { query: "" },
      cards: null,
      quiz: { stage: "start" },
      writing: { stage: "start" },
      lexis: { task: null, translation: null, gap: null, match: null },
    };

    let initialized = false;

    function persist() {
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({
            unit: state.unit,
            mode: state.mode,
            known: [...state.known].sort(),
            quizBest: state.quizBest,
            writeBest: state.writeBest,
          })
        );
      } catch (error) {
        // Progress is optional: the trainer still works without localStorage.
      }
    }

    function getUnitMeta(key = state.unit) {
      if (!hasUnits) {
        return {
          key: "all",
          kicker: cardsConfig.sourceLabel || "",
          number: "",
          label: cardsConfig.unitLabel || "",
        };
      }
      return units.find((unit) => unit.key === key) || units[0] || { key: "all" };
    }

    function getUnitLabel(key = state.unit) {
      return getUnitMeta(key).label || getUnitMeta(key).kicker || "";
    }

    function getCardSource(item) {
      if (hasUnits) {
        return getUnitMeta(item.unit).kicker || "";
      }
      return cardsConfig.sourceLabel || "";
    }

    function unitCards(key = state.unit) {
      if (!hasUnits || key === "all") return cardItems;
      return cardItems.filter((item) => item.unit === key);
    }

    function unitQuizzes(key = state.unit) {
      if (!hasUnits || key === "all") return quizBank;
      return quizBank.filter((item) => item.unit === key);
    }

    function unitWritings(key = state.unit) {
      if (!hasUnits || key === "all") return writingBank;
      return writingBank.filter((item) => item.unit === key);
    }

    function unitItemsFor(key) {
      return hasUnits && key !== "all"
        ? cardItems.filter((item) => item.unit === key)
        : cardItems;
    }

    function quizRoundLength() {
      if (!quizConfig) return 0;
      return Math.min(quizConfig.length || 10, unitQuizzes().length);
    }

    function writingRoundLength() {
      if (!writingConfig) return 0;
      return Math.min(writingConfig.length || 10, unitWritings().length);
    }

    function renderStats() {
      const stats = {
        cards: cardItems.length,
        quiz: quizBank.length,
        write: writingBank.length,
        units: units.filter((unit) => unit.key !== "all").length,
      };
      queryAll("[data-tt-stat]", root).forEach((element) => {
        const key = element.dataset.ttStat;
        if (key in stats) element.textContent = String(stats[key]);
      });
    }

    function renderUnits() {
      if (!nodes.unitsHost) return;
      if (!hasUnits) {
        nodes.unitsHost.innerHTML = "";
        return;
      }

      nodes.unitsHost.innerHTML = `
        <div class="range-scroller">
          <div class="range-grid" role="group" aria-label="Блоки тренажёра">
            ${units
              .map((unit) => {
                const total = unitItemsFor(unit.key).length;
                const number = unit.key === "all" ? total : unit.number;
                return `
                  <button type="button" class="range-card" data-tt-unit="${escapeHtml(
                    unit.key
                  )}" aria-pressed="false">
                    <span class="range-card-top">
                      <span class="range-kicker">${escapeHtml(unit.kicker)}</span>
                      <span class="range-arrow">${icon("arrow-right")}</span>
                    </span>
                    <span class="range-number" data-tt-unit-number="${escapeHtml(unit.key)}">${escapeHtml(
                      String(number)
                    )}</span>
                    <span class="range-meta">
                      <span>${escapeHtml(unit.label)}</span>
                      <span><strong data-tt-unit-known="${escapeHtml(
                        unit.key
                      )}">0</strong> / <span data-tt-unit-total="${escapeHtml(
                        unit.key
                      )}">${total}</span></span>
                    </span>
                    <span class="range-bar" aria-hidden="true"><span data-tt-unit-bar="${escapeHtml(
                      unit.key
                    )}"></span></span>
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
    }

    function renderModes() {
      if (!nodes.modesHost) return;
      nodes.modesHost.innerHTML = modes
        .map(
          (mode) => `
            <button type="button" class="mode-tab" id="${id}-tab-${mode.key}" role="tab" aria-selected="false" aria-controls="${id}-panel-${mode.key}" data-tt-mode="${mode.key}" tabindex="-1">
              ${icon(mode.icon || "spark")} ${escapeHtml(mode.label)}
            </button>
          `
        )
        .join("");

      if (nodes.panelsHost) {
        nodes.panelsHost.innerHTML = modes
          .map(
            (mode) => `
              <section class="panel" id="${id}-panel-${mode.key}" role="tabpanel" aria-labelledby="${id}-tab-${mode.key}" data-tt-panel="${mode.key}" tabindex="0" hidden></section>
            `
          )
          .join("");
      }
    }

    function getPanel(modeKey = state.mode) {
      return query(`#${id}-panel-${modeKey}`, root);
    }

    function focusPanelHeading(modeKey = state.mode) {
      const panel = getPanel(modeKey);
      if (!panel) return;
      const heading = panel.querySelector("h3, [data-tt-focus-heading]");
      if (heading) {
        if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
        focusElement(heading);
      }
    }

    function focusCard() {
      focusElement(query(`#${id}-panel-cards .tt-card`, root));
    }

    function updateProgressUI() {
      const totalCards = cardItems.length;
      const knownCards = cardItems.filter((item) => state.known.has(item.id)).length;
      const percent = totalCards ? Math.round((knownCards / totalCards) * 100) : 0;

      if (nodes.known) nodes.known.textContent = String(knownCards);
      if (nodes.total) nodes.total.textContent = String(totalCards);
      if (nodes.percent) nodes.percent.textContent = `${percent}%`;
      if (nodes.ring) nodes.ring.style.setProperty("--progress", String(percent));
      if (nodes.overall) {
        nodes.overall.setAttribute(
          "aria-label",
          `Прогресс: изучено ${knownCards} из ${totalCards}, ${percent}%`
        );
      }

      units.forEach((unit) => {
        const items = unitItemsFor(unit.key);
        const done = items.filter((item) => state.known.has(item.id)).length;
        const unitPercent = items.length ? Math.round((done / items.length) * 100) : 0;
        queryAll(`[data-tt-unit-known="${unit.key}"]`, root).forEach((element) => {
          element.textContent = String(done);
        });
        queryAll(`[data-tt-unit-total="${unit.key}"]`, root).forEach((element) => {
          element.textContent = String(items.length);
        });
        queryAll(`[data-tt-unit-bar="${unit.key}"]`, root).forEach((element) => {
          element.style.width = `${unitPercent}%`;
        });
      });
    }

    function syncUnitsUI() {
      queryAll("[data-tt-unit]", root).forEach((button) => {
        const active = button.dataset.ttUnit === state.unit;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
    }

    function syncModesUI() {
      queryAll("[data-tt-mode]", nodes.modesHost || root).forEach((tab) => {
        const active = tab.dataset.ttMode === state.mode;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
      });

      modes.forEach((mode) => {
        const panel = getPanel(mode.key);
        if (panel) panel.hidden = mode.key !== state.mode;
      });

      if (nodes.modeHint) {
        const currentMode = modes.find((mode) => mode.key === state.mode);
        nodes.modeHint.textContent = currentMode ? currentMode.hint || "" : "";
      }
    }

    function renderAll() {
      renderStats();
      renderUnits();
      syncUnitsUI();
      syncModesUI();
      updateProgressUI();
      renderActivePanel();
    }

    function renderActivePanel() {
      switch (state.mode) {
        case "cards":
          renderCardsPanel();
          break;
        case "quiz":
          renderQuizPanel();
          break;
        case "write":
          renderWritingPanel();
          break;
        case "reference":
          renderReferencePanel();
          break;
        case "lexis":
          renderLexisPanel();
          break;
        default:
          break;
      }
    }

    function setMode(modeKey, options = {}) {
      if (!modeKeys.includes(modeKey) || modeKey === state.mode) return;
      state.mode = modeKey;
      persist();
      syncModesUI();
      renderActivePanel();
      if (options.focusTab) {
        focusElement(query(`#${id}-tab-${modeKey}`, root));
      }
    }

    function setUnit(unitKey) {
      if (!unitKeys.includes(unitKey) || unitKey === state.unit) return;
      state.unit = unitKey;
      state.reference.query = "";
      resetQuiz();
      resetWriting();
      resetLexis();
      startCardSession("learn");
      persist();
      syncUnitsUI();
      updateProgressUI();
      renderActivePanel();
    }

    // ---------------------------------------------------------------------
    // Cards
    // ---------------------------------------------------------------------
    function resetCardsState() {
      state.cards = {
        queue: [],
        index: 0,
        flipped: false,
        session: "learn",
        finished: false,
        empty: false,
      };
    }

    function startCardSession(session = "learn") {
      const items = unitCards();
      const queue = shuffle(
        (session === "review"
          ? items
          : items.filter((item) => !state.known.has(item.id))
        ).map((item) => item.id)
      );

      state.cards = {
        queue,
        index: 0,
        flipped: false,
        session,
        finished: false,
        empty: queue.length === 0,
      };
    }

    function currentCardItem() {
      if (!state.cards || !state.cards.queue.length) return null;
      return cardById.get(state.cards.queue[state.cards.index]);
    }

    function syncCardFlip() {
      const card = query(`#${id}-panel-cards .tt-card`, root);
      if (!card) return;
      const flipped = Boolean(state.cards.flipped);
      const front = query(".flashcard-front", card);
      const back = query(".flashcard-back", card);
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

    function setCardFlip(flipped) {
      if (!state.cards || state.cards.finished || !state.cards.queue.length) return;
      state.cards.flipped = flipped;
      syncCardFlip();
      focusCard();
    }

    function advanceCard() {
      if (!state.cards) return;
      state.cards.index += 1;
      state.cards.flipped = false;
      if (state.cards.index >= state.cards.queue.length) {
        state.cards.finished = true;
      }
      renderCardsPanel({
        focusCard: !state.cards.finished,
        focusHeading: state.cards.finished,
      });
    }

    function cardMarkup(item) {
      const cardsState = state.cards;
      const total = cardsState.queue.length;
      const position = cardsState.index + 1;
      const flipped = cardsState.flipped;
      const source = getCardSource(item);
      const backLabel = cardsConfig.backLabel || "Ответ";
      const frontInert = flipped ? "inert" : "";
      const backInert = flipped ? "" : "inert";

      return `
        <div class="study-layout">
          <div class="study-main">
            <div class="study-meta">
              <div class="study-count">
                <span class="meta-label">${escapeHtml(cardsConfig.metaLabel || "Карточка")}</span>
                <strong>${String(position).padStart(2, "0")} <span>/ ${String(total).padStart(
                  2,
                  "0"
                )}</span></strong>
              </div>
              <button type="button" class="text-button" data-tt-action="cards-shuffle">
                ${icon("shuffle")}
                Перемешать
              </button>
            </div>

            <div class="flashcard tt-card${flipped ? " is-flipped" : ""}" tabindex="-1">
              <div class="flashcard-face flashcard-front" data-tt-card-flip aria-hidden="${flipped}" ${frontInert}>
                <div class="card-top">
                  <span class="card-number">${escapeHtml(source)}</span>
                  <span class="card-kicker">${escapeHtml(item.tag || "")}</span>
                </div>
                <div class="tt-card-body tt-card-body-front">
                  <h3 class="tt-card-word ${wordClass(item.front)}">${escapeHtml(item.front)}</h3>
                  ${item.hint ? `<p class="tt-card-hint">${escapeHtml(item.hint)}</p>` : ""}
                </div>
                <div class="card-bottom">
                  <p class="card-prompt">${escapeHtml(cardsConfig.frontPrompt || "")}</p>
                  <button type="button" class="btn btn-primary btn-card" data-tt-action="cards-flip">
                    ${escapeHtml(cardsConfig.frontCta || "Показать ответ")}
                  </button>
                </div>
              </div>

              <div class="flashcard-face flashcard-back" aria-hidden="${!flipped}" ${backInert}>
                <div class="card-top">
                  <span class="card-number">${escapeHtml(source)}</span>
                  <span class="card-kicker">${escapeHtml(backLabel)}</span>
                </div>
                <div class="tt-card-body tt-card-body-back">
                  <h3 class="tt-card-answer ${answerClass(item.answer)}">${escapeHtml(item.answer)}</h3>
                  ${item.answer2 ? `<p class="tt-card-answer2">${escapeHtml(item.answer2)}</p>` : ""}
                  ${
                    item.points && item.points.length
                      ? `<ul class="tt-card-points">${item.points
                          .map((point) => `<li>${escapeHtml(point)}</li>`)
                          .join("")}</ul>`
                      : ""
                  }
                  ${
                    item.example
                      ? `<blockquote class="tt-card-example">${escapeHtml(item.example)}</blockquote>`
                      : ""
                  }
                </div>
                <div class="card-bottom back-bottom">
                  <div class="choice-row">
                    <button type="button" class="btn btn-ghost" data-tt-action="cards-repeat">
                      ${icon("repeat")}
                      Повторить
                    </button>
                    <button type="button" class="btn btn-know" data-tt-action="cards-know">
                      ${icon("check")}
                      Знаю
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div class="study-footer">
              <div class="study-progress" aria-hidden="true"><span style="width:${Math.round(
                (cardsState.index / total) * 100
              )}%"></span></div>
              <span class="study-footer-note">Пройдено ${cardsState.index} из ${total}</span>
            </div>
          </div>
          ${cardsAsideMarkup()}
        </div>
      `;
    }

    function cardsAsideMarkup() {
      const items = unitCards();
      const total = items.length;
      const learned = items.filter((item) => state.known.has(item.id)).length;
      const percent = total ? Math.round((learned / total) * 100) : 0;
      const nextMode = ["quiz", "reference"].find((key) => modeKeys.includes(key));
      const nextMeta = modes.find((mode) => mode.key === nextMode);

      return `
        <aside class="study-aside" aria-label="Прогресс по блоку">
          <p class="aside-kicker">${escapeHtml(
            hasUnits ? getUnitLabel() : cardsConfig.unitLabel || "Раздел"
          )}</p>
          <div class="aside-progress-head">
            <strong>${learned}<span> / ${total}</span></strong>
            <span>${percent}%</span>
          </div>
          <div class="progress-bar" aria-hidden="true"><span style="width:${percent}%"></span></div>
          <p class="aside-text">${escapeHtml(cardsConfig.asideText || "")}</p>
          <div class="aside-rule"></div>
          <p class="aside-kicker">Горячие клавиши</p>
          <ul class="shortcuts">
            <li><span>Перевернуть карточку</span><span class="shortcut-keys"><kbd>Space</kbd></span></li>
            <li><span>Повторить</span><span class="shortcut-keys"><kbd>←</kbd></span></li>
            <li><span>Отметить «Знаю»</span><span class="shortcut-keys"><kbd>→</kbd></span></li>
          </ul>
          ${
            nextMode
              ? `<button type="button" class="aside-action aside-action-primary" data-tt-mode="${nextMode}">
                   <span>${escapeHtml(
                     nextMode === "quiz" ? "Проверить себя в тесте" : nextMeta ? nextMeta.label : "Далее"
                   )}</span>
                   ${icon("arrow-right")}
                 </button>`
              : ""
          }
        </aside>
      `;
    }

    function cardsCompletionMarkup(empty) {
      const items = unitCards();
      const total = items.length;
      const learned = items.filter((item) => state.known.has(item.id)).length;
      const remaining = total - learned;
      const perfect = remaining === 0;
      const forms = cardsConfig.itemForms || ["карточка", "карточки", "карточек"];
      const wordForTotal = pluralizeRu(total, forms);
      const itemLabel = cardsConfig.unitLabel || "блок";

      let title;
      let text;
      let kicker;
      let finishIcon;

      if (empty) {
        title = "Всё уже выучено.";
        text = `В этом блоке ${total} ${wordForTotal}. Отмечайте «Знаю», когда ответ действительно вспоминается.`;
        kicker = "Готово";
        finishIcon = "check-circle";
      } else if (perfect) {
        title = cardsConfig.perfectTitle || "Блок пройден.";
        text = `Вы отметили все ${total} ${wordForTotal}. Теперь их можно закрепить в тесте.`;
        kicker = "Круг завершён";
        finishIcon = "check-circle";
      } else {
        title = "Круг завершён.";
        text = `Выучено ${learned} из ${total}. Осталось ${remaining} — можно пройти их ещё раз.`;
        kicker = "Круг завершён";
        finishIcon = "repeat";
      }

      const nextMode = ["quiz", "reference"].find((key) => modeKeys.includes(key));
      const nextModeMeta = modes.find((mode) => mode.key === nextMode);
      const nextModeLabel =
        nextMode === "quiz"
          ? "Пройти тест"
          : nextModeMeta
          ? nextModeMeta.label
          : "Продолжить";
      const primaryMode = perfect ? nextMode : null;

      let actions = "";
      if (remaining > 0) {
        actions += `<button type="button" class="btn btn-primary btn-large" data-tt-action="cards-learn">Повторить оставшиеся (${remaining}) ${icon(
          "arrow-right"
        )}</button>`;
        if (nextMode) {
          actions += `<button type="button" class="btn btn-secondary btn-large" data-tt-mode="${nextMode}">Проверить себя в тесте</button>`;
        }
      } else {
        if (primaryMode) {
          actions += `<button type="button" class="btn btn-primary btn-large" data-tt-mode="${nextMode}">${escapeHtml(
            nextModeLabel
          )} ${icon("arrow-right")}</button>`;
        }
        actions += `<button type="button" class="btn btn-secondary btn-large" data-tt-action="cards-review">Повторить все</button>`;
      }

      const showConfetti = perfect && !empty;

      return `
        <div class="study-layout">
          <div class="study-main">
            <div class="study-meta">
              <div class="study-count">
                <span class="meta-label">${kicker}</span>
                <strong>${String(total).padStart(2, "0")} <span>${escapeHtml(
                  itemLabel
                )}</span></strong>
              </div>
            </div>
            <section class="completion-card${perfect ? " is-complete" : ""}" aria-label="${escapeHtml(
              title
            )}">
              ${showConfetti ? confettiMarkup() : ""}
              <div class="completion-icon">${icon(finishIcon)}</div>
              <p class="eyebrow">${kicker}</p>
              <h3 tabindex="-1">${escapeHtml(title)}</h3>
              <p>${escapeHtml(text)}</p>
              <div class="completion-stats" aria-label="Итоги">
                <div><strong>${learned}</strong><span>выучено</span></div>
                <div><strong>${remaining}</strong><span>осталось</span></div>
                <div><strong>${total}</strong><span>в блоке</span></div>
              </div>
              <div class="completion-actions">${actions}</div>
            </section>
          </div>
          ${cardsAsideMarkup()}
        </div>
      `;
    }

    function renderCardsPanel(options = {}) {
      const panel = getPanel("cards");
      if (!panel) return;
      if (!state.cards) startCardSession("learn");

      if (!state.cards.queue.length) {
        panel.innerHTML = cardsCompletionMarkup(true);
        if (options.focusHeading) {
          focusElement(panel.querySelector(".completion-card h3"));
        }
        return;
      }

      if (state.cards.finished) {
        panel.innerHTML = cardsCompletionMarkup(false);
        if (options.focusHeading) {
          focusElement(panel.querySelector(".completion-card h3"));
        }
        return;
      }

      const item = currentCardItem();
      panel.innerHTML = cardMarkup(item);
      if (options.focusCard) focusCard();
    }

    function handleCardsKnow() {
      if (!state.cards || state.cards.finished || !state.cards.flipped) return;
      const item = currentCardItem();
      if (!item) return;
      if (!state.known.has(item.id)) {
        state.known.add(item.id);
        persist();
        updateProgressUI();
      }
      advanceCard();
    }

    function handleCardsRepeat() {
      if (!state.cards || state.cards.finished || !state.cards.flipped) return;
      advanceCard();
    }

    function handleCardsShuffle() {
      if (!state.cards || state.cards.finished || !state.cards.queue.length) return;
      state.cards.queue = shuffle(state.cards.queue.slice(state.cards.index));
      state.cards.index = 0;
      state.cards.flipped = false;
      state.cards.finished = false;
      renderCardsPanel({ focusCard: true });
    }

    // ---------------------------------------------------------------------
    // Quiz
    // ---------------------------------------------------------------------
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

    function currentQuizQuestion() {
      return state.quiz.questions[state.quiz.index];
    }

    function startQuizRound() {
      if (!quizConfig) return;
      const bank = unitQuizzes();
      if (!bank.length) return;
      const questions = sample(bank, quizConfig.length || 10).map((question) => {
        const correctValue = question.options[question.correctIndex];
        const options = shuffle([...question.options]);
        return {
          ...question,
          options,
          correctIndex: options.indexOf(correctValue),
        };
      });
      state.quiz = {
        stage: "playing",
        questions,
        index: 0,
        correct: 0,
        wrong: [],
        selected: null,
        answered: false,
      };
      renderQuizPanel({ focusOption: true });
    }

    function answerQuiz(optionIndex) {
      if (!state.quiz || state.quiz.stage !== "playing" || state.quiz.answered) return;
      const question = currentQuizQuestion();
      if (!question || optionIndex < 0 || optionIndex >= question.options.length) return;
      state.quiz.answered = true;
      state.quiz.selected = optionIndex;
      const isCorrect = optionIndex === question.correctIndex;
      if (isCorrect) state.quiz.correct += 1;
      else state.quiz.wrong.push(question);
      renderQuizPanel({ focusNext: true });
    }

    function nextQuiz() {
      if (!state.quiz || state.quiz.stage !== "playing" || !state.quiz.answered) return;
      if (state.quiz.index + 1 < state.quiz.questions.length) {
        state.quiz.index += 1;
        state.quiz.answered = false;
        state.quiz.selected = null;
        renderQuizPanel({ focusOption: true });
        return;
      }

      state.quiz.stage = "result";
      const previousBest = state.quizBest[state.unit];
      if (typeof previousBest !== "number" || state.quiz.correct > previousBest) {
        state.quizBest[state.unit] = state.quiz.correct;
      }
      persist();
      renderQuizPanel({ focusHeading: true });
    }

    function startVisualMarkup(visual) {
      if (!visual) return "";
      return `
        <div class="practice-visual" data-kind="${visual.kind || "quiz"}" aria-hidden="true">
          <div>
            <span class="visual-kicker">${escapeHtml(visual.kicker || "")}</span>
            <strong class="visual-number">${escapeHtml(visual.number || "")}</strong>
            <span class="visual-caption">${visual.caption || ""}</span>
          </div>
          ${visual.extra || ""}
        </div>
      `;
    }

    function startScreenMarkup(part, startAction, best, length, unitLabel) {
      const start = part.start || {};
      const visual = start.visual || {};
      const hasBest = typeof best === "number";
      const chips = [unitLabel, ...(start.chips || [])].filter(Boolean);

      return `
        <div class="practice-start">
          <div class="practice-copy">
            <p class="eyebrow">${escapeHtml(start.kicker || "")}</p>
            <h3>${escapeHtml(start.title || "")}</h3>
            <p class="practice-lead">${start.lead || ""}</p>
            <div class="practice-chips">
              ${chips
                .map((chip) => `<span class="practice-chip">${icon("spark")} ${escapeHtml(chip)}</span>`)
                .join("")}
            </div>
            <div class="practice-best ${hasBest ? "" : "is-empty"}">
              ${icon(hasBest ? "check-circle" : "spark")}
              <span>${
                hasBest
                  ? `Лучший результат: <strong>${best} / ${length}</strong>`
                  : "Первый заход — пока без рекорда"
              }</span>
            </div>
            <div class="practice-actions">
              <button type="button" class="btn btn-primary btn-large" data-tt-action="${startAction}">
                ${escapeHtml(start.buttonLabel || "Начать")}
                ${icon("arrow-right")}
              </button>
              <span class="practice-note">${escapeHtml(start.note || "")}</span>
            </div>
          </div>
          ${startVisualMarkup(visual)}
        </div>
      `;
    }

    function quizStartMarkup() {
      return startScreenMarkup(
        quizConfig,
        "quiz-start",
        state.quizBest[state.unit],
        quizRoundLength(),
        hasUnits ? getUnitLabel() : ""
      );
    }

    function quizPlayingMarkup() {
      const quiz = state.quiz;
      const question = currentQuizQuestion();
      const total = quiz.questions.length;
      const number = quiz.index + 1;
      const answered = quiz.answered;
      const selected = quiz.selected;
      const isCorrectSelected =
        answered && selected !== null && selected >= 0
          ? selected === question.correctIndex
          : false;
      const correctOption = question.options[question.correctIndex];
      const progress = Math.round(((quiz.index + (answered ? 1 : 0)) / total) * 100);
      const nextLabel = number >= total ? "Показать результат" : "Следующий вопрос";

      const optionsHTML = question.options
        .map((option, index) => {
          const classes = ["quiz-option"];
          const isCorrect = answered && index === question.correctIndex;
          const isWrong = answered && selected === index && index !== question.correctIndex;
          if (isCorrect) classes.push("is-correct");
          if (isWrong) classes.push("is-wrong");
          if (answered && !isCorrect && !isWrong) classes.push("is-muted");
          const mark = isCorrect
            ? `<span class="option-mark">${icon("check")}</span>`
            : isWrong
            ? `<span class="option-mark">${icon("close")}</span>`
            : "";
          return `
            <button type="button" class="${classes.join(" ")}" data-tt-option="${index}" ${
            answered ? "disabled" : ""
          }>
              <span class="option-letter">${"ABCD"[index]}</span>
              <span class="option-text">${escapeHtml(option)}</span>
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
                  : `Правильный ответ: ${escapeHtml(correctOption)}`
              }</p>
              ${question.explanation ? `<p class="feedback-detail">${escapeHtml(question.explanation)}</p>` : ""}
            </div>
          </div>
        `
        : "";

      const actions = answered
        ? `
          <div class="quiz-actions">
            <p class="quiz-shortcut-note"><kbd>Enter</kbd> — дальше</p>
            <button type="button" class="btn btn-primary" data-tt-action="quiz-next">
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
              <span class="quiz-kicker">${escapeHtml(question.kicker || "Тест")}</span>
              <h3>${escapeHtml(quizConfig.playingTitle || "Выберите правильный вариант")}</h3>
            </div>
            <span class="quiz-counter">Вопрос ${number} из ${total}</span>
          </div>
          <div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>
          <div class="quiz-prompt tt-quiz-prompt">
            <div class="tt-question-prompt">${question.prompt}</div>
          </div>
          <div class="quiz-options" role="group" aria-label="Варианты ответа">${optionsHTML}</div>
          ${feedback}
          ${actions}
        </div>
      `;
    }

    function quizReviewMarkup() {
      if (!state.quiz.wrong.length) {
        return '<div class="wrong-empty">Ошибок нет — все ответы верны.</div>';
      }
      return `<div class="tt-review-list">${state.quiz.wrong
        .map(
          (question, index) => `
            <div class="tt-review-item">
              <span class="tt-review-num">${index + 1}</span>
              <div class="tt-review-body">
                <div class="tt-review-prompt">${question.prompt}</div>
                <div class="tt-review-answer">Верно: <strong>${escapeHtml(
                  question.options[question.correctIndex]
                )}</strong></div>
              </div>
            </div>
          `
        )
        .join("")}</div>`;
    }

    function quizResultMarkup() {
      const quiz = state.quiz;
      const total = quiz.questions.length;
      const score = quiz.correct;
      const copy = quizConfig.resultCopy(score, total);
      const ratio = total ? score / total : 0;
      const best = state.quizBest[state.unit];
      return resultMarkup({
        kind: "quiz",
        title: copy.title,
        text: copy.text,
        score,
        total,
        best,
        ratio,
        reviewHeading: "Разобрать ошибки",
        reviewNote: "Эти вопросы стоит повторить в карточках.",
        reviewHTML: quizReviewMarkup(),
        actions: `
          <button type="button" class="btn btn-primary btn-large" data-tt-action="quiz-start">
            Пройти ещё раз
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-tt-mode="cards">
            К карточкам
          </button>
        `,
      });
    }

    function renderQuizPanel(options = {}) {
      const panel = getPanel("quiz");
      if (!panel || !quizConfig) return;
      if (state.quiz.stage === "start") {
        panel.innerHTML = quizStartMarkup();
        if (options.focusStart) focusElement(panel.querySelector('[data-tt-action="quiz-start"]'));
        return;
      }
      if (state.quiz.stage === "playing") {
        panel.innerHTML = quizPlayingMarkup();
        if (options.focusOption) focusElement(panel.querySelector("[data-tt-option]"));
        if (options.focusNext) focusElement(panel.querySelector('[data-tt-action="quiz-next"]'));
        return;
      }
      panel.innerHTML = quizResultMarkup();
      if (options.focusHeading) focusElement(panel.querySelector("h3"));
    }

    // ---------------------------------------------------------------------
    // Writing
    // ---------------------------------------------------------------------
    function resetWriting() {
      state.writing = {
        stage: "start",
        queue: [],
        index: 0,
        correct: 0,
        wrong: [],
        checked: false,
        isCorrect: false,
        revealed: false,
        input: "",
      };
    }

    function currentWritingItem() {
      if (!state.writing || !state.writing.queue.length) return null;
      return state.writing.queue[state.writing.index];
    }

    function startWritingRound() {
      if (!writingConfig) return;
      const bank = unitWritings();
      if (!bank.length) return;
      state.writing = {
        stage: "playing",
        queue: sample(bank, writingConfig.length || 10),
        index: 0,
        correct: 0,
        wrong: [],
        checked: false,
        isCorrect: false,
        revealed: false,
        input: "",
      };
      renderWritingPanel({ focusInput: true });
    }

    function writingStartMarkup() {
      return startScreenMarkup(
        writingConfig,
        "write-start",
        state.writeBest[state.unit],
        writingRoundLength(),
        hasUnits ? getUnitLabel() : ""
      );
    }

    function writingPlayingMarkup() {
      const writing = state.writing;
      const item = currentWritingItem();
      const total = writing.queue.length;
      const number = writing.index + 1;
      const checked = writing.checked;
      const progress = Math.round(((writing.index + (checked ? 1 : 0)) / total) * 100);
      const nextLabel = number >= total ? "Показать результат" : "Следующее задание";
      const inputId = `${id}-write-answer`;

      const mark = checked
        ? `<span class="field-mark is-visible ${writing.isCorrect ? "is-correct" : "is-wrong"}">${icon(
            writing.isCorrect ? "check" : "close"
          )}</span>`
        : `<span class="field-mark"></span>`;

      const feedback = checked
        ? `
          <div class="feedback writing-feedback ${writing.isCorrect ? "is-correct" : "is-wrong"}" role="status">
            <span class="feedback-icon">${icon(writing.isCorrect ? "check" : "close")}</span>
            <div>
              <p class="feedback-title">${
                writing.isCorrect
                  ? "Верно!"
                  : `Правильный ответ: ${escapeHtml(item.answerDisplay)}`
              }</p>
              ${item.explanation ? `<p class="feedback-detail">${escapeHtml(item.explanation)}</p>` : ""}
            </div>
          </div>
        `
        : "";

      const actions = checked
        ? `
          <div class="writing-form-actions">
            <span class="writing-hint"><kbd>Enter</kbd> — дальше</span>
            <button type="button" class="btn btn-primary" data-tt-action="write-next">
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
            <button type="button" class="btn btn-quiet" data-tt-action="write-reveal">Не помню</button>
            <span class="writing-hint"><kbd>Enter</kbd> — проверить</span>
          </div>
        `;

      return `
        <div class="quiz-shell">
          <div class="quiz-top">
            <div>
              <span class="quiz-kicker">${escapeHtml(writingConfig.kicker || "Письменная практика")}</span>
              <h3>${escapeHtml(writingConfig.playingTitle || "Впишите ответ")}</h3>
            </div>
            <span class="quiz-counter">Задание ${number} из ${total}</span>
          </div>
          <div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>
          <form class="tt-writing-form" data-tt-writing-form novalidate>
            <div class="quiz-prompt tt-writing-prompt">
              <div class="tt-question-prompt">${item.prompt}</div>
            </div>
            <div class="tt-answer-row">
              <div class="field tt-write-field">
                <label for="${inputId}">${escapeHtml(writingConfig.answerLabel || "Ответ")}</label>
                <div class="field-input-wrap">
                  <input
                    id="${inputId}"
                    type="text"
                    value="${escapeHtml(writing.input)}"
                    placeholder="${escapeHtml(writingConfig.placeholder || "Впишите ответ")}"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    data-tt-writing-input
                    ${checked ? "disabled" : ""}
                    class="${checked ? (writing.isCorrect ? "is-correct" : "is-wrong") : ""}"
                  >
                  ${mark}
                </div>
                <p class="tt-write-error" hidden>Впишите ответ.</p>
              </div>
            </div>
            ${feedback}
            ${actions}
          </form>
        </div>
      `;
    }

    function writingReviewMarkup() {
      if (!state.writing.wrong.length) {
        return '<div class="wrong-empty">Ошибок нет — все ответы верны.</div>';
      }
      return `<div class="tt-review-list">${state.writing.wrong
        .map(
          (item, index) => `
            <div class="tt-review-item">
              <span class="tt-review-num">${index + 1}</span>
              <div class="tt-review-body">
                <div class="tt-review-prompt">${item.prompt}</div>
                <div class="tt-review-answer">Верно: <strong>${escapeHtml(
                  item.answerDisplay
                )}</strong></div>
              </div>
            </div>
          `
        )
        .join("")}</div>`;
    }

    function writingResultMarkup() {
      const writing = state.writing;
      const total = writing.queue.length;
      const score = writing.correct;
      const copy = writingConfig.resultCopy(score, total);
      const ratio = total ? score / total : 0;
      const best = state.writeBest[state.unit];
      return resultMarkup({
        kind: "write",
        title: copy.title,
        text: copy.text,
        score,
        total,
        best,
        ratio,
        reviewHeading: "Разобрать ошибки",
        reviewNote: "Эти задания стоит повторить в карточках.",
        reviewHTML: writingReviewMarkup(),
        actions: `
          <button type="button" class="btn btn-primary btn-large" data-tt-action="write-start">
            Написать ещё раз
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-tt-mode="cards">
            К карточкам
          </button>
        `,
      });
    }

    function renderWritingPanel(options = {}) {
      const panel = getPanel("write");
      if (!panel || !writingConfig) return;
      if (state.writing.stage === "start") {
        panel.innerHTML = writingStartMarkup();
        if (options.focusStart) focusElement(panel.querySelector('[data-tt-action="write-start"]'));
        return;
      }
      if (state.writing.stage === "playing") {
        panel.innerHTML = writingPlayingMarkup();
        if (options.focusInput) focusElement(query('[data-tt-writing-input]', panel));
        if (options.focusNext) focusElement(panel.querySelector('[data-tt-action="write-next"]'));
        if (options.focusStart) focusElement(panel.querySelector('[data-tt-action="write-start"]'));
        return;
      }
      panel.innerHTML = writingResultMarkup();
      if (options.focusHeading) focusElement(panel.querySelector("h3"));
    }

    function checkWriting(revealed = false) {
      if (!writingConfig || !state.writing || state.writing.stage !== "playing" || state.writing.checked) {
        return;
      }
      const item = currentWritingItem();
      if (!item) return;

      if (!revealed) {
        const input = query('[data-tt-writing-input]', getPanel("write"));
        const value = input ? input.value : state.writing.input;
        state.writing.input = value;
        if (!value.trim()) {
          if (input) {
            const error = input.closest(".field")?.querySelector(".tt-write-error");
            if (error) error.hidden = false;
            focusElement(input);
          }
          return;
        }
        const normalized = normalizeAnswer(value);
        state.writing.isCorrect = item.accepted.some(
          (answer) => normalizeAnswer(answer) === normalized
        );
        state.writing.revealed = false;
      } else {
        state.writing.isCorrect = false;
        state.writing.revealed = true;
      }

      state.writing.checked = true;
      if (state.writing.isCorrect) state.writing.correct += 1;
      else state.writing.wrong.push(item);

      renderWritingPanel({ focusNext: true });
    }

    function nextWriting() {
      if (!state.writing || state.writing.stage !== "playing" || !state.writing.checked) return;
      if (state.writing.index + 1 < state.writing.queue.length) {
        state.writing.index += 1;
        state.writing.checked = false;
        state.writing.isCorrect = false;
        state.writing.revealed = false;
        state.writing.input = "";
        renderWritingPanel({ focusInput: true });
        return;
      }

      state.writing.stage = "result";
      const previousBest = state.writeBest[state.unit];
      if (typeof previousBest !== "number" || state.writing.correct > previousBest) {
        state.writeBest[state.unit] = state.writing.correct;
      }
      persist();
      renderWritingPanel({ focusHeading: true });
    }

    // ---------------------------------------------------------------------
    // Shared result screen
    // ---------------------------------------------------------------------
    function resultMarkup({
      kind,
      title,
      text,
      score,
      total,
      best,
      ratio,
      eyebrow,
      reviewHeading,
      reviewNote,
      reviewHTML,
      actions,
    }) {
      return `
        <section class="result-shell" aria-labelledby="${id}-${kind}-result-title">
          ${ratio >= 0.8 ? confettiMarkup(24) : ""}
          <div class="result-head">
            <div class="result-score" aria-hidden="true">
              <strong>${score}</strong>
              <span>из ${total}</span>
            </div>
            <div class="result-copy">
              <p class="eyebrow">${escapeHtml(
                eyebrow || (kind === "quiz" ? "Результат теста" : "Результат письма")
              )}</p>
              <h3 id="${id}-${kind}-result-title" tabindex="-1">${escapeHtml(title)}</h3>
              <p>${escapeHtml(text)}</p>
              ${
                typeof best === "number"
                  ? `<div class="result-best">
                      ${icon("check-circle")}
                      <span>Лучший результат: ${best} / ${total}</span>
                    </div>`
                  : ""
              }
            </div>
          </div>
          <div class="result-wrong">
            <h4>${escapeHtml(reviewHeading)}</h4>
            <p class="result-wrong-note">${escapeHtml(reviewNote)}</p>
            ${reviewHTML}
          </div>
          <div class="result-actions">${actions}</div>
        </section>
      `;
    }

    // ---------------------------------------------------------------------
    // Lexis: translation, gap-fill and definition matching
    // ---------------------------------------------------------------------
    function resetLexis() {
      state.lexis = { task: null, translation: null, gap: null, match: null };
    }

    function lexisTranslationItems() {
      if (!lexisConfig || !lexisConfig.translation) return [];
      const items = Array.isArray(lexisConfig.translation.items)
        ? lexisConfig.translation.items
        : [];
      return hasUnits && state.unit !== "all"
        ? items.filter((item) => item.unit === state.unit)
        : items;
    }

    function lexisGapItems() {
      if (!lexisConfig || !lexisConfig.gap) return [];
      const bank = Array.isArray(lexisConfig.gap.bank) ? lexisConfig.gap.bank : [];
      return hasUnits && state.unit !== "all"
        ? bank.filter((item) => item.unit === state.unit)
        : bank;
    }

    function lexisMatchItems() {
      if (!lexisConfig || !lexisConfig.match) return [];
      const items = Array.isArray(lexisConfig.match.items)
        ? lexisConfig.match.items
        : [];
      return hasUnits && state.unit !== "all"
        ? items.filter((item) => item.unit === state.unit)
        : items;
    }

    function lexisTranslationGroupMap() {
      const result = new Map();
      const groups =
        (lexisConfig &&
          lexisConfig.translation &&
          Array.isArray(lexisConfig.translation.groups) &&
          lexisConfig.translation.groups) ||
        [];
      groups.forEach((group) => {
        const ids = new Set(group);
        for (const id of group) result.set(id, ids);
      });
      return result;
    }

    function lexisTranslationDistractors(card, pool, groupMap) {
      const group = groupMap.get(card.id);
      const strong = [];
      const all = [];
      for (const candidate of pool) {
        if (!candidate.answer2 || candidate.id === card.id) continue;
        if (candidate.answer2 === card.answer2) continue;
        all.push(candidate.answer2);
        if (!group || !group.has(candidate.id)) strong.push(candidate.answer2);
      }
      const unique = (values) => [...new Set(values)];
      let picks = sample(unique(strong), 3);
      if (picks.length < 3) picks = sample(unique(all), 3);
      return picks;
    }

    function makeLexisTranslationQuestion(card, pool, groupMap) {
      const distractors = lexisTranslationDistractors(card, pool, groupMap);
      const options = shuffle([card.answer2, ...distractors]);
      return {
        id: card.id,
        front: card.front,
        answer: card.answer,
        tag: card.tag,
        correctAnswer: card.answer2,
        options,
        correctIndex: options.indexOf(card.answer2),
        answered: false,
        selected: null,
      };
    }

    function startLexisTranslation() {
      if (!lexisConfig || !lexisConfig.translation) return;
      const pool = lexisTranslationItems();
      if (!pool.length) return;
      const groupMap = lexisTranslationGroupMap();
      const length = Math.min(lexisConfig.translation.length || 10, pool.length);
      const questions = sample(pool, length).map((card) =>
        makeLexisTranslationQuestion(card, pool, groupMap)
      );
      state.lexis = {
        task: "translation",
        translation: {
          stage: "playing",
          questions,
          index: 0,
          correct: 0,
          wrong: [],
        },
        gap: null,
        match: null,
      };
      renderLexisPanel({ focusOption: true });
    }

    function currentLexisTranslationQuestion() {
      if (!state.lexis || !state.lexis.translation) return null;
      return state.lexis.translation.questions[state.lexis.translation.index] || null;
    }

    function answerLexisTranslation(optionIndex) {
      const translation = state.lexis && state.lexis.translation;
      if (!translation || translation.stage !== "playing") return;
      const question = currentLexisTranslationQuestion();
      if (!question || question.answered) return;
      if (optionIndex < 0 || optionIndex >= question.options.length) return;
      question.answered = true;
      question.selected = optionIndex;
      if (optionIndex === question.correctIndex) translation.correct += 1;
      else translation.wrong.push(question);
      renderLexisPanel({ focusNext: true });
    }

    function nextLexisTranslation() {
      const translation = state.lexis && state.lexis.translation;
      if (!translation || translation.stage !== "playing") return;
      const question = currentLexisTranslationQuestion();
      if (!question || !question.answered) return;
      if (translation.index + 1 < translation.questions.length) {
        translation.index += 1;
        renderLexisPanel({ focusOption: true });
        return;
      }
      translation.stage = "result";
      renderLexisPanel({ focusHeading: true });
    }

    function lexisTranslationReviewMarkup() {
      const wrong = state.lexis.translation.wrong;
      if (!wrong.length) return '<div class="wrong-empty">Ошибок нет — все переводы верны.</div>';
      return `<div class="tt-review-list">${wrong
        .map(
          (question, index) => `
            <div class="tt-review-item">
              <span class="tt-review-num">${index + 1}</span>
              <div class="tt-review-body">
                <div class="tt-review-prompt">${escapeHtml(question.front)}</div>
                <div class="tt-review-answer">Верно: <strong>${escapeHtml(
                  question.correctAnswer
                )}</strong></div>
              </div>
            </div>
          `
        )
        .join("")}</div>`;
    }

    function lexisResultCopy(task, score, total) {
      const ratio = total ? score / total : 0;
      const plural = task === "translation" ? "переводов" : "пропусков";
      const title =
        score === total
          ? "Идеально."
          : ratio >= 0.8
            ? "Почти идеально."
            : ratio >= 0.6
              ? "Хорошая работа."
              : "Есть над чем поработать.";
      return {
        title,
        text: `Верно ${score} из ${total} ${plural}. ${
          score === total
            ? "Все задания выполнены без ошибок."
            : "Разберите ошибки и попробуйте ещё раз."
        }`,
      };
    }

    function lexisTranslationResultMarkup() {
      const translation = state.lexis.translation;
      const total = translation.questions.length;
      const copy = lexisResultCopy("translation", translation.correct, total);
      return resultMarkup({
        kind: "lexis-translation",
        eyebrow: "Лексика · перевод",
        title: copy.title,
        text: copy.text,
        score: translation.correct,
        total,
        best: undefined,
        ratio: total ? translation.correct / total : 0,
        reviewHeading: "Разобрать ошибки",
        reviewNote: "Эти слова стоит повторить в карточках.",
        reviewHTML: lexisTranslationReviewMarkup(),
        actions: `
          <button type="button" class="btn btn-primary btn-large" data-tt-action="lexis-translate">
            Ещё раз
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-tt-action="lexis-hub">
            К заданиям
          </button>
        `,
      });
    }

    function lexisTranslationMarkup() {
      const translation = state.lexis.translation;
      const question = currentLexisTranslationQuestion();
      if (!question) return lexisHubMarkup();
      const total = translation.questions.length;
      const number = translation.index + 1;
      const answered = question.answered;
      const selected = question.selected;
      const isCorrect = answered && selected === question.correctIndex;
      const correctOption = question.options[question.correctIndex];
      const progress = Math.round(((translation.index + (answered ? 1 : 0)) / total) * 100);
      const nextLabel = number >= total ? "Показать результат" : "Следующий вопрос";

      const optionsHTML = question.options
        .map((option, index) => {
          const classes = ["quiz-option"];
          const isCorrectOption = answered && index === question.correctIndex;
          const isWrongOption = answered && selected === index && index !== question.correctIndex;
          if (isCorrectOption) classes.push("is-correct");
          if (isWrongOption) classes.push("is-wrong");
          if (answered && !isCorrectOption && !isWrongOption) classes.push("is-muted");
          const mark = isCorrectOption
            ? `<span class="option-mark">${icon("check")}</span>`
            : isWrongOption
              ? `<span class="option-mark">${icon("close")}</span>`
              : "";
          return `
            <button type="button" class="${classes.join(" ")}" data-tt-lexis-option="${index}" ${
              answered ? "disabled" : ""
            }>
              <span class="option-letter">${"ABCD"[index]}</span>
              <span class="option-text">${escapeHtml(option)}</span>
              ${mark}
            </button>
          `;
        })
        .join("");

      const feedback = answered
        ? `
          <div class="feedback ${isCorrect ? "is-correct" : "is-wrong"}" role="status">
            <span class="feedback-icon">${icon(isCorrect ? "check" : "close")}</span>
            <div>
              <p class="feedback-title">${
                isCorrect ? "Верно!" : `Правильный ответ: ${escapeHtml(correctOption)}`
              }</p>
              ${
                question.answer
                  ? `<p class="feedback-detail">${escapeHtml(question.front)} — ${escapeHtml(
                      question.answer
                    )}</p>`
                  : ""
              }
            </div>
          </div>
        `
        : "";

      const actions = answered
        ? `
          <div class="quiz-actions">
            <p class="quiz-shortcut-note"><kbd>Enter</kbd> — дальше</p>
            <button type="button" class="btn btn-primary" data-tt-action="lexis-translate-next">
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
        <div class="lexis-shell">
          ${lexisBackMarkup()}
          <div class="quiz-top">
            <div>
              <span class="quiz-kicker">Лексика · перевод${question.tag ? ` · ${escapeHtml(question.tag)}` : ""}</span>
              <h3>Выберите правильный перевод</h3>
            </div>
            <span class="quiz-counter">Вопрос ${number} из ${total}</span>
          </div>
          <div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>
          <div class="quiz-prompt tt-quiz-prompt lexis-translation-prompt">
            <span class="quiz-prompt-label">Английское слово</span>
            <div class="lexis-word ${wordClass(question.front)}" lang="en">${escapeHtml(question.front)}</div>
          </div>
          <div class="quiz-options" role="group" aria-label="Варианты перевода">${optionsHTML}</div>
          ${feedback}
          ${actions}
        </div>
      `;
    }

    function currentLexisGapItem() {
      if (!state.lexis || !state.lexis.gap) return null;
      return state.lexis.gap.queue[state.lexis.gap.index] || null;
    }

    function startLexisGap() {
      if (!lexisConfig || !lexisConfig.gap) return;
      const bank = lexisGapItems();
      if (!bank.length) return;
      const length = Math.min(lexisConfig.gap.length || 10, bank.length);
      state.lexis = {
        task: "gap",
        translation: null,
        gap: {
          stage: "playing",
          queue: sample(bank, length),
          index: 0,
          correct: 0,
          wrong: [],
          checked: false,
          isCorrect: false,
          revealed: false,
          input: "",
        },
        match: null,
      };
      renderLexisPanel({ focusInput: true });
    }

    function checkLexisGap(revealed = false) {
      const gapState = state.lexis && state.lexis.gap;
      if (!gapState || gapState.stage !== "playing" || gapState.checked) return;
      const item = currentLexisGapItem();
      if (!item) return;

      if (!revealed) {
        const input = query("[data-tt-lexis-gap-input]", getPanel("lexis"));
        const value = input ? input.value : gapState.input;
        gapState.input = value;
        if (!value.trim()) {
          if (input) {
            const error = input.closest(".field")?.querySelector(".tt-write-error");
            if (error) error.hidden = false;
            focusElement(input);
          }
          return;
        }
        const normalized = normalizeAnswer(value);
        gapState.isCorrect = item.accepted.some(
          (answer) => normalizeAnswer(answer) === normalized
        );
        gapState.revealed = false;
      } else {
        gapState.isCorrect = false;
        gapState.revealed = true;
      }

      gapState.checked = true;
      if (gapState.isCorrect) gapState.correct += 1;
      else gapState.wrong.push(item);
      renderLexisPanel({ focusNext: true });
    }

    function nextLexisGap() {
      const gapState = state.lexis && state.lexis.gap;
      if (!gapState || gapState.stage !== "playing" || !gapState.checked) return;
      if (gapState.index + 1 < gapState.queue.length) {
        gapState.index += 1;
        gapState.checked = false;
        gapState.isCorrect = false;
        gapState.revealed = false;
        gapState.input = "";
        renderLexisPanel({ focusInput: true });
        return;
      }
      gapState.stage = "result";
      renderLexisPanel({ focusHeading: true });
    }

    function lexisGapReviewMarkup() {
      const wrong = state.lexis.gap.wrong;
      if (!wrong.length) return '<div class="wrong-empty">Ошибок нет — все слова на месте.</div>';
      return `<div class="tt-review-list">${wrong
        .map(
          (item, index) => `
            <div class="tt-review-item">
              <span class="tt-review-num">${index + 1}</span>
              <div class="tt-review-body">
                <div class="tt-review-prompt">${item.prompt}</div>
                <div class="tt-review-answer">Верно: <strong>${escapeHtml(
                  item.answerDisplay
                )}</strong></div>
              </div>
            </div>
          `
        )
        .join("")}</div>`;
    }

    function lexisGapResultMarkup() {
      const gapState = state.lexis.gap;
      const total = gapState.queue.length;
      const copy = lexisResultCopy("gap", gapState.correct, total);
      return resultMarkup({
        kind: "lexis-gap",
        eyebrow: "Лексика · пропуски",
        title: copy.title,
        text: copy.text,
        score: gapState.correct,
        total,
        best: undefined,
        ratio: total ? gapState.correct / total : 0,
        reviewHeading: "Разобрать ошибки",
        reviewNote: "Эти предложения стоит повторить в карточках.",
        reviewHTML: lexisGapReviewMarkup(),
        actions: `
          <button type="button" class="btn btn-primary btn-large" data-tt-action="lexis-gap">
            Ещё раз
            ${icon("repeat")}
          </button>
          <button type="button" class="btn btn-secondary btn-large" data-tt-action="lexis-hub">
            К заданиям
          </button>
        `,
      });
    }

    function lexisGapMarkup() {
      const gapState = state.lexis.gap;
      const item = currentLexisGapItem();
      if (!item) return lexisHubMarkup();
      const total = gapState.queue.length;
      const number = gapState.index + 1;
      const checked = gapState.checked;
      const progress = Math.round(((gapState.index + (checked ? 1 : 0)) / total) * 100);
      const nextLabel = number >= total ? "Показать результат" : "Следующее задание";
      const inputId = `${id}-lexis-gap-answer`;

      const mark = checked
        ? `<span class="field-mark is-visible ${gapState.isCorrect ? "is-correct" : "is-wrong"}">${icon(
            gapState.isCorrect ? "check" : "close"
          )}</span>`
        : `<span class="field-mark"></span>`;

      const feedback = checked
        ? `
          <div class="feedback writing-feedback ${gapState.isCorrect ? "is-correct" : "is-wrong"}" role="status">
            <span class="feedback-icon">${icon(gapState.isCorrect ? "check" : "close")}</span>
            <div>
              <p class="feedback-title">${
                gapState.isCorrect
                  ? "Верно!"
                  : `Правильный ответ: ${escapeHtml(item.answerDisplay)}`
              }</p>
              ${item.explanation ? `<p class="feedback-detail">${escapeHtml(item.explanation)}</p>` : ""}
            </div>
          </div>
        `
        : "";

      const actions = checked
        ? `
          <div class="writing-form-actions">
            <span class="writing-hint"><kbd>Enter</kbd> — дальше</span>
            <button type="button" class="btn btn-primary" data-tt-action="lexis-gap-next">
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
            <button type="button" class="btn btn-quiet" data-tt-action="lexis-gap-reveal">Не помню</button>
            <span class="writing-hint"><kbd>Enter</kbd> — проверить</span>
          </div>
        `;

      return `
        <div class="lexis-shell">
          ${lexisBackMarkup()}
          <div class="quiz-top">
            <div>
              <span class="quiz-kicker">Лексика · пропуски</span>
              <h3>Вставьте правильное слово</h3>
            </div>
            <span class="quiz-counter">Задание ${number} из ${total}</span>
          </div>
          <div class="quiz-progress" aria-hidden="true"><span style="width:${progress}%"></span></div>
          <form class="tt-writing-form" data-tt-lexis-gap-form novalidate>
            <div class="quiz-prompt tt-writing-prompt">
              <div class="tt-question-prompt">${item.prompt}</div>
            </div>
            <div class="tt-answer-row">
              <div class="field tt-write-field">
                <label for="${inputId}">Слово</label>
                <div class="field-input-wrap">
                  <input
                    id="${inputId}"
                    type="text"
                    value="${escapeHtml(gapState.input)}"
                    placeholder="Впишите слово"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    data-tt-lexis-gap-input
                    ${checked ? "disabled" : ""}
                    class="${checked ? (gapState.isCorrect ? "is-correct" : "is-wrong") : ""}"
                  >
                  ${mark}
                </div>
                <p class="tt-write-error" hidden>Впишите слово.</p>
              </div>
            </div>
            ${feedback}
            ${actions}
          </form>
        </div>
      `;
    }

    function currentLexisMatch() {
      return (state.lexis && state.lexis.match) || null;
    }

    function startLexisMatch() {
      if (!lexisConfig || !lexisConfig.match) return;
      const pool = lexisMatchItems();
      if (!pool.length) return;
      const pairCount = Math.min(lexisConfig.match.pairs || 5, pool.length);
      const chosen = sample(pool, pairCount);
      state.lexis = {
        task: "match",
        translation: null,
        gap: null,
        match: {
          stage: "playing",
          pairs: chosen.map((card) => ({
            id: card.id,
            word: card.front,
            definition: card.answer,
            matched: false,
          })),
          wordOrder: shuffle(chosen.map((_, index) => index)),
          definitionOrder: shuffle(chosen.map((_, index) => index)),
          selectedWord: null,
          selectedDefinition: null,
          lastWrong: null,
          mistakes: 0,
          matchedCount: 0,
        },
      };
      renderLexisPanel({ focusMatch: true });
    }

    function resolveLexisMatch() {
      const match = currentLexisMatch();
      if (!match || match.stage !== "playing") return;
      if (match.selectedWord === null || match.selectedDefinition === null) return;
      const wordIndex = match.selectedWord;
      const definitionIndex = match.selectedDefinition;
      if (wordIndex === definitionIndex) {
        match.pairs[wordIndex].matched = true;
        match.matchedCount += 1;
        match.selectedWord = null;
        match.selectedDefinition = null;
        match.lastWrong = null;
        if (match.matchedCount >= match.pairs.length) {
          match.stage = "result";
          renderLexisPanel({ focusHeading: true });
          return;
        }
        renderLexisPanel({ focusMatch: true });
      } else {
        match.mistakes += 1;
        match.lastWrong = { word: wordIndex, definition: definitionIndex };
        match.selectedWord = null;
        match.selectedDefinition = null;
        renderLexisPanel({ focusMatch: true });
      }
    }

    function selectLexisMatchWord(index) {
      const match = currentLexisMatch();
      if (!match || match.stage !== "playing") return;
      const pair = match.pairs[index];
      if (!pair || pair.matched) return;
      match.lastWrong = null;
      match.selectedWord = match.selectedWord === index ? null : index;
      if (match.selectedWord !== null && match.selectedDefinition !== null) {
        resolveLexisMatch();
        return;
      }
      renderLexisPanel({ focusMatch: true });
    }

    function selectLexisMatchDefinition(index) {
      const match = currentLexisMatch();
      if (!match || match.stage !== "playing") return;
      const pair = match.pairs[index];
      if (!pair || pair.matched) return;
      match.lastWrong = null;
      match.selectedDefinition = match.selectedDefinition === index ? null : index;
      if (match.selectedWord !== null && match.selectedDefinition !== null) {
        resolveLexisMatch();
        return;
      }
      renderLexisPanel({ focusMatch: true });
    }

    function lexisMatchResultMarkup() {
      const match = currentLexisMatch();
      const total = match.pairs.length;
      const errors = match.mistakes;
      const title = errors === 0 ? "Идеально. Все пары найдены." : "Все пары найдены.";
      const text =
        errors === 0
          ? `Вы сопоставили все ${total} ${pluralizeRu(total, ["пару", "пары", "пар"])} без ошибок.`
          : `Вы сопоставили все ${total} ${pluralizeRu(total, ["пару", "пары", "пар"])}. Ошибок: ${errors}.`;

      return `
        <section class="result-shell" aria-labelledby="${id}-lexis-match-result-title">
          <div class="result-head">
            <div class="result-score" aria-hidden="true">
              <strong>${total}</strong>
              <span>пар</span>
            </div>
            <div class="result-copy">
              <p class="eyebrow">Лексика · определения</p>
              <h3 id="${id}-lexis-match-result-title" tabindex="-1">${escapeHtml(title)}</h3>
              <p>${escapeHtml(text)}</p>
            </div>
          </div>
          <div class="result-actions">
            <button type="button" class="btn btn-primary btn-large" data-tt-action="lexis-match">
              Ещё набор
              ${icon("repeat")}
            </button>
            <button type="button" class="btn btn-secondary btn-large" data-tt-action="lexis-hub">
              К заданиям
            </button>
          </div>
        </section>
      `;
    }

    function lexisMatchItemClasses(options) {
      const classes = ["lexis-match-item"];
      if (options.selected) classes.push("is-selected");
      if (options.matched) classes.push("is-matched");
      if (options.wrong) classes.push("is-wrong");
      return classes.join(" ");
    }

    function lexisMatchMarkup() {
      const match = currentLexisMatch();
      if (!match) return lexisHubMarkup();
      if (match.stage === "result") return lexisMatchResultMarkup();
      const total = match.pairs.length;
      const words = match.wordOrder
        .map((pairIndex) => {
          const pair = match.pairs[pairIndex];
          return `
            <button
              type="button"
              class="${lexisMatchItemClasses({
                selected: match.selectedWord === pairIndex,
                matched: pair.matched,
                wrong: match.lastWrong && match.lastWrong.word === pairIndex,
              })}"
              data-tt-match-word="${pairIndex}"
              aria-pressed="${match.selectedWord === pairIndex}"
              ${pair.matched ? "disabled" : ""}
            >
              <span class="lexis-match-text" lang="en">${escapeHtml(pair.word)}</span>
              ${pair.matched ? `<span class="lexis-match-mark">${icon("check")}</span>` : ""}
            </button>
          `;
        })
        .join("");
      const definitions = match.definitionOrder
        .map((pairIndex) => {
          const pair = match.pairs[pairIndex];
          return `
            <button
              type="button"
              class="${lexisMatchItemClasses({
                selected: match.selectedDefinition === pairIndex,
                matched: pair.matched,
                wrong: match.lastWrong && match.lastWrong.definition === pairIndex,
              })}"
              data-tt-match-def="${pairIndex}"
              aria-pressed="${match.selectedDefinition === pairIndex}"
              ${pair.matched ? "disabled" : ""}
            >
              <span class="lexis-match-text" lang="en">${escapeHtml(pair.definition)}</span>
              ${pair.matched ? `<span class="lexis-match-mark">${icon("check")}</span>` : ""}
            </button>
          `;
        })
        .join("");

      const status = match.lastWrong
        ? `<div class="feedback is-wrong lexis-match-status" role="status">
            <span class="feedback-icon">${icon("close")}</span>
            <div>
              <p class="feedback-title">Не совпало.</p>
              <p class="feedback-detail">Попробуйте подобрать другое определение. Ошибок: ${match.mistakes}.</p>
            </div>
          </div>`
        : `<p class="lexis-match-help" role="status">${
            match.selectedWord !== null
              ? "Теперь выберите подходящее определение."
              : match.selectedDefinition !== null
                ? "Теперь выберите подходящее слово."
                : "Нажмите на слово, затем на его определение."
          }</p>`;

      return `
        <div class="lexis-shell">
          ${lexisBackMarkup()}
          <div class="quiz-top">
            <div>
              <span class="quiz-kicker">Лексика · определения</span>
              <h3>Сопоставьте слово с определением</h3>
            </div>
            <div class="endless-stats" aria-live="polite">
              <span class="quiz-counter">Найдено: ${match.matchedCount} / ${total}</span>
              <span class="quiz-counter">Ошибок: ${match.mistakes}</span>
            </div>
          </div>
          <p class="lexis-match-intro">Соедините английское слово с его значением. Сначала выберите слово, затем определение.</p>
          <div class="lexis-match-grid">
            <div class="lexis-match-column">
              <h4>Слова</h4>
              <div class="lexis-match-list" role="group" aria-label="Слова">${words}</div>
            </div>
            <div class="lexis-match-column">
              <h4>Определения</h4>
              <div class="lexis-match-list" role="group" aria-label="Определения">${definitions}</div>
            </div>
          </div>
          ${status}
        </div>
      `;
    }

    function lexisBackMarkup() {
      return `
        <div class="lexis-back-row">
          <button type="button" class="text-button" data-tt-action="lexis-hub">
            ${icon("arrow-left")}
            К заданиям
          </button>
        </div>
      `;
    }

    function lexisHubMarkup() {
      if (!lexisConfig) return "";
      const hub = lexisConfig.hub || {};
      const unitLabel = hasUnits ? getUnitLabel() : "";
      const translationTotal = Math.min(
        (lexisConfig.translation && lexisConfig.translation.length) || 10,
        lexisTranslationItems().length
      );
      const gapTotal = Math.min(
        (lexisConfig.gap && lexisConfig.gap.length) || 10,
        lexisGapItems().length
      );
      const matchTotal = Math.min(
        (lexisConfig.match && lexisConfig.match.pairs) || 5,
        lexisMatchItems().length
      );
      const tasks = [
        {
          action: "lexis-translate",
          icon: "search",
          label: "Перевод",
          description: "Выберите правильный русский перевод английского слова.",
          meta: `${translationTotal} ${pluralizeRu(translationTotal, ["вопрос", "вопроса", "вопросов"])}`,
        },
        {
          action: "lexis-gap",
          icon: "pencil",
          label: "Пропуски",
          description: "Вставьте подходящее слово в академическое предложение.",
          meta: `${gapTotal} ${pluralizeRu(gapTotal, ["предложение", "предложения", "предложений"])}`,
        },
        {
          action: "lexis-match",
          icon: "triple",
          label: "Определения",
          description: "Соедините английские слова с их определениями.",
          meta: `${matchTotal} ${pluralizeRu(matchTotal, ["пара", "пары", "пар"])}`,
        },
      ];

      return `
        <div class="lexis-hub">
          <div class="quiz-top">
            <div>
              <span class="quiz-kicker">${escapeHtml(hub.kicker || "Лексика · тренировка")}</span>
              <h3 id="${id}-lexis-hub-title" tabindex="-1">${escapeHtml(
                hub.title || "Три способа проверить слова."
              )}</h3>
            </div>
            <span class="quiz-counter">${escapeHtml(unitLabel)}</span>
          </div>
          <p class="lexis-hub-lead">${escapeHtml(
            hub.lead ||
              "Выберите формат: перевод, пропуск слова в предложении или сопоставление с английским определением."
          )}</p>
          <div class="lexis-task-grid">
            ${tasks
              .map(
                (task, index) => `
                  <article class="lexis-task-card">
                    <span class="lexis-task-icon">${icon(task.icon)}</span>
                    <p class="eyebrow">Задание ${index + 1}</p>
                    <h4>${escapeHtml(task.label)}</h4>
                    <p>${escapeHtml(task.description)}</p>
                    <span class="lexis-task-meta">${escapeHtml(task.meta)}</span>
                    <button type="button" class="btn btn-secondary lexis-task-button" data-tt-action="${task.action}">
                      Начать
                      ${icon("arrow-right")}
                    </button>
                  </article>
                `
              )
              .join("")}
          </div>
        </div>
      `;
    }

    function goToLexisHub() {
      resetLexis();
      renderLexisPanel({ focusStart: true });
    }

    function renderLexisPanel(options = {}) {
      const panel = getPanel("lexis");
      if (!panel || !lexisConfig) return;
      const lexis = state.lexis || { task: null };
      if (!lexis.task) {
        panel.innerHTML = lexisHubMarkup();
        if (options.focusStart) {
          focusElement(panel.querySelector(".lexis-task-button"));
        } else if (options.focusHeading) {
          focusElement(panel.querySelector("h3"));
        }
        return;
      }

      if (lexis.task === "translation" && lexis.translation) {
        if (lexis.translation.stage === "playing") {
          panel.innerHTML = lexisTranslationMarkup();
          if (options.focusOption) focusElement(panel.querySelector("[data-tt-lexis-option]"));
          if (options.focusNext) {
            focusElement(panel.querySelector('[data-tt-action="lexis-translate-next"]'));
          }
        } else {
          panel.innerHTML = lexisTranslationResultMarkup();
          if (options.focusHeading) focusElement(panel.querySelector("h3"));
        }
        return;
      }

      if (lexis.task === "gap" && lexis.gap) {
        if (lexis.gap.stage === "playing") {
          panel.innerHTML = lexisGapMarkup();
          if (options.focusInput) focusElement(panel.querySelector("[data-tt-lexis-gap-input]"));
          if (options.focusNext) {
            focusElement(panel.querySelector('[data-tt-action="lexis-gap-next"]'));
          }
        } else {
          panel.innerHTML = lexisGapResultMarkup();
          if (options.focusHeading) focusElement(panel.querySelector("h3"));
        }
        return;
      }

      if (lexis.task === "match" && lexis.match) {
        panel.innerHTML = lexisMatchMarkup();
        if (options.focusMatch) {
          focusElement(
            panel.querySelector("[data-tt-match-word]:not([disabled])") ||
              panel.querySelector("[data-tt-match-word]")
          );
        }
        if (options.focusHeading) focusElement(panel.querySelector("h3"));
      }
    }

    // ---------------------------------------------------------------------
    // Reference
    // ---------------------------------------------------------------------
    function referenceSearchText(item) {
      return [
        item.tag,
        item.front,
        item.hint,
        item.answer,
        item.answer2,
        ...(item.points || []),
        item.example,
        getCardSource(item),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
    }

    function referenceItemMarkup(item) {
      const source = getCardSource(item);
      const points = item.points || [];
      return `
        <article class="tt-ref-item">
          <p class="tt-ref-meta">${escapeHtml(source)}${item.tag ? ` · ${escapeHtml(item.tag)}` : ""}</p>
          <h3 class="tt-ref-term ${wordClass(item.front)}">${escapeHtml(item.front)}</h3>
          <p class="tt-ref-answer">${escapeHtml(item.answer)}</p>
          ${item.answer2 ? `<p class="tt-ref-answer2">${escapeHtml(item.answer2)}</p>` : ""}
          ${
            points.length
              ? `<ul class="tt-ref-points">${points.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>`
              : ""
          }
          ${item.example ? `<p class="tt-ref-example">${escapeHtml(item.example)}</p>` : ""}
        </article>
      `;
    }

    function renderReferencePanel(options = {}) {
      const panel = getPanel("reference");
      if (!panel || !referenceConfig) return;
      const queryText = state.reference.query.trim().toLowerCase();
      const items = unitCards().filter(
        (item) => !queryText || referenceSearchText(item).includes(queryText)
      );
      const inputId = `${id}-ref-search`;
      const searchValue = escapeHtml(state.reference.query);

      panel.innerHTML = `
        <div class="dictionary-surface tt-reference-surface">
          <div class="dictionary-toolbar">
            <div class="search-box">
              ${icon("search")}
              <input
                id="${inputId}"
                class="search-input"
                type="text"
                inputmode="search"
                placeholder="${escapeHtml(referenceConfig.searchPlaceholder || "Найти слово или пример")}"
                autocomplete="off"
                spellcheck="false"
                aria-label="${escapeHtml(referenceConfig.searchPlaceholder || "Поиск по справочнику")}"
                value="${searchValue}"
                data-tt-reference-search
              >
              ${
                state.reference.query
                  ? `<button type="button" class="search-clear" data-tt-action="reference-clear" aria-label="Очистить поиск">${icon(
                      "close"
                    )}</button>`
                  : ""
              }
            </div>
          </div>
          <div class="dictionary-count">
            Показано <strong>${items.length}</strong> из ${unitCards().length}
          </div>
          ${
            items.length
              ? `<div class="tt-reference-list">${items.map(referenceItemMarkup).join("")}</div>`
              : `<div class="dictionary-empty"><strong>Ничего не найдено.</strong><p>Попробуйте другой запрос или очистите поиск.</p><button type="button" class="btn btn-quiet" data-tt-action="reference-clear">Очистить поиск</button></div>`
          }
        </div>
      `;

      if (options.focusSearch) {
        const input = query(`#${inputId}`, panel);
        if (input) {
          focusElement(input);
          if (typeof options.selectionStart === "number") {
            try {
              input.setSelectionRange(options.selectionStart, options.selectionStart);
            } catch (error) {
              // Selection is a progressive enhancement.
            }
          }
        }
      }
    }

    function handleReferenceInput(input) {
      const selectionStart = input.selectionStart;
      state.reference.query = input.value;
      renderReferencePanel({
        focusSearch: true,
        selectionStart: selectionStart ?? undefined,
      });
    }

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------
    function handleClick(event) {
      const target = event.target;
      if (!(target instanceof Element) || !root.contains(target)) return;

      const modeButton = target.closest("[data-tt-mode]");
      if (modeButton) {
        setMode(modeButton.dataset.ttMode, { focusTab: modeButton.closest(".mode-tabs") === null });
        return;
      }

      const unitButton = target.closest("[data-tt-unit]");
      if (unitButton) {
        setUnit(unitButton.dataset.ttUnit);
        return;
      }

      const optionButton = target.closest("[data-tt-option]");
      if (optionButton) {
        answerQuiz(Number(optionButton.dataset.ttOption));
        return;
      }

      const lexisOptionButton = target.closest("[data-tt-lexis-option]");
      if (lexisOptionButton) {
        answerLexisTranslation(Number(lexisOptionButton.dataset.ttLexisOption));
        return;
      }

      const matchWord = target.closest("[data-tt-match-word]");
      if (matchWord) {
        selectLexisMatchWord(Number(matchWord.dataset.ttMatchWord));
        return;
      }

      const matchDefinition = target.closest("[data-tt-match-def]");
      if (matchDefinition) {
        selectLexisMatchDefinition(Number(matchDefinition.dataset.ttMatchDef));
        return;
      }

      const actionButton = target.closest("[data-tt-action]");
      if (actionButton) {
        handleAction(actionButton.dataset.ttAction);
        return;
      }

      const cardSurface = target.closest("[data-tt-card-flip]");
      if (cardSurface && !target.closest("button, a, input, [role=button]")) {
        setCardFlip(true);
      }
    }

    function handleAction(action) {
      switch (action) {
        case "cards-flip":
          setCardFlip(!(state.cards && state.cards.flipped));
          break;
        case "cards-know":
          handleCardsKnow();
          break;
        case "cards-repeat":
          handleCardsRepeat();
          break;
        case "cards-shuffle":
          handleCardsShuffle();
          break;
        case "cards-learn":
          startCardSession("learn");
          renderCardsPanel({
            focusCard: !state.cards.empty,
            focusHeading: state.cards.empty,
          });
          break;
        case "cards-review":
          startCardSession("review");
          renderCardsPanel({ focusCard: true });
          break;
        case "quiz-start":
          startQuizRound();
          break;
        case "quiz-next":
          nextQuiz();
          break;
        case "write-start":
          startWritingRound();
          break;
        case "write-reveal":
          checkWriting(true);
          break;
        case "write-next":
          nextWriting();
          break;
        case "lexis-translate":
          startLexisTranslation();
          break;
        case "lexis-gap":
          startLexisGap();
          break;
        case "lexis-match":
          startLexisMatch();
          break;
        case "lexis-hub":
          goToLexisHub();
          break;
        case "lexis-translate-next":
          nextLexisTranslation();
          break;
        case "lexis-gap-next":
          nextLexisGap();
          break;
        case "lexis-gap-reveal":
          checkLexisGap(true);
          break;
        case "reference-clear":
          state.reference.query = "";
          renderReferencePanel({ focusSearch: true, selectionStart: 0 });
          break;
        default:
          break;
      }
    }

    function handleInput(event) {
      const target = event.target;
      if (!(target instanceof Element)) return;

      if (target.matches("[data-tt-writing-input]")) {
        if (!state.writing || state.writing.stage !== "playing" || state.writing.checked) return;
        state.writing.input = target.value;
        const error = target.closest(".field")?.querySelector(".tt-write-error");
        if (error) error.hidden = true;
        return;
      }

      if (target.matches("[data-tt-lexis-gap-input]")) {
        if (!state.lexis || !state.lexis.gap || state.lexis.gap.stage !== "playing" || state.lexis.gap.checked) {
          return;
        }
        state.lexis.gap.input = target.value;
        const error = target.closest(".field")?.querySelector(".tt-write-error");
        if (error) error.hidden = true;
        return;
      }

      if (target.matches("[data-tt-reference-search]")) {
        handleReferenceInput(target);
      }
    }

    function handleSubmit(event) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (form.matches("[data-tt-writing-form]")) {
        event.preventDefault();
        checkWriting(false);
        return;
      }
      if (form.matches("[data-tt-lexis-gap-form]")) {
        event.preventDefault();
        checkLexisGap(false);
      }
    }

    function handleKeydown(event) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("input, textarea, select, [contenteditable='true']")) return;

      const modeTab = target.closest(".mode-tabs [data-tt-mode]");
      if (modeTab) {
        const tabs = queryAll("[data-tt-mode]", modeTab.closest(".mode-tabs"));
        const currentIndex = tabs.indexOf(modeTab);
        let nextIndex = null;
        if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
        if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        if (event.key === "Home") nextIndex = 0;
        if (event.key === "End") nextIndex = tabs.length - 1;
        if (nextIndex !== null) {
          event.preventDefault();
          const nextTab = tabs[nextIndex];
          setMode(nextTab.dataset.ttMode);
          focusElement(nextTab);
        }
        return;
      }

      const panel = target.closest(".panel");
      const panelId = panel ? panel.id : "";

      if (state.mode === "cards" && panelId === `${id}-panel-cards`) {
        const interactive = target.closest('button, a, [role="button"], summary');
        if (event.key === " " || event.code === "Space") {
          if (interactive) return;
          if (!state.cards || state.cards.finished || !state.cards.queue.length) return;
          event.preventDefault();
          setCardFlip(!state.cards.flipped);
          return;
        }
        if (
          !interactive &&
          (event.key === "ArrowLeft" || event.key === "ArrowRight") &&
          state.cards &&
          state.cards.flipped &&
          !state.cards.finished
        ) {
          event.preventDefault();
          if (event.key === "ArrowLeft") handleCardsRepeat();
          else handleCardsKnow();
        }
        return;
      }

      if (state.mode === "quiz" && panelId === `${id}-panel-quiz` && state.quiz.stage === "playing") {
        if (/^[1-4]$/.test(event.key) && !state.quiz.answered) {
          const optionIndex = Number(event.key) - 1;
          const question = currentQuizQuestion();
          if (question && optionIndex < question.options.length) {
            event.preventDefault();
            answerQuiz(optionIndex);
          }
        }
      }

      if (
        state.mode === "lexis" &&
        state.lexis &&
        state.lexis.task === "translation" &&
        state.lexis.translation &&
        state.lexis.translation.stage === "playing" &&
        /^[1-4]$/.test(event.key)
      ) {
        const question = currentLexisTranslationQuestion();
        const optionIndex = Number(event.key) - 1;
        if (question && !question.answered && optionIndex < question.options.length) {
          event.preventDefault();
          answerLexisTranslation(optionIndex);
        }
      }
    }

    function handleStorage(event) {
      if (event.key !== storageKey) return;
      const raw = event.newValue;
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.known)) {
          state.known = new Set(parsed.known.filter((itemId) => cardById.has(itemId)));
        }
        if (parsed.unit && unitKeys.includes(parsed.unit)) state.unit = parsed.unit;
        if (parsed.mode && modeKeys.includes(parsed.mode)) state.mode = parsed.mode;
        resetLexis();
        state.quizBest = sanitizeBestMap(parsed.quizBest, unitKeys, quizLength);
        state.writeBest = sanitizeBestMap(parsed.writeBest, unitKeys, writingLength);
        syncUnitsUI();
        syncModesUI();
        updateProgressUI();
        renderActivePanel();
      } catch (error) {
        // Ignore malformed external storage updates.
      }
    }

    function bindEvents() {
      root.addEventListener("click", handleClick);
      root.addEventListener("input", handleInput);
      root.addEventListener("submit", handleSubmit);
      root.addEventListener("keydown", handleKeydown);
      window.addEventListener("storage", handleStorage);
    }

    function init() {
      if (initialized) return;
      initialized = true;
      bindEvents();
      resetCardsState();
      resetQuiz();
      resetWriting();
      resetLexis();
      renderModes();
      renderUnits();
      startCardSession("learn");
      renderAll();
    }

    return {
      init,
      setMode: (modeKey) => setMode(modeKey),
      data: config,
      getState: () => ({
        unit: state.unit,
        mode: state.mode,
        known: [...state.known],
        quizBest: { ...state.quizBest },
        writeBest: { ...state.writeBest },
      }),
    };
  }

  window.FormaTrainerEngine = {
    createTrainer,
  };
})();
