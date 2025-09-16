import { a0 as ensure_array_like, $ as stringify, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let companySearchTerm = "";
  let userSearchTerm = "";
  let siteSearchTerm = "";
  let data = $$props["data"];
  let user = data.user;
  let filteredCompanies = [];
  let filteredSites = [];
  let filteredUsers = [];
  function formatDateShort(dateString) {
    if (!dateString) return "-";
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "-";
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }
  const each_array_2 = ensure_array_like(filteredCompanies);
  const each_array_3 = ensure_array_like(filteredSites);
  const each_array_4 = ensure_array_like(filteredUsers);
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button svelte-1gfhqs7">← Dashboard</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right">`;
  if (user.is_admin) {
    $$payload.out += "<!--[-->";
    $$payload.out += `<div class="more-menu-container"><button class="button small more-button svelte-1gfhqs7">More ▼</button> `;
    {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--></div>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> <button class="button svelte-1gfhqs7">Log Out</button></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> <div class="content-container"><div class="employer-panel"><h2 class="typo-subtitle pb-5">Companies</h2> <div class="table-section svelte-1gfhqs7"><div class="table-header-bar"><div class="button-group"><input type="text" placeholder="Search companies..." class="input-base search-input typo-body"${attr("value", companySearchTerm)}></div> <div class="button-group" style="gap: 0.5rem;"><button class="button small svelte-1gfhqs7">Filter</button> <button class="button small svelte-1gfhqs7">New Company</button></div></div> <div class="table-container svelte-1gfhqs7"><table class="employer-table"><thead><tr><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Company Name</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Company Access Code</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Category</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Usage</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Users</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Referrals</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Created</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Parent Company</th><th class="typo-body">Approval Required</th><th class="typo-body button-cell"></th></tr></thead><tbody><!--[-->`;
  for (let $$index_2 = 0, $$length = each_array_2.length; $$index_2 < $$length; $$index_2++) {
    let comp = each_array_2[$$index_2];
    $$payload.out += `<tr><td class="typo-body">${escape_html(comp.company)}</td><td class="typo-body">${escape_html(comp.access_code || "-")}</td><td class="typo-body">${escape_html(comp.category || "-")}</td><td class="typo-body">${escape_html(comp.usage)}</td><td class="typo-body">${escape_html(comp.user_count)}</td><td class="typo-body">${escape_html(comp.referral_count)}</td><td class="typo-body">${escape_html(comp.created_at ? new Date(comp.created_at).toLocaleDateString() : "-")}</td><td class="typo-body">${escape_html(comp.parent_company_name || "-")}</td><td class="typo-body">${escape_html(comp.approval_required_for_retest ? "Yes" : "No")}</td><td class="button-cell"><button class="button small svelte-1gfhqs7">Actions</button></td></tr>`;
  }
  $$payload.out += `<!--]--></tbody></table></div></div> <h2 class="typo-subtitle pt-5 pb-5">Sites</h2> <div class="table-section svelte-1gfhqs7"><div class="table-header-bar"><div class="button-group"><input type="text" placeholder="Search sites..." class="input-base search-input typo-body"${attr("value", siteSearchTerm)}></div> <div class="button-group" style="gap: 0.5rem;"><button class="button small svelte-1gfhqs7">Filter</button> <button class="button small svelte-1gfhqs7">New Site</button></div></div> <div class="table-container svelte-1gfhqs7"><table class="employer-table"><thead><tr><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Site Name</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Company</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Address</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>City</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>State</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Status</th><th class="typo-body button-cell"></th></tr></thead><tbody><!--[-->`;
  for (let $$index_3 = 0, $$length = each_array_3.length; $$index_3 < $$length; $$index_3++) {
    let site = each_array_3[$$index_3];
    $$payload.out += `<tr><td class="typo-body">${escape_html(site.name)}</td><td class="typo-body">${escape_html(site.client_name)}</td><td class="typo-body">${escape_html(site.address || "-")}</td><td class="typo-body">${escape_html(site.city || "-")}</td><td class="typo-body">${escape_html(site.state || "-")}</td><td class="typo-body"><span${attr("class", `status-badge ${stringify(site.is_active ? "active" : "inactive")} svelte-1gfhqs7`)}>${escape_html(site.is_active ? "Active" : "Inactive")}</span></td><td class="button-cell"><button class="button small svelte-1gfhqs7">Actions</button></td></tr>`;
  }
  $$payload.out += `<!--]--></tbody></table></div></div></div></div> <div class="users-table-page-wrapper svelte-1gfhqs7"><h2 class="typo-subtitle pt-5 pb-5">Users</h2> <div class="table-section users-table-section svelte-1gfhqs7"><div class="table-header-bar svelte-1gfhqs7"><div class="button-group"><input type="text" placeholder="Search users..." class="input-base search-input typo-body"${attr("value", userSearchTerm)}></div> <div class="button-group" style="gap: 0.5rem;"><button class="button small svelte-1gfhqs7">Filter</button> <button class="button small svelte-1gfhqs7">New User</button></div></div> <div class="table-container svelte-1gfhqs7"><table class="employer-table svelte-1gfhqs7"><thead><tr class="typo-body"><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>First</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Last</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Username</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>DOB</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Role</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Site</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Company</th><th class="sortable typo-body svelte-1gfhqs7"${attr("data-sort", "")}>Email</th><th class="typo-body svelte-1gfhqs7">2FA</th><th class="typo-body svelte-1gfhqs7">Approver</th><th class="typo-body svelte-1gfhqs7">Notify</th><th class="typo-body button-cell svelte-1gfhqs7"></th></tr></thead><tbody><!--[-->`;
  for (let $$index_4 = 0, $$length = each_array_4.length; $$index_4 < $$length; $$index_4++) {
    let u = each_array_4[$$index_4];
    $$payload.out += `<tr><td class="typo-body svelte-1gfhqs7">${escape_html(u.first_name)}</td><td class="typo-body svelte-1gfhqs7">${escape_html(u.last_name)}</td><td class="typo-body svelte-1gfhqs7">${escape_html(u.username)}</td><td class="typo-body svelte-1gfhqs7">${escape_html(formatDateShort(u.date_of_birth))}</td><td class="typo-body svelte-1gfhqs7">${escape_html(u.role)}</td><td class="typo-body svelte-1gfhqs7">${escape_html(u.site || "-")}</td><td class="typo-body svelte-1gfhqs7">${escape_html(u.company)}</td><td class="typo-body svelte-1gfhqs7">${escape_html(u.email)}</td><td class="svelte-1gfhqs7"><input type="checkbox" disabled${attr("checked", u.two_factor_enabled, true)} class="svelte-1gfhqs7"></td><td class="svelte-1gfhqs7"><input type="checkbox" disabled${attr("checked", u.is_approver, true)} class="svelte-1gfhqs7"></td><td class="svelte-1gfhqs7"><input type="checkbox" disabled${attr("checked", u.notify_of_approvals, true)} class="svelte-1gfhqs7"></td><td class="button-cell svelte-1gfhqs7"><button class="button small svelte-1gfhqs7">Actions</button></td></tr>`;
  }
  $$payload.out += `<!--]--></tbody></table></div></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]-->`;
  bind_props($$props, { data });
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-CP6YACJX.js.map
