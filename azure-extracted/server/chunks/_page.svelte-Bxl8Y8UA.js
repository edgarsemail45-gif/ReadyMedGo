import { Y as store_get, a0 as ensure_array_like, Z as unsubscribe_stores, t as pop, p as push } from './index-CmNEu-0B.js';
import { B as BottomBar } from './BottomBar-6TmCgZWF.js';
import { p as page } from './stores-D23J1_3U.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import './client-BaQyfDST.js';
import './exports-DAjI6ZSp.js';

function _page($$payload, $$props) {
  push();
  var $$store_subs;
  let preset;
  let companyName = "";
  if (preset && !companyName) companyName = preset;
  let parentCompanySearch = "";
  let parentCompanySuggestions = [];
  let selectedCategory = "client";
  let isProviderAdmin = false;
  preset = store_get($$store_subs ??= {}, "$page", page).url.searchParams.get("name");
  store_get($$store_subs ??= {}, "$page", page).url.searchParams.get("from") ?? "/createaccount";
  $$payload.out += `<div class="form-screen"><div class="top-bar"><div class="top-bar-left"><button class="button small">← Back</button></div></div> <div class="card form-card"><h2 class="typo-subtitle">Create Company</h2> <form><div class="form-group"><label class="typo-body">Company Name</label> <input class="input-base typo-body"${attr("value", companyName)} required></div> <div class="form-group"><label class="typo-body">Category</label> <select class="input-base typo-body svelte-pccvju"${attr("disabled", isProviderAdmin, true)} required><option value="client"${attr("selected", isProviderAdmin, true)}>Client</option>`;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></select></div> <div class="form-group"><label class="typo-body">Parent Company (Optional)</label> <div class="company-edit-container svelte-pccvju"><input class="input-base typo-body svelte-pccvju" placeholder="Type to search or create company"${attr("value", parentCompanySearch)}${attr("disabled", selectedCategory === "provider", true)}> `;
  if (parentCompanySuggestions.length > 0) {
    $$payload.out += "<!--[-->";
    const each_array = ensure_array_like(parentCompanySuggestions);
    $$payload.out += `<div class="suggestions svelte-pccvju"><!--[-->`;
    for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
      let suggestion = each_array[$$index];
      $$payload.out += `<div class="suggestion-item typo-body svelte-pccvju" tabindex="0" role="button">${escape_html(suggestion)}</div>`;
    }
    $$payload.out += `<!--]--></div>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div></div> <button class="button small typo-button center-button" type="submit">Save</button></form></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  BottomBar($$payload);
  $$payload.out += `<!---->`;
  if ($$store_subs) unsubscribe_stores($$store_subs);
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-Bxl8Y8UA.js.map
