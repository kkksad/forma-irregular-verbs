/* ==========================================================================
   Past Tenses trainer for IELTS-level practice.
   Original rules, questions and gap-fill items.
   ========================================================================== */
(function () {
  "use strict";

  const gap = '<span class="tt-gap">___</span>';

  const rules = [
    {
      id: "past-simple",
      unit: "all",
      tag: "Past rule",
      front: "Past Simple",
      hint: "Когда используем и как образуем?",
      answer: "V2 / did + base",
      answer2: "завершённое действие или факт в прошлом",
      points: [
        "Regular verbs: + -ed. Irregular verbs: V2.",
        "Маркеры: yesterday, last week, in 2019, two hours ago.",
        "В вопросах и отрицаниях: did + начальная форма.",
        "Последовательность: He opened the file, read the report and sent it.",
      ],
      example: "She started the course in 2021 and completed it two years later.",
    },
    {
      id: "past-continuous",
      unit: "all",
      tag: "Past rule",
      front: "Past Continuous",
      hint: "Когда используем и как образуем?",
      answer: "was / were + V-ing",
      answer2: "действие в процессе в момент прошлого",
      points: [
        "Маркеры: while, at 8 p.m. yesterday, at that moment.",
        "Фоновое действие или действие, которое прервали.",
        "Короткое действие Past Simple может прервать длительное Past Continuous.",
      ],
      example: "I was writing the report when the manager called.",
    },
    {
      id: "past-perfect",
      unit: "all",
      tag: "Past rule",
      front: "Past Perfect",
      hint: "Когда используем и как образуем?",
      answer: "had + V3",
      answer2: "действие раньше другого прошлого",
      points: [
        "had + past participle (V3).",
        "Маркеры: by the time, before, after, already, never before.",
        "Порядок: Past Perfect → Past Simple.",
      ],
      example: "By the time we arrived, the meeting had started.",
    },
    {
      id: "past-perfect-continuous",
      unit: "all",
      tag: "Past rule",
      front: "Past Perfect Continuous",
      hint: "Когда используем и как образуем?",
      answer: "had been + V-ing",
      answer2: "длительность или причина до момента в прошлом",
      points: [
        "had been + V-ing.",
        "for / since + период; действие продолжалось до другого прошлого.",
        "Часто объясняет видимый результат: The ground was wet...",
      ],
      example: "She had been working at the company for five years when she was promoted.",
    },
    {
      id: "used-to-would",
      unit: "all",
      tag: "Past rule",
      front: "used to / would",
      hint: "В чём разница и как образуем?",
      answer: "used to + base / would + base",
      answer2: "привычки и состояния в прошлом",
      points: [
        "used to — привычки и состояния: I used to live in a small village.",
        "would — только повторяющиеся действия: We would meet at the café.",
        "С state verbs (be, have, know, like) используйте used to, не would.",
      ],
      example: "I used to walk to school every day.",
    },
  ];

  function q(kicker, prompt, options, explanation) {
    return {
      unit: "all",
      kicker,
      prompt,
      options,
      correctIndex: 0,
      explanation,
    };
  }

  const quiz = [
    q(
      "Past Perfect",
      `When we arrived at the station, the train ${gap} ten minutes earlier.`,
      ["had already left", "already left", "was already leaving", "has already left"],
      "Поезд ушёл раньше нашего прибытия → Past Perfect."
    ),
    q(
      "Past Continuous",
      `While the manager ${gap} the report, the power went out.`,
      ["was reading", "read", "had read", "has read"],
      "Длительное действие в момент прошлого → Past Continuous."
    ),
    q(
      "Past Perfect Continuous",
      `The ground was wet because it ${gap} since midnight.`,
      ["had been raining", "rained", "was raining", "has rained"],
      "Длительность до момента в прошлом + видимый результат → Past Perfect Continuous."
    ),
    q(
      "used to",
      `I ${gap} live in a small village, but now I live in the city.`,
      ["used to", "would", "was used to", "use to"],
      "Состояние в прошлом описываем через used to; would с state verbs не используется."
    ),
    q(
      "would",
      `When they were children, they ${gap} every summer at their grandparents’ house.`,
      ["would spend", "would have spent", "were spending", "had spent"],
      "Повторяющееся действие в прошлом → would + base form."
    ),
    q(
      "Past Perfect",
      `She realized that she ${gap} her keys at home.`,
      ["had left", "left", "was leaving", "has left"],
      "Ключи остались дома раньше, чем она это поняла → Past Perfect."
    ),
    q(
      "Past Simple",
      `I ${gap} my first job in 2018.`,
      ["started", "have started", "was starting", "had started"],
      "Завершённое действие с точным временем в прошлом → Past Simple."
    ),
    q(
      "Past Continuous",
      `At 8 p.m. yesterday, she ${gap} her emails.`,
      ["was answering", "answered", "had answered", "has answered"],
      "Действие в процессе в конкретный момент прошлого → Past Continuous."
    ),
    q(
      "Past Simple",
      `We ${gap} the museum last Saturday.`,
      ["visited", "have visited", "were visiting", "had visited"],
      "Факт в прошлом с точным временем → Past Simple."
    ),
    q(
      "Past Perfect",
      `By the time the guests arrived, we ${gap} dinner.`,
      ["had finished", "finished", "were finishing", "have finished"],
      "Ужин завершился раньше прибытия гостей → Past Perfect."
    ),
    q(
      "Past Perfect Continuous",
      `By the time he finally took a break, he ${gap} for hours.`,
      ["had been working", "worked", "was working", "has worked"],
      "Длительность до другого прошлого действия → Past Perfect Continuous."
    ),
    q(
      "Past Continuous",
      `While I ${gap} the report, the computer crashed.`,
      ["was writing", "wrote", "had written", "have written"],
      "Фоновое длительное действие, которое прервали → Past Continuous."
    ),
  ];

  const writing = [
    {
      prompt: `When we arrived at the cinema, the film ${gap} (already / start).`,
      accepted: ["had already started", "had started already"],
      answerDisplay: "had already started",
      explanation: "Фильм начался раньше нашего прихода → Past Perfect.",
    },
    {
      prompt: `While I ${gap} (cook), the fire alarm went off.`,
      accepted: ["was cooking"],
      answerDisplay: "was cooking",
      explanation: "Длительное действие в момент прошлого → Past Continuous.",
    },
    {
      prompt: `By the time she called, I ${gap} (finish) the report.`,
      accepted: ["had finished"],
      answerDisplay: "had finished",
      explanation: "Отчёт был готов раньше звонка → Past Perfect.",
    },
    {
      prompt: `They ${gap} (walk) for two hours when they stopped for lunch.`,
      accepted: ["had been walking"],
      answerDisplay: "had been walking",
      explanation: "Длительность до момента в прошлом → Past Perfect Continuous.",
    },
    {
      prompt: `At that time I ${gap} (live) in Rome.`,
      accepted: ["was living"],
      answerDisplay: "was living",
      explanation: "Временное состояние/действие в тот период → Past Continuous.",
    },
    {
      prompt: `I ${gap} (not / see) the email before the meeting started.`,
      accepted: ["hadn’t seen", "had not seen"],
      answerDisplay: "hadn’t seen / had not seen",
      explanation: "Письмо не было увидено до начала встречи → Past Perfect.",
    },
    {
      prompt: `The ground was wet because it ${gap} (rain) all morning.`,
      accepted: ["had been raining"],
      answerDisplay: "had been raining",
      explanation: "Длительность до прошлого момента + результат → Past Perfect Continuous.",
    },
    {
      prompt: `What ${gap} (you / do) at 8 p.m. yesterday?`,
      accepted: ["were you doing"],
      answerDisplay: "were you doing",
      explanation: "Вопрос о действии в процессе в конкретный момент прошлого → Past Continuous.",
    },
    {
      prompt: `The road was closed because workers ${gap} (repair) it.`,
      accepted: ["had been repairing"],
      answerDisplay: "had been repairing",
      explanation: "Длительное действие до момента в прошлом → Past Perfect Continuous.",
    },
    {
      prompt: `When they were children, they ${gap} (would / spend) every summer at their grandparents’ house.`,
      accepted: ["would spend"],
      answerDisplay: "would spend",
      explanation: "Повторяющееся действие в прошлом → would + base form.",
    },
    {
      prompt: `She ${gap} (not / use) to drink coffee.`,
      accepted: ["didn’t use to", "did not use to"],
      answerDisplay: "didn’t use to / did not use to",
      explanation: "Отрицание с used to: didn’t use to + base form.",
    },
  ];

  function quizResultCopy(score, total) {
    const ratio = total ? score / total : 0;
    if (score === total) {
      return {
        title: "Идеально. Времена на месте.",
        text: `Все ${total} ответов верны. Теперь проверьте себя в письме: там нужно самостоятельно вписать форму глагола.`,
      };
    }
    if (ratio >= 0.8) {
      return {
        title: "Почти идеально.",
        text: `Верно ${score} из ${total}. Осталось подтянуть пару форм — загляните в разбор ошибок.`,
      };
    }
    if (ratio >= 0.6) {
      return {
        title: "Хорошая база.",
        text: `Верно ${score} из ${total}. Разберите ошибки и повторите правила — особенно разницу между временами.`,
      };
    }
    return {
      title: "Есть куда расти.",
      text: `Верно ${score} из ${total}. Начните с правил, затем вернитесь к тесту: разбор ошибок поможет увидеть логику.`,
    };
  }

  function writingResultCopy(score, total) {
    const ratio = total ? score / total : 0;
    if (score === total) {
      return {
        title: "Идеально. Формы на месте.",
        text: `Все ${total} предложений заполнены верно. Отличный результат — можно переходить к более сложным текстам.`,
      };
    }
    if (ratio >= 0.8) {
      return {
        title: "Почти идеально.",
        text: `Верно ${score} из ${total}. Осталось несколько форм — посмотрите разбор и повторите правила.`,
      };
    }
    if (ratio >= 0.6) {
      return {
        title: "Хорошая работа.",
        text: `Верно ${score} из ${total}. Ошибки показывают, какие времена стоит повторить в первую очередь.`,
      };
    }
    return {
      title: "Всё впереди.",
      text: `Верно ${score} из ${total}. Вернитесь к правилам, затем попробуйте письмо ещё раз.`,
    };
  }

  window.FormaPast = window.FormaTrainerEngine.createTrainer({
    id: "past",
    root: "#trainer-past",
    storageKey: "forma-past-v1",
    defaultMode: "cards",
    modes: [
      {
        key: "cards",
        label: "Правила",
        icon: "book",
        hint: "Короткие правила Past Tenses с примерами и подсказками.",
      },
      {
        key: "quiz",
        label: "Тест",
        icon: "quiz",
        hint: "10 вопросов на выбор правильного времени.",
      },
      {
        key: "write",
        label: "Письмо",
        icon: "pencil",
        hint: "Впишите глагол в правильной форме — от Past Simple до Perfect Continuous.",
      },
    ],
    cards: {
      items: rules,
      metaLabel: "Правило",
      sourceLabel: "Правило",
      unitLabel: "Правила",
      itemForms: ["правило", "правила", "правил"],
      perfectTitle: "Правила пройдены.",
      frontPrompt: "Сформулируйте правило и пример",
      frontCta: "Показать правило",
      backLabel: "Правило",
      asideText:
        "Отмечайте «Знаю», когда можете объяснить, когда используется время и как оно образуется. Тест поможет проверить выбор в контексте.",
    },
    quiz: {
      bank: quiz,
      length: 10,
      playingTitle: "Выберите правильную форму",
      start: {
        kicker: "Тест · 10 вопросов",
        title: "Проверьте, какое время выбрать.",
        lead: "10 вопросов по Past Simple, Past Continuous, Past Perfect, Past Perfect Continuous и used to / would. После каждого ответа — короткое объяснение.",
        chips: ["4 времени", "used to / would", "10 вопросов"],
        buttonLabel: "Начать тест",
        note: "10 вопросов · примерно 3 минуты",
        visual: {
          kind: "quiz",
          kicker: "IELTS",
          number: "10",
          caption: "вопросов<br>Past Tenses",
          extra:
            '<div class="visual-stack">' +
            '<span class="visual-option"><i>1</i> Past Simple</span>' +
            '<span class="visual-option"><i>2</i> Past Continuous</span>' +
            '<span class="visual-option"><i>3</i> Past Perfect</span>' +
            "</div>",
        },
      },
      resultCopy: quizResultCopy,
    },
    writing: {
      bank: writing,
      length: 10,
      kicker: "Письменная практика",
      playingTitle: "Впишите форму глагола",
      answerLabel: "Форма глагола",
      placeholder: "Например, had finished",
      start: {
        kicker: "Письмо · 10 пропусков",
        title: "Впишите правильную форму.",
        lead: "10 предложений с пропусками. Впишите глагол в правильном времени: Past Simple, Past Continuous, Past Perfect или Past Perfect Continuous. Регистр не важен.",
        chips: ["Past Simple", "Past Continuous", "Past Perfect"],
        buttonLabel: "Начать письмо",
        note: "10 предложений · примерно 4 минуты",
        visual: {
          kind: "write",
          kicker: "Письмо",
          number: "10",
          caption: "пропусков<br>в историях",
          extra:
            '<div class="visual-stack">' +
            '<span class="visual-field"><span>had + V3</span><i></i></span>' +
            '<span class="visual-field"><span>was / were + V-ing</span><i></i></span>' +
            "</div>",
        },
      },
      resultCopy: writingResultCopy,
    },
  });
})();
