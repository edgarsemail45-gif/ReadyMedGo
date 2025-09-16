import { a0 as ensure_array_like, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  let providers = [];
  let clients = [];
  let providerClients = [];
  const each_array = ensure_array_like(providers);
  const each_array_1 = ensure_array_like(clients);
  const each_array_2 = ensure_array_like(providerClients);
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Admin</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container"><div class="employer-panel"><h2 class="typo-subtitle pb-5">Assign Clients to Providers</h2> <div class="dropdowns-container svelte-9s205f"><div class="form-group svelte-9s205f"><label class="typo-body">Select Provider</label> <select class="input-base provider-select svelte-9s205f"><option value="">-- Choose --</option><!--[-->`;
  for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
    let p = each_array[$$index];
    $$payload.out += `<option${attr("value", p.id)}>${escape_html(p.company_name)}</option>`;
  }
  $$payload.out += `<!--]--></select></div> <div class="form-group svelte-9s205f"><label class="typo-body">Select Client</label> <select class="input-base client-select svelte-9s205f"><option value="">-- Choose --</option><!--[-->`;
  for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
    let c = each_array_1[$$index_1];
    $$payload.out += `<option${attr("value", c.id)}>${escape_html(c.company_name)}</option>`;
  }
  $$payload.out += `<!--]--></select></div></div> <div class="form-group"><button class="button"${attr("disabled", true, true)}>Assign Client to Provider</button></div> <h2 class="typo-subtitle pt-5 pb-5">Provider Company - Client Company Relationships</h2> <div class="table-section svelte-9s205f"><div class="table-container svelte-9s205f"><table class="employer-table"><thead><tr><th class="sortable typo-body svelte-9s205f"${attr("data-sort", "")}>Provider</th><th class="sortable typo-body svelte-9s205f"${attr("data-sort", "")}>Client</th><th class="sortable typo-body svelte-9s205f"${attr("data-sort", "")}>Assigned Date</th><th class="typo-body button-cell svelte-9s205f">Actions</th></tr></thead><tbody><!--[-->`;
  for (let $$index_2 = 0, $$length = each_array_2.length; $$index_2 < $$length; $$index_2++) {
    let relationship = each_array_2[$$index_2];
    $$payload.out += `<tr><td class="typo-body">${escape_html(relationship.provider_name)}</td><td class="typo-body">${escape_html(relationship.client_name)}</td><td class="typo-body">${escape_html(relationship.assigned_date ? new Date(relationship.assigned_date).toLocaleDateString() : "N/A")}</td><td class="button-cell svelte-9s205f"><button class="button small danger svelte-9s205f">Remove</button></td></tr>`;
  }
  $$payload.out += `<!--]--></tbody></table></div></div></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> <div style="height: 100px;"></div>`;
  bind_props($$props, { data });
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-CdwlWTcc.js.map
