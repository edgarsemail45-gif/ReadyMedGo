import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import { t as pop, p as push } from './index-CmNEu-0B.js';

function _page($$payload, $$props) {
  push();
  let password = "";
  let confirmPassword = "";
  $$payload.out += `<div class="form-screen"><div class="card form-card"><h2 class="typo-subtitle">Reset Password</h2> <form><div class="form-group"><label class="typo-body">New Password</label> <div class="password-wrapper svelte-1pmjgil"><input class="input-base typo-body"${attr("type", "password")}${attr("value", password)} required> <button type="button" class="button small-button svelte-1pmjgil">${escape_html("Show")}</button></div></div> <div class="form-group"><label class="typo-body">Confirm Password</label> <input class="input-base typo-body"${attr("type", "password")}${attr("value", confirmPassword)} required></div> <button class="button typo-button center-button" type="submit">Set New Password</button></form></div></div>`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-Y_9nGydl.js.map
