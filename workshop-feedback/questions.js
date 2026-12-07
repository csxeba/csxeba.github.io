// ─────────────────────────────────────────────────────────────────────────────
// THIS IS THE FILE TO EDIT FOR A NEW WORKSHOP.
//
// Everything here is content: section and stage titles, question texts, hints
// and option lists. The generic engine (rendering, stages, skipping, saving,
// ARIA) stays in index.html; the endpoint and survey ID stay in config.js.
//
// Keeping a question `id` and its option values unchanged keeps the matching
// Google Sheet columns stable. Adding an option is safe; renaming an id or a
// stored value starts a new column. Options are either plain strings (the label
// is the stored value) or { label, value } pairs for friendly wording like
// "Prefer not to say" → `na`.
//
// The option sets below are shared by several questions, so wording lives once.
// ─────────────────────────────────────────────────────────────────────────────
(() => {
  const LEVEL = ['Too general', 'Just right', 'Too technical'];
  const EXPECT = ['Completely off', 'Somewhat matched', 'Spot on', 'Better than expected'];
  const NEW = ['Lots of new stuff', 'A few new things', 'Nothing new'];
  const USE = ['Yes', 'Maybe', 'No', 'Not relevant to my role'];
  // try_first keeps the four most distinct work areas plus a catch-all (F11).
  // These strings are stored verbatim in the sheet, so kept values keep their exact wording.
  const TRY = ['Code', 'Docs & writing', 'Data & dashboards', 'Automating chores', 'Something else'];
  // Non-agent users get the honest opt-out; it is exclusive. Only for try_first (D12).
  const TRY_FIRST = [...TRY, 'Nothing yet'];

  window.SURVEY_QUESTIONS = {
    lists: { LEVEL, EXPECT, NEW, USE, TRY },

    sections: {
      you:       { title: 'About you',    note: 'kept coarse on purpose' },
      presenter: { title: 'Presentation', note: 'roast welcome' },
      day1:      { title: 'Day 1',        note: 'basics · setup · first demos' },
      day2:      { title: 'Day 2',        note: 'in-depth' },
      ahead:     { title: 'Looking ahead', note: 'the part that matters' },
    },

    // Stage headings name the days/demos, so they are per-workshop content too.
    stages: {
      general: 'General',
      day1:    'Day 1',
      day2:    'Day 2',
      wrap:    'Looking ahead',
    },

    questions: {
      // ── About you ──────────────────────────────────────────────────────────
      role: { q: 'Your work is mostly…',
        o: ['Technical', 'Non-technical', 'A bit of both', { label: 'Prefer not to say', value: 'na' }] },
      seniority: { q: 'Seniority',
        o: ['Junior', 'Mid', 'Senior or above', { label: 'Prefer not to say', value: 'na' }] },
      lead: { q: 'Do you lead people?',
        o: ['Individual contributor', 'I lead people', { label: 'Prefer not to say', value: 'na' }] },
      prior: { q: 'Before the workshop, I had used…', hint: 'pick all that apply',
        o: ['Chat assistants (ChatGPT, Gemini…)', 'AI agents', 'Nothing really'] },
      attended: { q: 'Which days did you attend?', o: ['Day 1', 'Day 2'] },

      // ── Presentation ───────────────────────────────────────────────────────
      clarity: { q: 'How easy was it to follow?', hint: 'language, clarity',
        o: ['Very easy', 'Mostly easy', 'Sometimes hard', 'Hard'] },
      expect: { q: 'Did the content match your expectations?', o: EXPECT },
      slide_style: { q: 'Slide style you prefer',
        o: ['Classic static slides (PowerPoint-style)', 'Animated, interactive pages (like these)', "Don't mind"] },
      d1_slides: { q: 'The slides were…', o: ['Too simple', 'Just right', 'Too busy'] },
      theory_demo: { q: 'What was more useful?', o: ['Theory', 'The mix was right', 'Demos'] },

      // ── Day 1 ──────────────────────────────────────────────────────────────
      d1_level: { q: 'Content level', o: LEVEL },
      d1_demo1_new: { q: 'Demo 1 · a studio dashboard built from three data files: did it teach you something?',
        hint: 'AGENTS.md + /dataviz, built live with Claude', o: NEW },
      d1_demo1_use: { q: 'Can you see yourself building a dashboard like this at work?', o: USE },
      d1_demo2_new: { q: 'Demo 2 · the ember-hop browser game, fixed by an agent working in the cloud: did it teach you something?',
        hint: 'GitHub issues + a remote cloud environment', o: NEW },
      d1_demo2_use: { q: 'Can you see yourself fixing a project through GitHub issues with a cloud agent at work?', o: USE },
      d1_goal: { q: 'After Day 1, starting out with agentic AI feels…',
        o: ['Easy, I could start now', 'Doable with a bit of help', 'Still daunting', 'Not for me'] },

      // ── Day 2 ──────────────────────────────────────────────────────────────
      d2_deleg_level: { q: 'Theory part: skills, agents & delegation · level', o: LEVEL },
      d2_local_level: { q: 'Local LLMs · level', o: LEVEL },
      d2_demo1_new: { q: 'Demo 1 · dropper game: a drop-and-merge game (Suika-style) with round pieces, built live with an agent: did it teach you something?',
        hint: 'C++, Lua integration, mesh creation, determinism & dashboard', o: NEW },
      d2_demo1_use: { q: 'Can you see yourself building a game like the dropper game with an agent at work?', o: USE },
      d2_demo2_new: { q: 'Demo 2 · Not Zelda: a small town game where an AI agent writes quests inside the running app: did it teach you something?',
        hint: 'Agent integration into an application', o: NEW },
      d2_demo2_use: { q: 'Can you see yourself adding an AI agent inside an app like Not Zelda at work?', o: USE },

      // ── Looking ahead ──────────────────────────────────────────────────────
      // phrasing depends on prior experience
      intent_work: { q: 'Assuming you get a company subscription, how likely are you to use agents in your work?',
        o: ['Definitely', 'Probably', 'Probably not', 'No'] },
      intent_life: { q: 'How likely are you to try agents in your personal life?',
        hint: 'hobby projects, admin, planning, learning',
        o: ['Definitely', 'Probably', 'Probably not', 'No'] },
      // One question for everyone who already uses agents, at work or at home.
      intent_more: { q: 'You already use agents. Will the workshop change how you use them?',
        o: ['Yes, a lot', 'Somewhat', 'Not really'] },
      try_first: { q: 'What would you try first?', hint: 'pick all that apply', o: TRY_FIRST, excl: 'Nothing yet' },
      // Same list, but "first" is the wrong word for people who already use agents.
      try_first_more: { q: 'What would you use more of?', hint: 'pick all that apply', o: TRY },
      recommend: { q: 'Would you recommend this workshop to another team or studio?',
        o: ['Yes', 'Maybe', 'No'] },
      followup: { q: 'Interested in a follow-up?', hint: 'pick all that apply',
        o: ['Deep-dive on one topic', 'Office hours / Q&A', 'Another hands-on workshop', 'No thanks'] },
    },
  };
})();
