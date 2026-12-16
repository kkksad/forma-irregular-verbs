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
              <p class="eyebrow">${kind === "quiz" ? "Результат теста" : "Результат письма"}</p>
              <h3 id="${id}-${kind}-result-title" tabindex="-1">${escapeHtml(title)}</h3>
              <p>${escapeHtml(text)}</p>
              <div class="result-best">
                ${icon("check-circle")}
                <span>Лучший результат: ${best} / ${total}</span>
              </div>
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

      if (target.matches("[data-tt-reference-search]")) {
        handleReferenceInput(target);
      }
    }

    function handleSubmit(event) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.matches("[data-tt-writing-form]")) return;
      event.preventDefault();
      checkWriting(false);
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
