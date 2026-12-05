// One place to configure the survey.
// ENDPOINT: the Apps Script web-app URL (…/exec). Empty = answers stay in this browser only (local testing).
window.SURVEY_CONFIG = {
  ENDPOINT: "https://script.google.com/macros/s/AKfycbxP3QFRpzNyr_d-cJlF7b6X7Ga1cxPlAwTci5JiaBC0syrJ0g0jFzvx8CnM0TOSfnHs/exec",
  // Bump this if you reuse the page for another workshop, so old browser state is not restored.
  SURVEY_ID: "agentic-ws-2026-12",
  // Your public LinkedIn profile URL. Shown as "write me a LinkedIn recommendation". Empty = hidden.
  LINKEDIN_PROFILE: "",
  // Where people can ask for their testimonial to be removed. Empty = generic "contact Csaba" text.
  CONTACT_EMAIL: "",
};
