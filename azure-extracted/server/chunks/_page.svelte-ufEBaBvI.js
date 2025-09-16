import { a0 as ensure_array_like, t as pop, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let filtered;
  let clinicians = [];
  let searchTerm = "";
  function formatDate(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, "0")}-${(d.getMonth() + 1).toString().padStart(2, "0")}-${d.getFullYear()}`;
  }
  function formatDrugList(drugs) {
    if (Array.isArray(drugs)) return drugs.length ? drugs.join("; ") : "—";
    if (typeof drugs === "string") return drugs || "—";
    return "—";
  }
  filtered = clinicians.filter((c) => {
    const search = searchTerm.toLowerCase();
    return (c.full_name?.toLowerCase() ?? "").includes(search) || (c.company?.toLowerCase() ?? "").includes(search) || (c.status?.toLowerCase() ?? "").includes(search);
  });
  const each_array = ensure_array_like(filtered);
  $$payload.out += `<div class="top-bar"><div class="logo centered"><div class="logo" style="margin-right: 90px"><span>Ready</span>Med<span>Go</span></div></div> <button class="button">Log Out</button></div> <div class="content-container"><div class="employer-panel"><div class="table-header-bar"><input type="text" placeholder="Search clinical cases..."${attr("value", searchTerm)} class="input-base search-input typo-body"></div> <table class="employer-table"><thead><tr><th class="typo-body">Full Name</th><th class="typo-body">Status</th><th class="typo-body">Test Date</th><th class="typo-body">Drugs Entered</th><th class="typo-body">Recent Drugs</th><th class="typo-body">Fitness</th><th class="typo-body">Date of Birth</th><th class="typo-body">Company</th></tr></thead><tbody><!--[-->`;
  for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
    let c = each_array[$$index];
    $$payload.out += `<tr><td class="typo-body">${escape_html(c.full_name)}</td><td class="typo-body">${escape_html(c.status)}</td><td class="typo-body">${escape_html(formatDate(c.test_date))}</td><td class="drugs-entered typo-body">${escape_html(formatDrugList(c.drugs_entered))}</td><td class="recent-drugs typo-body">${escape_html(formatDrugList(c.recent_drugs))}</td><td class="typo-body">${escape_html(c.fitness_status)}</td><td class="typo-body">${escape_html(formatDate(c.date_of_birth))}</td><td class="typo-body">${escape_html(c.company)}</td></tr>`;
  }
  $$payload.out += `<!--]--></tbody></table></div></div>`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-ufEBaBvI.js.map
