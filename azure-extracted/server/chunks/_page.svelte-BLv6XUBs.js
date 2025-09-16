import { X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  let logs = [];
  let searchTerm = "";
  let startDate = "";
  let endDate = "";
  let sortField = "timestamp";
  logs.filter((log) => {
    const lowerSearch = searchTerm.toLowerCase();
    const isMatch = Object.values(log).some((val) => typeof val === "string" ? val.toLowerCase().includes(lowerSearch) : typeof val === "object" ? JSON.stringify(val).toLowerCase().includes(lowerSearch) : false);
    let dateInRange = true;
    const isViewingAsProviderAdmin = data.userCategory === "provider" && data.isAdmin;
    const isAdminAdminAction = log.user_category === "admin";
    return isMatch && dateInRange && !(isViewingAsProviderAdmin && isAdminAdminAction);
  }).sort((a, b) => {
    const valA = a[sortField];
    const valB = b[sortField];
    if (valA == null) return 1;
    if (valB == null) return -1;
    if (typeof valA === "string" && typeof valB === "string") {
      return valB.localeCompare(valA);
    }
    if (typeof valA === "number" && typeof valB === "number") {
      return valB - valA;
    }
    return 0;
  });
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Admin</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container"><h2 class="typo-subtitle pt-5 pb-5">Audit Trail</h2> <div class="employer-panel"><div class="table-section svelte-qb29o0"><div class="table-header-bar"><input type="text" class="input-base search-input typo-body" placeholder="Search audit logs..."${attr("value", searchTerm)}> <div class="button-group svelte-qb29o0"><div class="date-range-controls svelte-qb29o0"><input type="date" class="input-base date-input typo-body svelte-qb29o0"${attr("value", startDate)} placeholder="Start Date"> <span class="date-separator svelte-qb29o0">to</span> <input type="date" class="input-base date-input typo-body svelte-qb29o0"${attr("value", endDate)} placeholder="End Date"> <button class="button small">Apply Filter</button> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div> <button class="button small">Export Logs</button></div></div> <div class="table-container svelte-qb29o0">`;
  {
    $$payload.out += "<!--[-->";
    $$payload.out += `<p class="typo-body">Loading audit logs...</p>`;
  }
  $$payload.out += `<!--]--></div></div></div> <div style="height: 100px;"></div></div>`;
  bind_props($$props, { data });
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-BLv6XUBs.js.map
