import { a0 as ensure_array_like, t as pop, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let firstName = "";
  let lastName = "";
  let email = "";
  let role = "";
  let siteSearch = "";
  let siteSuggestions = [];
  let dateOfBirth = "";
  let emailReferral = false;
  let userCompany = "";
  $$payload.out += `<div class="form-screen referral-screen svelte-1stp476"><div class="top-bar"><div class="top-bar-left"><button class="button">← Dashboard</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="card form-card svelte-1stp476"><h2 class="typo-subtitle">Generate Referral</h2> <form><div class="form-group svelte-1stp476"><label class="typo-body input-label svelte-1stp476" for="firstName">First Name</label> <input id="firstName" class="input-base typo-body svelte-1stp476"${attr("value", firstName)} required></div> <div class="form-group svelte-1stp476"><label class="typo-body input-label svelte-1stp476" for="lastName">Last Name</label> <input id="lastName" class="input-base typo-body svelte-1stp476"${attr("value", lastName)} required></div> <div class="form-group svelte-1stp476"><label class="typo-body input-label svelte-1stp476" for="email">Email</label> <input id="email" class="input-base typo-body svelte-1stp476" type="email"${attr("value", email)} required></div> <div class="form-group svelte-1stp476"><label class="typo-body input-label svelte-1stp476" for="role">Role</label> <input id="role" class="input-base typo-body svelte-1stp476"${attr("value", role)}></div> <div class="form-group svelte-1stp476"><label class="typo-body input-label svelte-1stp476" for="site">Site</label> `;
  {
    $$payload.out += "<!--[!-->";
    $$payload.out += `<div class="site-input-wrapper"><input id="site" class="input-base typo-body svelte-1stp476"${attr("placeholder", "Type to search existing sites")}${attr("value", siteSearch)}${attr("disabled", false, true)}> `;
    {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--></div> `;
    if (siteSuggestions.length > 0) {
      $$payload.out += "<!--[-->";
      const each_array_1 = ensure_array_like(siteSuggestions);
      $$payload.out += `<div class="suggestions svelte-1stp476"><!--[-->`;
      for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
        let suggestion = each_array_1[$$index_1];
        $$payload.out += `<div class="suggestion-item typo-body svelte-1stp476" tabindex="0" role="button">${escape_html(suggestion)}</div>`;
      }
      $$payload.out += `<!--]--></div>`;
    } else {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]-->`;
  }
  $$payload.out += `<!--]--></div> <div class="form-group svelte-1stp476"><label class="typo-body input-label svelte-1stp476" for="dateOfBirth">Date of Birth</label> <input id="dateOfBirth" class="input-base typo-body svelte-1stp476" type="date"${attr("value", dateOfBirth)} required></div> <div class="form-group svelte-1stp476"><label class="typo-body input-label svelte-1stp476" for="company">Company</label> `;
  {
    $$payload.out += "<!--[!-->";
    $$payload.out += `<input id="company" class="input-base typo-body svelte-1stp476"${attr("value", userCompany)} readonly required>`;
  }
  $$payload.out += `<!--]--></div> <div class="form-group svelte-1stp476"><label class="input-label">Email Options</label> <div class="checkbox-field svelte-1stp476"><label class="checkbox-label svelte-1stp476"><input type="checkbox"${attr("checked", emailReferral, true)} class="svelte-1stp476"> <span class="checkbox-text svelte-1stp476">Email tool to referral</span></label></div></div> <button class="button small typo-button center-button" type="submit">Create Referral</button></form></div></div>`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-irPAi27I.js.map
