import { a0 as ensure_array_like, t as pop, p as push } from './index-CmNEu-0B.js';
import { R as ReferralBranding } from './ReferralBranding-9pfTHysc.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import './index3-DAW8tF1Y.js';

const BASE_URL = "http://localhost:3000"?.trim() || "http://localhost:3000";
function _page($$payload, $$props) {
  push();
  let canSubmit;
  const screeningQuestions = [
    "Dizziness or nausea?",
    "Excessive fatigue?",
    "Difficulty concentrating or maintaining attention?",
    "Episodes of blurred vision or visual disturbances?",
    "Trouble with coordination or unsteadiness on your feet?",
    "Drowsiness?",
    "Any other impairment which may affect your work or daily activities?"
  ];
  let answers = Array(screeningQuestions.length).fill(null);
  let isSubmitting = false;
  canSubmit = answers.every((v) => v !== null);
  const each_array = ensure_array_like(screeningQuestions);
  $$payload.out += `<div class="form-screen">`;
  ReferralBranding($$payload, {
    accessCode: sessionStorage.getItem("accessCode"),
    baseUrl: BASE_URL
  });
  $$payload.out += `<!----> <div class="card form-card"><h2 class="typo-title">Questionnaire</h2> <h2 class="subtitle typo-subtitle">In the past two weeks, have you experienced:</h2> <!--[-->`;
  for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
    let q = each_array[$$index];
    let i = $$index;
    $$payload.out += `<div class="question-row"><span class="typo-body">${escape_html(q)}</span> <label class="typo-body radio-align"><input type="radio"${attr("checked", answers[i] === true, true)}${attr("value", true)}> Yes</label> <label class="typo-body radio-align"><input type="radio"${attr("checked", answers[i] === false, true)}${attr("value", false)}> No</label></div>`;
  }
  $$payload.out += `<!--]--> <button class="button typo-button center-button"${attr("disabled", !canSubmit || isSubmitting, true)}>${escape_html("Submit")}</button> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]-->`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-BqFS9zQ9.js.map
