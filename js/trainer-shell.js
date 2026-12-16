/* ==========================================================================
   Top-level navigation between the three trainers.
   ========================================================================== */
(function () {
  "use strict";

  const ACTIVE_TRAINER_KEY = "forma-active-trainer-v1";
  const TRAINERS = {
    irregular: {
      title: "FORMA — неправильные глаголы: карточки, тест, 3 формы и письмо",
      workspaceId: "workspace",
    },
    academic: {
      title: "FORMA — Academic English: лексика и ключевые глаголы",
      workspaceId: "academic-workspace",
    },
    past: {
      title: "FORMA — Past Tenses: тренажёр для IELTS",
      workspaceId: "past-workspace",
    },
  };

  function readSavedTrainer() {
    try {
      const saved = window.localStorage.getItem(ACTIVE_TRAINER_KEY);
      return TRAINERS[saved] ? saved : null;
    } catch (error) {
      return null;
    }
  }

  function saveTrainer(key) {
    try {
      window.localStorage.setItem(ACTIVE_TRAINER_KEY, key);
    } catch (error) {
      // Optional persistence.
    }
  }

  function readHashTrainer() {
    const key = window.location.hash.replace(/^#/, "");
    return TRAINERS[key] ? key : null;
  }

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function initTrainerShell() {
    const views = [...document.querySelectorAll("[data-trainer-view]")];
    const navButtons = [...document.querySelectorAll("[data-trainer]")];
    const skipLink = document.querySelector(".skip-link");
    let activeTrainer = null;

    const trainerEngines = {
      academic: window.FormaAcademic,
      past: window.FormaPast,
    };

    function focusHeading(view) {
      if (!view) return;
      const heading = view.querySelector("h1");
      if (heading) {
        if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
      }
    }

    function applyTrainer(key, options = {}) {
      if (!TRAINERS[key]) key = "irregular";
      const view = views.find((item) => item.dataset.trainerView === key);
      if (!view) key = "irregular";
      const activeView = views.find((item) => item.dataset.trainerView === key);
      const changed = activeTrainer !== key;

      activeTrainer = key;
      document.body.dataset.trainer = key;
      views.forEach((item) => {
        item.hidden = item !== activeView;
      });

      navButtons.forEach((button) => {
        const active = button.dataset.trainer === key;
        button.classList.toggle("is-active", active);
        if (active) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });

      if (skipLink) skipLink.setAttribute("href", `#${TRAINERS[key].workspaceId}`);
      document.title = TRAINERS[key].title;
      if (changed) saveTrainer(key);

      if (options.pushHash) {
        const hash = `#${key}`;
        if (window.location.hash !== hash) {
          window.history.pushState({ trainer: key }, "", hash);
        }
      } else if (options.replaceHash) {
        const hash = `#${key}`;
        if (window.location.hash !== hash) {
          window.history.replaceState({ trainer: key }, "", hash);
        }
      }

      if (options.scroll) {
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      }

      if (options.focusHeading) focusHeading(activeView);
    }

    function initEngines() {
      if (window.FormaAcademic && typeof window.FormaAcademic.init === "function") {
        window.FormaAcademic.init();
      }
      if (window.FormaPast && typeof window.FormaPast.init === "function") {
        window.FormaPast.init();
      }
    }

    navButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.trainer;
        if (!TRAINERS[key] || key === activeTrainer) return;
        applyTrainer(key, {
          pushHash: true,
          scroll: true,
          focusHeading: true,
        });
      });
    });

    function applyFromLocation() {
      const key = readHashTrainer() || "irregular";
      applyTrainer(key, {
        scroll: true,
        focusHeading: true,
      });
    }

    window.addEventListener("popstate", applyFromLocation);
    window.addEventListener("hashchange", applyFromLocation);

    initEngines();

    const initial = readHashTrainer() || readSavedTrainer() || "irregular";
    const hasValidHash = Boolean(readHashTrainer());
    applyTrainer(initial, {
      replaceHash: !hasValidHash && initial !== "irregular",
    });

    // Hero shortcuts inside the new trainers: switch mode, then scroll to
    // the workspace.
    views.forEach((view) => {
      const key = view.dataset.trainerView;
      const engine = trainerEngines[key];
      if (!engine) return;
      view.querySelectorAll("[data-tt-hero-mode]").forEach((button) => {
        button.addEventListener("click", () => {
          engine.setMode(button.dataset.ttHeroMode);
          const workspace = document.getElementById(TRAINERS[key].workspaceId);
          if (workspace) {
            workspace.scrollIntoView({
              behavior: prefersReducedMotion() ? "auto" : "smooth",
              block: "start",
            });
          }
        });
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTrainerShell, { once: true });
  } else {
    initTrainerShell();
  }
})();
