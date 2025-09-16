import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import { t as pop, p as push } from './index-CmNEu-0B.js';

function _page($$payload, $$props) {
  push();
  let firstName = "";
  let lastName = "";
  let email = "";
  let role = "";
  let company = "";
  let message = "";
  $$payload.out += `<div class="form-screen"><div class="top-bar"><div class="top-bar-left"><button class="button">← Home</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div></div> <div class="card form-card compact-form svelte-uy07lv"><h2 class="typo-subtitle" style="margin-bottom: 1rem;">Contact Us</h2> <form><div class="form-row svelte-uy07lv"><div class="form-group half-width svelte-uy07lv"><label class="input-label svelte-uy07lv">First Name</label> <input class="input-base typo-body svelte-uy07lv"${attr("value", firstName)} required></div> <div class="form-group half-width svelte-uy07lv"><label class="input-label svelte-uy07lv">Last Name</label> <input class="input-base typo-body svelte-uy07lv"${attr("value", lastName)} required></div></div> <div class="form-row svelte-uy07lv"><div class="form-group half-width svelte-uy07lv"><label class="input-label svelte-uy07lv">Email</label> <input class="input-base typo-body svelte-uy07lv" type="email"${attr("value", email)} required></div> <div class="form-group half-width svelte-uy07lv"><label class="input-label svelte-uy07lv">Role</label> <input class="input-base typo-body svelte-uy07lv"${attr("value", role)} required></div></div> <div class="form-group svelte-uy07lv"><label class="input-label svelte-uy07lv">Company</label> <input class="input-base typo-body svelte-uy07lv"${attr("value", company)}></div> <div class="form-group svelte-uy07lv"><label class="input-label svelte-uy07lv">Reason for Contact</label> <select class="input-base typo-body svelte-uy07lv" required><option value="New Client">New Client</option><option value="Customer Support">Customer Support</option><option value="General Enquiry">General Enquiry</option></select></div> <div class="form-group svelte-uy07lv"><label class="input-label svelte-uy07lv">Additional Information</label> <textarea class="input-base typo-body svelte-uy07lv" rows="3">`;
  const $$body = escape_html(message);
  if ($$body) {
    $$payload.out += `${$$body}`;
  }
  $$payload.out += `</textarea></div> <button class="button typo-button center-button svelte-uy07lv" type="submit">Submit Enquiry</button></form></div></div>`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-DpSKljKv.js.map
