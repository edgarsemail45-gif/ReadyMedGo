import { a0 as ensure_array_like, t as pop, p as push } from './index-CmNEu-0B.js';
import { B as BottomBar } from './BottomBar-6TmCgZWF.js';
import './client-BaQyfDST.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import './exports-DAjI6ZSp.js';

function _page($$payload, $$props) {
  push();
  let username = "";
  let password = "";
  let confirmPassword = "";
  let companySearch = "";
  let companySuggestions = [];
  let role = "";
  let siteSearch = "";
  let siteSuggestions = [];
  let email = "";
  let dateOfBirth = "";
  let firstName = "";
  let lastName = "";
  let categoryOptions = [];
  let twoFactorEnabled = false;
  let loginNotifications = false;
  let isApprover = false;
  let notifyOfApprovals = false;
  const each_array = ensure_array_like(categoryOptions);
  $$payload.out += `<div class="form-screen"><div class="top-bar"><div class="top-bar-left"><button class="button small">← Admin</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button small">Log Out</button></div></div> <div class="card form-card compact-form svelte-1lukri"><h2 class="typo-subtitle" style="margin-bottom: 1rem;">Create New User</h2> <form><div class="form-row svelte-1lukri"><div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">First Name</label> <input class="input-base typo-body svelte-1lukri"${attr("value", firstName)} required></div> <div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Last Name</label> <input class="input-base typo-body svelte-1lukri"${attr("value", lastName)} required></div></div> <div class="form-row svelte-1lukri"><div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Role</label> <input class="input-base typo-body svelte-1lukri"${attr("value", role)}></div> <div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Category</label> <select class="input-base typo-body svelte-1lukri" required><option value="" disabled selected>Select a category</option><!--[-->`;
  for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
    let option = each_array[$$index];
    $$payload.out += `<option${attr("value", option)}>${escape_html(option)}</option>`;
  }
  $$payload.out += `<!--]--></select></div></div> <div class="form-group svelte-1lukri"><label class="input-label svelte-1lukri">Company</label> <div class="company-input-wrapper svelte-1lukri"><input class="input-base typo-body svelte-1lukri" placeholder="Type to search or create"${attr("value", companySearch)} required> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  if (companySuggestions.length > 0) {
    $$payload.out += "<!--[-->";
    const each_array_1 = ensure_array_like(companySuggestions);
    $$payload.out += `<div class="suggestions svelte-1lukri"><!--[-->`;
    for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
      let suggestion = each_array_1[$$index_1];
      $$payload.out += `<div class="suggestion-item typo-body svelte-1lukri" tabindex="0" role="button">${escape_html(suggestion)}</div>`;
    }
    $$payload.out += `<!--]--></div>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div></div> <div class="form-group svelte-1lukri"><label class="input-label svelte-1lukri">Site `;
  {
    $$payload.out += "<!--[-->";
    $$payload.out += `(requires company selection)`;
  }
  $$payload.out += `<!--]--></label> <div class="site-input-wrapper svelte-1lukri"><input class="input-base typo-body svelte-1lukri"${attr("placeholder", "Select a company first")}${attr("value", siteSearch)}${attr("disabled", true, true)}> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  if (siteSuggestions.length > 0) {
    $$payload.out += "<!--[-->";
    const each_array_2 = ensure_array_like(siteSuggestions);
    $$payload.out += `<div class="suggestions svelte-1lukri"><!--[-->`;
    for (let $$index_2 = 0, $$length = each_array_2.length; $$index_2 < $$length; $$index_2++) {
      let suggestion = each_array_2[$$index_2];
      $$payload.out += `<div class="suggestion-item typo-body svelte-1lukri" tabindex="0" role="button">${escape_html(suggestion)}</div>`;
    }
    $$payload.out += `<!--]--></div>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div></div> <div class="form-row svelte-1lukri"><div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Email</label> <input class="input-base typo-body svelte-1lukri" type="email"${attr("value", email)} required></div> <div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Date of Birth</label> <input class="input-base typo-body svelte-1lukri" type="date"${attr("value", dateOfBirth)} required></div></div> <div class="form-row svelte-1lukri"><div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Timezone</label> <select class="input-base typo-body svelte-1lukri" required><option value="America/Los_Angeles">UTC -8 (Los Angeles)</option><option value="America/Denver">UTC -7 (Denver)</option><option value="America/Chicago">UTC -6 (Chicago)</option><option value="America/New_York">UTC -5 (New York)</option><option value="UTC">UTC +0 (UTC)</option><option value="Europe/London">UTC +0 (London)</option><option value="Europe/Paris">UTC +1 (Paris)</option><option value="Europe/Berlin">UTC +1 (Berlin)</option><option value="Asia/Shanghai">UTC +8 (Shanghai)</option><option value="Australia/Perth">UTC +8 (Perth)</option><option value="Asia/Tokyo">UTC +9 (Tokyo)</option><option value="Australia/Sydney">UTC +10 (Sydney)</option><option value="Pacific/Auckland">UTC +12 (Auckland)</option></select></div> <div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Username</label> <input class="input-base typo-body svelte-1lukri"${attr("value", username)} required></div></div> <div class="form-row svelte-1lukri"><div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Approver</label> <div class="checkbox-field svelte-1lukri"><label class="checkbox-label svelte-1lukri"><input type="checkbox"${attr("checked", isApprover, true)} class="svelte-1lukri"> <span class="checkbox-text svelte-1lukri">Designate as approver</span></label></div></div> <div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Notifications</label> <div class="checkbox-field svelte-1lukri"><label class="checkbox-label svelte-1lukri"><input type="checkbox"${attr("checked", notifyOfApprovals, true)}${attr("disabled", true, true)} class="svelte-1lukri"> <span class="checkbox-text svelte-1lukri">Notify of approvals</span></label></div></div></div> <div class="form-row svelte-1lukri"><div class="form-group half-width svelte-1lukri"><label class="input-label svelte-1lukri">Password</label> <div class="password-wrapper svelte-1lukri"><input class="input-base typo-body svelte-1lukri"${attr("type", "password")}${attr("value", password)} required> <button type="button" class="button small svelte-1lukri">${escape_html("Show")}</button></div></div></div> <div class="form-group svelte-1lukri"><label class="input-label svelte-1lukri">Confirm Password</label> <input class="input-base typo-body svelte-1lukri"${attr("type", "password")}${attr("value", confirmPassword)} required></div> <div class="form-group svelte-1lukri"><label class="input-label svelte-1lukri">Two-Factor Authentication</label> <div class="checkbox-field svelte-1lukri"><label class="checkbox-label svelte-1lukri"><input type="checkbox"${attr("checked", twoFactorEnabled, true)} class="svelte-1lukri"> <span class="checkbox-text svelte-1lukri">Enable Two-Factor Authentication (2FA)</span></label></div></div> <div class="form-group svelte-1lukri"><label class="input-label svelte-1lukri">Email Notifications</label> <div class="checkbox-field svelte-1lukri"><label class="checkbox-label svelte-1lukri"><input type="checkbox"${attr("checked", loginNotifications, true)} class="svelte-1lukri"> <span class="checkbox-text svelte-1lukri">Send login code and reset password link by email</span></label></div></div> <button class="button small typo-button center-button svelte-1lukri" type="submit">Create Account</button></form></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  BottomBar($$payload);
  $$payload.out += `<!---->`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-BJnOcyau.js.map
