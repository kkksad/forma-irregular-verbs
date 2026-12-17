/* ==========================================================================
   Academic English trainer — vocabulary and key verbs inspired by the
   provided Unit 1 / Unit 3 pages. The examples and exercises are original.
   ========================================================================== */
(function () {
  "use strict";

  const gap = '<span class="tt-gap">___</span>';

  const cards = [
    {
      id: "a1-discipline",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "discipline",
      hint: "Что слово значит в академическом тексте?",
      answer: "an area of study",
      answer2: "область знаний; дисциплина",
      points: ["Everyday meaning: control over people’s behaviour."],
      example: "Linguistics is a discipline with its own methods.",
    },
    {
      id: "a1-underline",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "underline",
      hint: "Что слово значит в академическом тексте?",
      answer: "to emphasize",
      answer2: "подчёркивать, акцентировать",
      points: ["Everyday meaning: draw a line under a word."],
      example: "The findings underline the need for further research.",
    },
    {
      id: "a1-solid",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "solid",
      hint: "Что слово значит в академическом тексте?",
      answer: "strong and reliable",
      answer2: "надёжный, убедительный",
      points: ["Everyday meaning: not liquid or gas."],
      example: "The report is based on solid evidence.",
    },
    {
      id: "a1-character",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "character",
      hint: "Что слово значит в академическом тексте?",
      answer: "the nature or main quality of something",
      answer2: "характер, суть",
      points: ["Everyday meaning: a person in a story or film."],
      example: "The character of the debate changed after the report.",
    },
    {
      id: "a1-focus",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "focus",
      hint: "Что слово значит в академическом тексте?",
      answer: "to give special attention to",
      answer2: "уделять особое внимание",
      points: ["Everyday meaning: adjust a camera or your eyes."],
      example: "This chapter focuses on recent developments in AI.",
    },
    {
      id: "a1-generate",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "generate",
      hint: "Что слово значит в академическом тексте?",
      answer: "to produce or cause",
      answer2: "вызывать, порождать",
      points: ["Everyday meaning: produce electricity or heat."],
      example: "The proposal generated a lively debate.",
    },
    {
      id: "a1-pose",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "pose",
      hint: "Что слово значит в академическом тексте?",
      answer: "to create a problem or threat",
      answer2: "создавать угрозу; ставить проблему",
      points: ["Everyday meaning: sit or stand for a photo or painting."],
      example: "The shortage of funding poses a serious challenge.",
    },
    {
      id: "a1-identify",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "identify",
      hint: "Что слово значит в академическом тексте?",
      answer: "to recognize or name",
      answer2: "определять, выявлять",
      points: ["In academic writing it often means ‘to find or name a factor’."],
      example: "The study identifies three main risk factors.",
    },
    {
      id: "a1-confirm",
      unit: "unit1",
      tag: "Everyday vs academic",
      front: "confirm",
      hint: "Что слово значит в академическом тексте?",
      answer: "to show that something is true",
      answer2: "подтверждать",
      points: ["Everyday meaning: say that a booking or arrangement is definite."],
      example: "The results confirm our earlier hypothesis.",
    },
    {
      id: "a1-short",
      unit: "unit1",
      tag: "Neutral → formal",
      front: "in short",
      hint: "Как сказать это формальнее?",
      answer: "to sum up / in sum",
      answer2: "коротко говоря; итак",
      points: ["Use it to introduce a conclusion or summary."],
      example: "To sum up, the evidence supports our hypothesis.",
    },
    {
      id: "a1-try",
      unit: "unit1",
      tag: "Neutral → formal",
      front: "try",
      hint: "Назовите более формальный глагол.",
      answer: "attempt",
      answer2: "пытаться",
      points: ["attempt + to + infinitive"],
      example: "Researchers attempted to reproduce the result.",
    },
    {
      id: "a1-only",
      unit: "unit1",
      tag: "Neutral → formal",
      front: "only",
      hint: "Назовите более формальное наречие.",
      answer: "solely",
      answer2: "исключительно, только",
      example: "The decision was based solely on the available data.",
    },
    {
      id: "a1-mainly",
      unit: "unit1",
      tag: "Neutral → formal",
      front: "mainly",
      hint: "Назовите более формальное наречие.",
      answer: "primarily",
      answer2: "прежде всего, главным образом",
      example: "The book is primarily concerned with urban planning.",
    },
    {
      id: "a1-almost",
      unit: "unit1",
      tag: "Neutral → formal",
      front: "almost",
      hint: "Назовите более формальное наречие.",
      answer: "virtually",
      answer2: "практически, фактически",
      example: "Virtually all participants completed the survey.",
    },
    {
      id: "a1-typical",
      unit: "unit1",
      tag: "Neutral → formal",
      front: "typical of",
      hint: "Назовите более формальное выражение.",
      answer: "characteristic of",
      answer2: "характерный для",
      example: "This pattern is characteristic of coastal communities.",
    },
    {
      id: "a1-prime",
      unit: "unit1",
      tag: "Neutral → formal",
      front: "a really good example",
      hint: "Назовите более формальное выражение.",
      answer: "a prime example",
      answer2: "яркий, показательный пример",
      points: ["prime = excellent in quality or value"],
      example: "The building is a prime example of 1920s architecture.",
    },
    {
      id: "a1-accident",
      unit: "unit1",
      tag: "Word family",
      front: "accident (n)",
      hint: "Назовите прилагательное и наречие.",
      answer: "accidental (adj) · accidentally (adv)",
      answer2: "случайный · случайно",
      example: "The accidental starting of the alarm disrupted the experiment.",
    },
    {
      id: "a1-quantity",
      unit: "unit1",
      tag: "Word family",
      front: "quantity (n)",
      hint: "Назовите глагол, прилагательное и наречие.",
      answer: "quantify (v) · quantitative (adj) · quantitatively (adv)",
      answer2: "измерять количественно · количественный · количественно",
      points: ["quantifiable (adj) = able to be measured."],
      example: "The results were analysed quantitatively.",
    },
    {
      id: "a1-nouns",
      unit: "unit1",
      tag: "Word family",
      front: "produce · rely · discover · claim",
      hint: "Назовите существительные.",
      answer: "production · reliance · discovery · claim",
      answer2: "производство · зависимость · открытие · утверждение",
      points: ["claim can be both a verb and a noun."],
      example: "The discovery led to a claim that the method was cheaper.",
    },
    {
      id: "a1-in-terms",
      unit: "unit1",
      tag: "Academic chunk",
      front: "in terms of",
      hint: "Что значит эта конструкция?",
      answer: "as far as a particular aspect is concerned",
      answer2: "с точки зрения; что касается",
      points: ["A common way to specify the aspect you are discussing."],
      example: "The study compares the two cities in terms of cost of living.",
    },
    {
      id: "a3-discuss",
      unit: "unit3",
      tag: "Key verb",
      front: "discuss",
      hint: "Что значит глагол в академическом тексте?",
      answer: "to talk or write about something in detail",
      answer2: "обсуждать, рассматривать",
      points: ["discuss a problem / an issue / the results"],
      example: "This essay discusses the main causes of urban growth.",
    },
    {
      id: "a3-review",
      unit: "unit3",
      tag: "Key verb",
      front: "review",
      hint: "Что значит глагол в академическом тексте?",
      answer: "to examine and evaluate",
      answer2: "рассматривать, оценивать",
      points: ["review the literature / recent research"],
      example: "The article reviews recent research on memory.",
    },
    {
      id: "a3-conduct",
      unit: "unit3",
      tag: "Key verb",
      front: "conduct",
      hint: "Что значит глагол и с какими существительными он сочетается?",
      answer: "to organize and carry out",
      answer2: "проводить (исследование, опрос)",
      points: ["conduct a study / a survey / an experiment"],
      example: "The team conducted a survey of local businesses.",
    },
    {
      id: "a3-consider",
      unit: "unit3",
      tag: "Key verb",
      front: "consider",
      hint: "Что значит глагол в академическом тексте?",
      answer: "to think about carefully",
      answer2: "учитывать, рассматривать",
      points: ["consider the implications / the alternatives"],
      example: "The report considers the advantages and disadvantages of both options.",
    },
    {
      id: "a3-analyse",
      unit: "unit3",
      tag: "Key verb",
      front: "analyse",
      hint: "Что значит глагол? Как пишется американский вариант?",
      answer: "to examine in detail",
      answer2: "анализировать; в американском варианте — analyze",
      points: ["analyse data / the results"],
      example: "The researchers analysed the data from the survey.",
    },
    {
      id: "a3-compare",
      unit: "unit3",
      tag: "Key verb",
      front: "compare",
      hint: "Что значит глагол?",
      answer: "to examine similarities and differences",
      answer2: "сравнивать",
      points: ["compare A with B / compare two sets of data"],
      example: "The study compares wage levels in three industries.",
    },
    {
      id: "a3-illustrate",
      unit: "unit3",
      tag: "Key verb",
      front: "illustrate",
      hint: "Что значит глагол?",
      answer: "to explain with examples or figures",
      answer2: "иллюстрировать, пояснять",
      points: ["illustrate a point / an argument"],
      example: "The case illustrates the importance of clear communication.",
    },
    {
      id: "a3-demonstrate",
      unit: "unit3",
      tag: "Key verb",
      front: "demonstrate",
      hint: "Что значит глагол?",
      answer: "to show clearly or prove",
      answer2: "показывать, доказывать",
      points: ["demonstrate a link / a difference"],
      example: "The experiment demonstrates the effect of temperature on the reaction.",
    },
    {
      id: "a3-examine",
      unit: "unit3",
      tag: "Key verb",
      front: "examine",
      hint: "Что значит глагол?",
      answer: "to look at something carefully",
      answer2: "изучать, рассматривать",
      points: ["examine the evidence / an issue"],
      example: "The next chapter examines how the policy was implemented.",
    },
    {
      id: "a3-provide",
      unit: "unit3",
      tag: "Key verb",
      front: "provide",
      hint: "Что значит глагол?",
      answer: "to give or supply",
      answer2: "предоставлять, обеспечивать",
      points: ["provide evidence / an example / an explanation"],
      example: "The report provides evidence of a rise in living costs.",
    },
    {
      id: "a3-classify",
      unit: "unit3",
      tag: "Key verb",
      front: "classify",
      hint: "Что значит глагол?",
      answer: "to place into groups",
      answer2: "классифицировать",
      points: ["classify items into categories"],
      example: "The researchers classified the responses into three categories.",
    },
    {
      id: "a3-establish",
      unit: "unit3",
      tag: "Key verb",
      front: "establish",
      hint: "Что значит глагол?",
      answer: "to prove or discover for certain",
      answer2: "устанавливать, доказывать",
      points: ["establish a link / the facts"],
      example: "The study establishes a clear link between the two factors.",
    },
    {
      id: "a3-account",
      unit: "unit3",
      tag: "Key verb",
      front: "account for",
      hint: "Что значит фразовый глагол?",
      answer: "to explain or be the cause of",
      answer2: "объяснять; быть причиной",
      points: ["Often used when explaining data or results."],
      example: "Several factors account for the change in consumer behaviour.",
    },
    {
      id: "a3-attempt",
      unit: "unit3",
      tag: "Key verb",
      front: "attempt",
      hint: "Что значит глагол?",
      answer: "to try",
      answer2: "пытаться; делать попытку",
      points: ["attempt + to + infinitive", "make an attempt to do something"],
      example: "The study attempts to answer two important questions.",
    },
    {
      id: "a3-explore",
      unit: "unit3",
      tag: "Key verb",
      front: "explore",
      hint: "Что значит глагол?",
      answer: "to investigate",
      answer2: "исследовать, изучать",
      points: ["explore a topic / the relationship between X and Y"],
      example: "The next section explores the relationship between diet and health.",
    },
    {
      id: "a3-emphasise",
      unit: "unit3",
      tag: "Key verb",
      front: "emphasise",
      hint: "Что значит глагол? Как пишется американский вариант?",
      answer: "to give special importance to",
      answer2: "подчёркивать важность; в американском варианте — emphasize",
      points: ["place / put emphasis on"],
      example: "The authors emphasise the need for further research.",
    },
    {
      id: "a3-describe",
      unit: "unit3",
      tag: "Key verb",
      front: "describe",
      hint: "Что значит глагол?",
      answer: "to say what something is like",
      answer2: "описывать",
      points: ["describe a process / a method"],
      example: "The first chapter describes the research method.",
    },
    {
      id: "a3-affect",
      unit: "unit3",
      tag: "Word pair",
      front: "affect / effect",
      hint: "Где глагол, а где существительное?",
      answer: "affect (v) — effect (n)",
      answer2: "влиять — влияние, результат",
      points: ["affect = to influence", "have an effect on = affect"],
      example: "The new policy affected small businesses. It had a positive effect on employment.",
    },
    {
      id: "a3-collocations",
      unit: "unit3",
      tag: "Collocations",
      front: "investigation · explanation · attempt · effect",
      hint: "С какими глаголами они сочетаются?",
      answer: "conduct an investigation · provide an explanation · make an attempt · have an effect on",
      answer2: "провести расследование · дать объяснение · сделать попытку · повлиять",
      example: "The team conducted an investigation into the causes of the accident.",
    },
  ];

  function q(unit, kicker, prompt, options, explanation) {
    return {
      unit,
      kicker,
      prompt,
      options,
      correctIndex: 0,
      explanation,
    };
  }

  const quiz = [
    q(
      "unit1",
      "Unit 1 · Meaning",
      `The new evidence ${gap} the need for a change in policy.`,
      ["underlines", "draws", "writes", "stands"],
      "Underline = to emphasize in academic English."
    ),
    q(
      "unit1",
      "Unit 1 · Meaning",
      `The report is based on ${gap} evidence from three independent studies.`,
      ["solid", "liquid", "soft", "flat"],
      "Solid = strong and reliable."
    ),
    q(
      "unit1",
      "Unit 1 · Meaning",
      `The shortage of skilled workers ${gap} a serious challenge for the industry.`,
      ["poses", "says", "asks", "plays"],
      "Pose a challenge = create a problem."
    ),
    q(
      "unit1",
      "Unit 1 · Meaning",
      `The findings ${gap} our earlier hypothesis.`,
      ["confirm", "check", "agree", "tell"],
      "Confirm = show that something is true."
    ),
    q(
      "unit1",
      "Unit 1 · Meaning",
      "Which sentence uses ‘character’ in an academic sense?",
      [
        "The character of the debate changed after the report.",
        "She is a lively character in the novel.",
        "He wrote the letter in a neat character.",
        "The actor played a character in the play.",
      ],
      "In academic English, character often means the nature or main quality of something."
    ),
    q(
      "unit1",
      "Unit 1 · Formal style",
      "Which word is the formal alternative to ‘try’?",
      ["attempt", "taste", "test", "travel"],
      "Attempt is more formal than try."
    ),
    q(
      "unit1",
      "Unit 1 · Word family",
      `The results were analysed ${gap} (quantity).`,
      ["quantitatively", "quantitative", "quantity", "quantify"],
      "We need an adverb: quantitatively."
    ),
    q(
      "unit1",
      "Unit 1 · Formal style",
      `${gap} all participants completed the survey.`,
      ["Virtually", "Virtual", "Virtuality", "Virtualise"],
      "Virtually = almost."
    ),
    q(
      "unit1",
      "Unit 1 · Formal style",
      "Which phrase is the most formal way to introduce a summary?",
      ["To sum up", "In a nutshell", "Anyway", "At the end of the day"],
      "To sum up is the formal alternative to in short / basically."
    ),
    q(
      "unit1",
      "Unit 1 · Word family",
      `The country’s ${gap} on imported oil is a cause for concern.`,
      ["reliance", "reliability", "reliant", "relying"],
      "Reliance is the noun form of rely in the pattern reliance on."
    ),
    q(
      "unit1",
      "Unit 1 · Formal style",
      `The study is ${gap} concerned with urban planning. (formal)`,
      ["primarily", "mainly", "mostly", "a lot"],
      "Primarily is the formal alternative to mainly / mostly."
    ),
    q(
      "unit1",
      "Unit 1 · Academic chunks",
      "Which expression means ‘as far as a particular aspect is concerned’?",
      ["in terms of", "by the way", "at least", "on purpose"],
      "In terms of is a common academic chunk."
    ),
    q(
      "unit3",
      "Unit 3 · Key verbs",
      `The article ${gap} recent research on memory.`,
      ["reviews", "revises", "sees", "views"],
      "Review = examine and evaluate; revise = change."
    ),
    q(
      "unit3",
      "Unit 3 · Collocations",
      `The team decided to ${gap} a survey of local businesses.`,
      ["conduct", "conclude", "connect", "convince"],
      "Conduct a survey is a common academic collocation."
    ),
    q(
      "unit3",
      "Unit 3 · Key verbs",
      `The study ${gap} a clear link between diet and health.`,
      ["establishes", "sets", "puts", "builds"],
      "Establish = prove or discover for certain."
    ),
    q(
      "unit3",
      "Unit 3 · Key verbs",
      `Several factors ${gap} the decline in demand.`,
      ["account for", "count for", "look for", "stand for"],
      "Account for = explain or be the cause of."
    ),
    q(
      "unit3",
      "Unit 3 · Key verbs",
      "Which verb means ‘to examine something in detail’?",
      ["analyse", "establish", "illustrate", "classify"],
      "Analyse = examine in detail."
    ),
    q(
      "unit3",
      "Unit 3 · Key verbs",
      "Which verb means ‘to prove or discover something for certain’?",
      ["establish", "estimate", "explore", "describe"],
      "Establish = prove or discover for certain."
    ),
    q(
      "unit3",
      "Unit 3 · Collocations",
      "Which is a correct academic collocation?",
      ["carry out an investigation", "make an investigation", "do an investigation", "take an investigation"],
      "Carry out (or conduct) an investigation."
    ),
    q(
      "unit3",
      "Unit 3 · Key verbs",
      "Which verb means ‘to give special importance to something’?",
      ["emphasise", "describe", "classify", "attempt"],
      "Emphasise = give special importance."
    ),
    q(
      "unit3",
      "Unit 3 · Word pair",
      `The new law may ${gap} small businesses in rural areas.`,
      ["affect", "effect", "reflect", "select"],
      "Affect is a verb meaning influence; effect is usually a noun."
    ),
    q(
      "unit3",
      "Unit 3 · Word family",
      `The book gives a detailed ${gap} of the method.`,
      ["description", "describe", "descriptive", "descriptively"],
      "We need the noun description."
    ),
    q(
      "unit3",
      "Unit 3 · Word family",
      `The researchers carried out an ${gap} of the relationship between the two variables.`,
      ["exploration", "explore", "exploratory", "exploratively"],
      "We need the noun exploration."
    ),
    q(
      "unit3",
      "Unit 3 · Key verbs",
      `The first chapter ${gap} the historical context of the study.`,
      ["describes", "prescribes", "subscribes", "inscribes"],
      "Describe = say what something is like."
    ),
  ];

  const writing = [
    {
      unit: "unit1",
      prompt: `<strong>in short</strong> → ${gap}`,
      accepted: ["to sum up", "in sum"],
      answerDisplay: "to sum up / in sum",
      explanation: "Формальные средства для итога: to sum up, in sum.",
    },
    {
      unit: "unit1",
      prompt: `The team ${gap} (try — formal) to answer two research questions.`,
      accepted: ["attempted"],
      answerDisplay: "attempted",
      explanation: "В академическом стиле вместо try часто используют attempt.",
    },
    {
      unit: "unit1",
      prompt: `The decision was based ${gap} on cost. (only — formal)`,
      accepted: ["solely"],
      answerDisplay: "solely",
      explanation: "Solely — формальный вариант only.",
    },
    {
      unit: "unit1",
      prompt: `The book is ${gap} concerned with urban planning. (mainly — formal)`,
      accepted: ["primarily"],
      answerDisplay: "primarily",
      explanation: "Primarily — формальный вариант mainly / mostly.",
    },
    {
      unit: "unit1",
      prompt: `${gap} all participants completed the survey. (almost — formal)`,
      accepted: ["virtually"],
      answerDisplay: "virtually",
      explanation: "Virtually — формальный вариант almost.",
    },
    {
      unit: "unit1",
      prompt: `This pattern is ${gap} of coastal communities. (typical — formal)`,
      accepted: ["characteristic"],
      answerDisplay: "characteristic",
      explanation: "Characteristic of — формальный вариант typical of.",
    },
    {
      unit: "unit1",
      prompt: `The new evidence ${gap} the need for further research. (underline — 3rd person singular)`,
      accepted: ["underlines"],
      answerDisplay: "underlines",
      explanation: "The new evidence (singular) underlines the need...",
    },
    {
      unit: "unit1",
      prompt: `The results were analysed ${gap} (quantity).`,
      accepted: ["quantitatively"],
      answerDisplay: "quantitatively",
      explanation: "Нужно наречие: quantitatively.",
    },
    {
      unit: "unit1",
      prompt: `The country’s ${gap} on imported oil is a cause for concern. (rely — noun)`,
      accepted: ["reliance"],
      answerDisplay: "reliance",
      explanation: "Reliance — существительное от rely; reliance on.",
    },
    {
      unit: "unit1",
      prompt: `The ${gap} that the method was cheaper changed the plan. (discover — noun)`,
      accepted: ["discovery"],
      answerDisplay: "discovery",
      explanation: "Discovery — существительное от discover.",
    },
    {
      unit: "unit3",
      prompt: `The team ${gap} a survey of local businesses last year. (conduct — Past Simple)`,
      accepted: ["conducted"],
      answerDisplay: "conducted",
      explanation: "Past Simple: conducted.",
    },
    {
      unit: "unit3",
      prompt: `The study ${gap} a clear link between the two factors. (establish — 3rd person singular)`,
      accepted: ["establishes"],
      answerDisplay: "establishes",
      explanation: "The study (singular) establishes...",
    },
    {
      unit: "unit3",
      prompt: `Several factors ${gap} for the decline in demand. (account — plural)`,
      accepted: ["account"],
      answerDisplay: "account",
      explanation: "Several factors (plural) account for...",
    },
    {
      unit: "unit3",
      prompt: `The researchers ${gap} the data in detail. (analyse — Past Simple)`,
      accepted: ["analysed", "analyzed"],
      answerDisplay: "analysed / analyzed",
      explanation: "Past Simple: analysed (BrE) / analyzed (AmE).",
    },
    {
      unit: "unit3",
      prompt: `The book gives a detailed ${gap} of the method. (describe — noun)`,
      accepted: ["description"],
      answerDisplay: "description",
      explanation: "Description — существительное от describe.",
    },
    {
      unit: "unit3",
      prompt: `The article ${gap} recent research on memory. (review — 3rd person singular)`,
      accepted: ["reviews"],
      answerDisplay: "reviews",
      explanation: "The article (singular) reviews...",
    },
    {
      unit: "unit3",
      prompt: `The report ${gap} the need for further research. (emphasise — 3rd person singular)`,
      accepted: ["emphasises", "emphasizes"],
      answerDisplay: "emphasises / emphasizes",
      explanation: "The report (singular) emphasises (BrE) / emphasizes (AmE).",
    },
    {
      unit: "unit3",
      prompt: `The new policy ${gap} small businesses in rural areas. (affect — Past Simple)`,
      accepted: ["affected"],
      answerDisplay: "affected",
      explanation: "Past Simple: affected. Affect — глагол «влиять».",
    },
    {
      unit: "unit3",
      prompt: `The report ${gap} evidence of a rise in living costs. (provide — 3rd person singular)`,
      accepted: ["provides"],
      answerDisplay: "provides",
      explanation: "The report (singular) provides...",
    },
    {
      unit: "unit3",
      prompt: `The team carried out an ${gap} of the relationship between the two variables. (explore — noun)`,
      accepted: ["exploration"],
      answerDisplay: "exploration",
      explanation: "Exploration — существительное от explore.",
    },
  ];

  const translationGroups = [
    ["a1-try", "a3-attempt"],
    ["a1-underline", "a1-focus", "a3-emphasise"],
    ["a3-analyse", "a3-examine", "a3-explore", "a3-review", "a3-consider", "a3-discuss"],
    ["a3-demonstrate", "a3-illustrate"],
  ];

  const translationCards = cards.filter(
    (card) =>
      card.answer2 &&
      card.tag !== "Word family" &&
      card.tag !== "Collocations" &&
      card.id !== "a1-prime"
  );

  const definitionCards = cards.filter(
    (card) =>
      card.tag === "Everyday vs academic" ||
      card.tag === "Key verb" ||
      card.id === "a1-in-terms"
  );

  function quizResultCopy(score, total) {
    const ratio = total ? score / total : 0;
    if (score === total) {
      return {
        title: "Идеально. Академичный стиль — на месте.",
        text: `Все ${total} ответов верны. Теперь проверьте себя в письме: там нужно самостоятельно вставить слово или форму.`,
      };
    }
    if (ratio >= 0.8) {
      return {
        title: "Почти идеально.",
        text: `Верно ${score} из ${total}. Осталось подтянуть пару формулировок — и можно переходить к письму.`,
      };
    }
    if (ratio >= 0.6) {
      return {
        title: "Хорошая база.",
        text: `Верно ${score} из ${total}. Загляните в разбор ошибок, а затем повторите карточки.`,
      };
    }
    return {
      title: "Есть что подтянуть.",
      text: `Верно ${score} из ${total}. Это нормальная точка старта: разберите ошибки и вернитесь к карточкам.`,
    };
  }

  function writingResultCopy(score, total) {
    const ratio = total ? score / total : 0;
    if (score === total) {
      return {
        title: "Идеально. Формы и слова на месте.",
        text: `Все ${total} заданий выполнены без ошибок. Теперь эти конструкции можно использовать в собственных академических текстах.`,
      };
    }
    if (ratio >= 0.8) {
      return {
        title: "Почти идеально.",
        text: `Верно ${score} из ${total}. Осталось повторить несколько слов и форм — посмотрите разбор ниже.`,
      };
    }
    if (ratio >= 0.6) {
      return {
        title: "Хорошая работа.",
        text: `Верно ${score} из ${total}. Ошибки показывают, какие слова стоит ещё раз пролистать в карточках.`,
      };
    }
    return {
      title: "Всё впереди.",
      text: `Верно ${score} из ${total}. Начните с разбора ошибок, затем повторите карточки и возвращайтесь к письму.`,
    };
  }

  window.FormaAcademic = window.FormaTrainerEngine.createTrainer({
    id: "academic",
    root: "#trainer-academic",
    storageKey: "forma-academic-v1",
    units: [
      { key: "unit1", kicker: "Unit 1", number: "01", label: "Слова и стиль" },
      { key: "unit3", kicker: "Unit 3", number: "03", label: "Key verbs" },
      { key: "all", kicker: "Весь курс", number: "auto", label: "Два блока" },
    ],
    defaultUnit: "unit1",
    defaultMode: "cards",
    modes: [
      {
        key: "cards",
        label: "Карточки",
        icon: "cards",
        hint: "Переворачивайте карточки и отмечайте то, что уже помните.",
      },
      {
        key: "quiz",
        label: "Тест",
        icon: "quiz",
        hint: "10 смешанных вопросов по выбранному блоку.",
      },
      {
        key: "lexis",
        label: "Лексика",
        icon: "spark",
        hint: "Три задания: перевод, пропуски и сопоставление с определением.",
      },
      {
        key: "write",
        label: "Письмо",
        icon: "pencil",
        hint: "Впишите академичный вариант или нужную форму слова.",
      },
      {
        key: "reference",
        label: "Шпаргалка",
        icon: "book",
        hint: "Все слова, значения и примеры выбранного блока в одном месте.",
      },
    ],
    cards: {
      items: cards,
      metaLabel: "Карточка",
      sourceLabel: "Карточка",
      unitLabel: "Карточки",
      itemForms: ["карточка", "карточки", "карточек"],
      perfectTitle: "Блок пройден.",
      frontPrompt: "Вспомните значение и пример",
      frontCta: "Показать ответ",
      backLabel: "Ответ",
      asideText:
        "Отмечайте «Знаю», когда можете объяснить значение и вспомнить пример. «Шпаргалка» поможет вернуться к деталям.",
    },
    quiz: {
      bank: quiz,
      length: 10,
      playingTitle: "Выберите правильный вариант",
      start: {
        kicker: "Тест · 10 вопросов",
        title: "Проверьте, что звучит академично.",
        lead: "10 вопросов по выбранному блоку: значения слов, формальный стиль, ключевые глаголы и устойчивые сочетания.",
        chips: ["Лексика", "Стиль", "Key verbs"],
        buttonLabel: "Начать тест",
        note: "10 вопросов · примерно 3 минуты",
        visual: {
          kind: "quiz",
          kicker: "Раунд",
          number: "10",
          caption: "вопросов<br>примерно 3 минуты",
          extra:
            '<div class="visual-stack">' +
            '<span class="visual-option"><i>A</i> conduct</span>' +
            '<span class="visual-option"><i>B</i> establish</span>' +
            '<span class="visual-option"><i>C</i> provide</span>' +
            "</div>",
        },
      },
      resultCopy: quizResultCopy,
    },
    writing: {
      bank: writing,
      length: 10,
      kicker: "Письменная практика",
      playingTitle: "Впишите ответ",
      answerLabel: "Ответ",
      placeholder: "Слово или фраза",
      start: {
        kicker: "Письмо · 10 заданий",
        title: "Впишите академичный вариант.",
        lead: "10 коротких заданий: формальные эквиваленты, формы слов и ключевые глаголы. В некоторых заданиях нужно выбрать слово, а в некоторых — изменить форму.",
        chips: ["Формальный стиль", "Word family", "Key verbs"],
        buttonLabel: "Начать письмо",
        note: "10 заданий · примерно 4 минуты",
        visual: {
          kind: "write",
          kicker: "Письмо",
          number: "10",
          caption: "коротких<br>заданий",
          extra:
            '<div class="visual-stack">' +
            '<span class="visual-field"><span>in short →</span><i></i></span>' +
            '<span class="visual-field"><span>try →</span><i></i></span>' +
            "</div>",
        },
      },
      resultCopy: writingResultCopy,
    },
    lexis: {
      hub: {
        kicker: "Лексика · тренировка",
        title: "Три способа проверить слова.",
        lead: "Выберите формат: найти перевод, вставить нужное слово в предложение или сопоставить слово с английским определением.",
      },
      translation: {
        items: translationCards,
        groups: translationGroups,
        length: 10,
      },
      gap: {
        bank: writing,
        length: 10,
      },
      match: {
        items: definitionCards,
        pairs: 5,
      },
    },
    reference: {
      searchPlaceholder: "Найти слово, значение или пример",
    },
  });
})();
