import { a0 as ensure_array_like, $ as stringify, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  data.userCategory;
  const isAdmin = data.isAdmin;
  const isApprover = data.isApprover;
  console.log("Dashboard frontend data:", data);
  console.log("isApprover value:", isApprover);
  let employees = [];
  let filteredEmployees = [];
  let searchTerm = "";
  function formatDateTimeDDMMYYYY_HHMM(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, "0");
    const mins = String(d.getMinutes()).padStart(2, "0");
    return `${day}-${month}-${year} ${hours}:${mins}`;
  }
  function formatInteractionDate(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, "0");
    const mins = String(d.getMinutes()).padStart(2, "0");
    return `${day}-${month}-${year} ${hours}:${mins}`;
  }
  function formatDateDDMMYYYY(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  }
  function isLastEmployee(emp, idx) {
    return idx === employees.length - 1;
  }
  function getSeverityClass(level) {
    if (!level) return "Unknown";
    if (level === "Minor") return "Minor";
    else if (level === "Moderate") return "Moderate";
    else if (level === "Major") return "Major";
    return "Unknown";
  }
  function severityPriority(level) {
    switch (level) {
      case "Major":
        return 3;
      case "Moderate":
        return 2;
      case "Minor":
        return 1;
      default:
        return 0;
    }
  }
  function getStatusForMostRecentDate(emp) {
    if (!emp.last_use_date && !(emp.status === "report-sent" || emp.status === "consult-sent" || emp.status === "awaiting-employer-ok")) {
      return null;
    }
    if (!emp.interactions || emp.interactions.length === 0) {
      return {
        cssClass: "fit-for-duty",
        text: "Fit for Duty"
      };
    }
    if (!emp.last_use_date) {
      return null;
    }
    const empDateMs = new Date(emp.last_use_date).getTime();
    if (isNaN(empDateMs)) {
      return null;
    }
    const latest = emp.interactions.filter((itx) => {
      if (!itx.timestamp) return false;
      const itxMs = new Date(itx.timestamp).getTime();
      if (isNaN(itxMs)) return false;
      return Math.abs(empDateMs - itxMs) <= 1e3;
    });
    if (latest.length === 0) {
      return {
        cssClass: "fit-for-duty",
        text: "Fit for Duty"
      };
    }
    let maxPri = 0;
    let maxLevel = "Minor";
    for (const itx of latest) {
      const lv = itx.level || "Unknown";
      const p = severityPriority(lv);
      if (p > maxPri) {
        maxPri = p;
        maxLevel = lv;
      }
    }
    if (maxLevel === "Moderate") {
      return {
        cssClass: "fit-with-precautions",
        text: "Fit with Precautions"
      };
    } else if (maxLevel === "Major") {
      return {
        cssClass: "unfit-for-duty",
        text: "Unfit for Duty"
      };
    } else {
      return {
        cssClass: "fit-for-duty",
        text: "Fit for Duty"
      };
    }
  }
  function statusClass(emp) {
    const s = getStatusForMostRecentDate(emp);
    return s ? s.cssClass : "";
  }
  function statusText(emp) {
    const s = getStatusForMostRecentDate(emp);
    return s ? s.text : "";
  }
  function drugA(itx) {
    if (!itx.selected_drugs) return "";
    const splitted = itx.selected_drugs.split(",");
    return splitted[0] ? splitted[0].trim() : "";
  }
  function drugB(itx) {
    if (!itx.selected_drugs) return "";
    const splitted = itx.selected_drugs.split(",");
    return splitted[1] ? splitted[1].trim() : "";
  }
  const each_array = ensure_array_like(filteredEmployees);
  $$payload.out += `<div class="top-bar"><div class="top-bar-left">`;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right">`;
  if (isAdmin) {
    $$payload.out += "<!--[-->";
    $$payload.out += `<button class="button">Admin Tools</button>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> <button class="button">Log Out</button></div></div> <div class="content-container svelte-1orjjdb"><div class="employer-panel"><h2 class="typo-subtitle">Referrals</h2> <div class="table-section svelte-1orjjdb"><div class="table-header-bar svelte-1orjjdb"><div class="search-filter-group svelte-1orjjdb"><input type="text" placeholder="Search..." class="input-base search-input typo-body svelte-1orjjdb"${attr("value", searchTerm)}> <button class="button small">Filter</button></div> <div class="button-group svelte-1orjjdb">`;
  if (isApprover) {
    $$payload.out += "<!--[-->";
    $$payload.out += `<button class="button small">Approvals</button>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> <button class="button small">Assessments</button> <button class="button small">New Referral</button></div></div> <div class="table-container svelte-1orjjdb"><table class="employer-table svelte-1orjjdb"><thead><tr><th class="typo-body svelte-1orjjdb"></th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Patient Name</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Company</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Role</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Site</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Email</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Date of Birth</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Last Use Date</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Status</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Stage</th><th class="sortable typo-body svelte-1orjjdb"${attr("data-sort", "")}>Access Code</th><th class="typo-body button-cell svelte-1orjjdb"></th></tr></thead><tbody><!--[-->`;
  for (let idx = 0, $$length = each_array.length; idx < $$length; idx++) {
    let emp = each_array[idx];
    $$payload.out += `<tr><td class="button-cell svelte-1orjjdb">`;
    if (emp.can_submit) {
      $$payload.out += "<!--[-->";
      $$payload.out += `<span style="color: green; font-size: 2em; text-shadow: 0 0 8px limegreen;">●</span>`;
    } else {
      $$payload.out += "<!--[!-->";
      $$payload.out += `<span style="color: red; font-size: 2em; text-shadow: 0 0 8px crimson;">●</span>`;
    }
    $$payload.out += `<!--]--></td><td class="typo-body svelte-1orjjdb"${attr("title", `${stringify(emp.first_name)} ${stringify(emp.last_name)}`)}><a${attr("href", `/history?referral=${stringify(emp.first_name)} ${stringify(emp.last_name)}`)} class="referral-link svelte-1orjjdb">${escape_html(emp.first_name)} ${escape_html(emp.last_name)}</a></td><td class="typo-body svelte-1orjjdb"${attr("title", emp.company)}>${escape_html(emp.company)}</td><td class="typo-body svelte-1orjjdb"${attr("title", emp.role)}>${escape_html(emp.role)}</td><td class="typo-body svelte-1orjjdb"${attr("title", emp.site)}>${escape_html(emp.site)}</td><td class="typo-body svelte-1orjjdb"${attr("title", emp.email)}>${escape_html(emp.email)}</td><td class="typo-body svelte-1orjjdb"${attr("title", formatDateDDMMYYYY(emp.date_of_birth))}>${escape_html(formatDateDDMMYYYY(emp.date_of_birth))}</td><td class="typo-body svelte-1orjjdb"${attr("title", formatDateTimeDDMMYYYY_HHMM(emp.last_use_date))}>${escape_html(formatDateTimeDDMMYYYY_HHMM(emp.last_use_date))}</td><td class="typo-body status-cell svelte-1orjjdb"${attr("title", emp.last_use_date || emp.status === "report-sent" || emp.status === "consult-sent" || emp.status === "awaiting-employer-ok" ? statusText(emp) : "—")}>`;
    if (emp.last_use_date || emp.status === "report-sent" || emp.status === "consult-sent" || emp.status === "awaiting-employer-ok") {
      $$payload.out += "<!--[-->";
      $$payload.out += `<span${attr("class", `severity-pill ${stringify(statusClass(emp))} typo-body svelte-1orjjdb`)}>${escape_html(statusText(emp))}</span>`;
    } else {
      $$payload.out += "<!--[!-->";
      $$payload.out += `—`;
    }
    $$payload.out += `<!--]--></td><td class="typo-body phase-status-cell svelte-1orjjdb"${attr("title", `Phase Status from most recent history record: ${stringify(emp.phase_status || "—")}`)}>${escape_html(emp.phase_status || "—")}</td><td class="typo-body svelte-1orjjdb"${attr("title", emp.access_code || "—")}>${escape_html(emp.access_code || "—")}</td><td class="button-cell svelte-1orjjdb"><button class="button small">Actions</button></td></tr> `;
    if (emp.showInteractions) {
      $$payload.out += "<!--[-->";
      $$payload.out += `<tr${attr("class", isLastEmployee(emp, idx) ? "last-dropdown" : "")}><td colspan="13" class="interaction-details svelte-1orjjdb"><div class="slide-container"><div class="inner-slide">`;
      if (emp.interactions && emp.interactions.length > 0) {
        $$payload.out += "<!--[-->";
        const each_array_1 = ensure_array_like(emp.interactions);
        $$payload.out += `<table class="interaction-table no-bottom-border"><thead><tr><th class="typo-body svelte-1orjjdb">Interaction</th><th class="typo-body svelte-1orjjdb">Severity</th><th class="typo-body svelte-1orjjdb">Interaction Date</th></tr></thead><tbody><!--[-->`;
        for (let $$index = 0, $$length2 = each_array_1.length; $$index < $$length2; $$index++) {
          let itx = each_array_1[$$index];
          $$payload.out += `<tr><td class="typo-body svelte-1orjjdb">`;
          if (itx.selected_drugs?.includes(",")) {
            $$payload.out += "<!--[-->";
            $$payload.out += `<div class="drug-pair"><span class="drug-name">${escape_html(drugA(itx))}</span> <div class="stacked-arrows"><span class="arrow-top">→</span> <span class="arrow-bottom">←</span></div> <span class="drug-name">${escape_html(drugB(itx))}</span></div>`;
          } else {
            $$payload.out += "<!--[!-->";
            $$payload.out += `<span class="drug-name">${escape_html(drugA(itx))}</span>`;
          }
          $$payload.out += `<!--]--></td><td class="svelte-1orjjdb"><span${attr("class", `severity-pill ${stringify(getSeverityClass(itx.level))} svelte-1orjjdb`)}>${escape_html(itx.level)}</span></td><td class="typo-body svelte-1orjjdb">${escape_html(formatInteractionDate(itx.timestamp))}</td></tr>`;
        }
        $$payload.out += `<!--]--></tbody></table>`;
      } else {
        $$payload.out += "<!--[!-->";
        if (emp.interactions && emp.interactions.length === 0) {
          $$payload.out += "<!--[-->";
          $$payload.out += `<p class="typo-body">No interactions found.</p>`;
        } else {
          $$payload.out += "<!--[!-->";
          $$payload.out += `<p class="typo-body">Loading interactions...</p>`;
        }
        $$payload.out += `<!--]-->`;
      }
      $$payload.out += `<!--]--></div></div></td></tr>`;
    } else {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]-->`;
  }
  $$payload.out += `<!--]--></tbody></table></div></div></div></div> `;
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
//# sourceMappingURL=_page.svelte-BmVp59F9.js.map
