(() => {
  const LEVEL = ['Too general', 'Just right', 'Too technical'];
  const EXPECT = ['Completely off', 'Somewhat matched', 'Spot on', 'Better than expected'];
  const NEW = ['Lots of new stuff', 'A few new things', 'Nothing new'];
  const USE = ['Yes', 'Maybe', 'No', 'Not relevant to my role'];
  const TRY = ['Code', 'Docs & writing', 'Data & dashboards', 'Automating chores', 'Something else'];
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

    stages: {
      general: 'General',
      day1:    'Day 1',
      day2:    'Day 2',
      wrap:    'Looking ahead',
    },

    questions: {
      role: { q: 'Your work is mostly…',
        o: ['Technical', 'Non-technical', 'A bit of both', { label: 'Prefer not to say', value: 'na' }] },
      seniority: { q: 'Seniority',
        o: ['Junior', 'Mid', 'Senior or above', { label: 'Prefer not to say', value: 'na' }] },
      lead: { q: 'Do you lead people?',
        o: ['Individual contributor', 'I lead people', { label: 'Prefer not to say', value: 'na' }] },
      prior: { q: 'Before the workshop, I had used…', hint: 'pick all that apply',
        o: ['Chat assistants (ChatGPT, Gemini…)', 'AI agents', 'Nothing really'] },
      attended: { q: 'Which days did you attend?', o: ['Day 1', 'Day 2'] },

      clarity: { q: 'How easy was it to follow?', hint: 'language, clarity',
        o: ['Very easy', 'Mostly easy', 'Sometimes hard', 'Hard'] },
      expect: { q: 'Did the content match your expectations?', o: EXPECT },
      slide_style: { q: 'Slide style you prefer',
        o: ['Classic static slides (PowerPoint-style)', 'Animated, interactive pages (like these)', "Don't mind"] },
      d1_slides: { q: 'The slides were…', o: ['Too simple', 'Just right', 'Too busy'] },
      theory_demo: { q: 'What was more useful?', o: ['Theory', 'The mix was right', 'Demos'] },

      d1_level: { q: 'Content level', o: LEVEL },
      d1_demo1_new: { q: 'Demo 1 · a studio dashboard built from three data files: did it teach you something?',
        hint: 'AGENTS.md + /dataviz, built live with Claude', o: NEW },
      d1_demo1_use: { q: 'Can you see yourself building a dashboard like this at work?', o: USE },
      d1_demo2_new: { q: 'Demo 2 · ember-hop browser game, fixed in the cloud: did it teach you something?',
        hint: 'GitHub issues + a remote cloud environment', o: NEW },
      d1_demo2_use: { q: 'Can you see yourself using agents in GitHub at work?', o: USE },
      d1_goal: { q: 'After Day 1, starting out with agentic AI feels…',
        o: ['Easy', 'Doable with help', 'Complicated', 'Not for me'] },

      d2_deleg_level: { q: 'Theory part: skills, agents & delegation · level', o: LEVEL },
      d2_local_level: { q: 'Local LLMs · level', o: LEVEL },
      d2_demo1_new: { q: 'Demo 1 · dropper game, built live with an agent: did it teach you something?',
        hint: 'C++, Lua integration, mesh creation, determinism & dashboard', o: NEW },
      d2_demo1_use: { q: 'Can you see yourself building a game like the dropper game with an agent at work?', o: USE },
      d2_demo2_new: { q: 'Demo 2 · Not Zelda: an AI agent writes quests: did it teach you something?',
        hint: 'Agent integration into an application', o: NEW },
      d2_demo2_use: { q: 'Can you see yourself adding an AI agent inside an app like Not Zelda at work?', o: USE },

      intent_work: { q: 'Assuming you get a company subscription, how likely are you to use agents in your work?',
        o: ['Definitely', 'Probably', 'Probably not', 'No'] },
      intent_life: { q: 'How likely are you to try agents in your personal life?',
        hint: 'hobby projects, admin, planning, learning',
        o: ['Definitely', 'Probably', 'Probably not', 'No'] },
      intent_more: { q: 'You already use agents. Will the workshop change how you use them?',
        o: ['Yes, a lot', 'Somewhat', 'Not really'] },
      try_first: { q: 'What would you try first?', hint: 'pick all that apply', o: TRY_FIRST, excl: 'Nothing yet' },
      try_first_more: { q: 'What would you use more of?', hint: 'pick all that apply', o: TRY },
      recommend: { q: 'Would you recommend this workshop to another team or studio?',
        o: ['Yes', 'Maybe', 'No'] },
    },
  };
})();
