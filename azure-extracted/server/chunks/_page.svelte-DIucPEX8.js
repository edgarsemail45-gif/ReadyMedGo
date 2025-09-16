import { a0 as ensure_array_like, $ as stringify, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import './client-BaQyfDST.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import './exports-DAjI6ZSp.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  const userCategory = data.userCategory;
  const isAdmin = data.isAdmin;
  let filteredHistoryRecords = [];
  let filterCriteria = {
    severity: "",
    case_status: "",
    case_type: "",
    referral_name: "",
    company: "",
    role: "",
    site: "",
    email: "",
    is_active: "",
    date_from: "",
    date_to: ""
  };
  let searchTerm = "";
  function formatDate(dateString) {
    if (!dateString) return "—";
    return new Date(dateString).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }
  function formatDateTime(dateString) {
    if (!dateString) return "—";
    return new Date(dateString).toLocaleString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  function getSeverityClass(severity) {
    if (!severity) return "";
    switch (severity.toLowerCase()) {
      case "minor":
        return "fit-for-duty";
      case "moderate":
        return "fit-with-precautions";
      case "major":
        return "unfit-for-duty";
      case "none":
        return "fit-for-duty";
      default:
        return "fit-for-duty";
    }
  }
  function getFFDStatus(severity) {
    if (!severity) return "—";
    switch (severity.toLowerCase()) {
      case "minor":
        return "Fit for Duty";
      case "moderate":
        return "Fit with Precautions";
      case "major":
        return "Unfit for Duty";
      case "none":
        return "Fit for Duty";
      default:
        return "Fit for Duty";
    }
  }
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Back to Dashboard</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container svelte-11h8kuc"><div class="employer-panel svelte-11h8kuc"><h2 class="typo-subtitle">Assessments</h2> <div class="table-section svelte-11h8kuc"><div class="table-header-bar svelte-11h8kuc"><div class="search-filter-group svelte-11h8kuc"><input type="text" placeholder="Search assessment records..." class="input-base search-input typo-body svelte-11h8kuc"${attr("value", searchTerm)}> <button class="button small">Filter</button></div> <div class="button-group svelte-11h8kuc">`;
  if (userCategory === "provider" || userCategory === "admin" && isAdmin) {
    $$payload.out += "<!--[-->";
    $$payload.out += `<button class="button small">Clinical Assessments</button>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div></div> <div class="table-container svelte-11h8kuc">`;
  {
    $$payload.out += "<!--[!-->";
    if (filteredHistoryRecords.length === 0) {
      $$payload.out += "<!--[-->";
      $$payload.out += `<div class="no-records svelte-11h8kuc"><p>No assessment records found.</p> `;
      if (Object.values(filterCriteria).some((v) => v)) {
        $$payload.out += "<!--[-->";
        $$payload.out += `<button class="button small">Clear Filters</button>`;
      } else {
        $$payload.out += "<!--[!-->";
      }
      $$payload.out += `<!--]--></div>`;
    } else {
      $$payload.out += "<!--[!-->";
      const each_array = ensure_array_like(filteredHistoryRecords);
      $$payload.out += `<table class="employer-table"><thead><tr><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Timestamp</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Referral Name</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Company</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Role</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Site</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Status</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Stage</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Type</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Retest Date</th><th class="sortable typo-body svelte-11h8kuc"${attr("data-sort", "")}>Active</th></tr></thead><tbody><!--[-->`;
      for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
        let record = each_array[$$index];
        $$payload.out += `<tr><td class="typo-body"${attr("title", formatDateTime(record.timestamp))}>${escape_html(formatDateTime(record.timestamp))}</td><td class="typo-body"${attr("title", record.referral_name || "—")}>${escape_html(record.referral_name || "—")}</td><td class="typo-body"${attr("title", record.company || "—")}>${escape_html(record.company || "—")}</td><td class="typo-body"${attr("title", record.role || "—")}>${escape_html(record.role || "—")}</td><td class="typo-body"${attr("title", record.site || "—")}>${escape_html(record.site || "—")}</td><td class="typo-body">`;
        if (record.severity) {
          $$payload.out += "<!--[-->";
          $$payload.out += `<span${attr("class", `severity-pill ${stringify(getSeverityClass(record.severity))} svelte-11h8kuc`)}>${escape_html(getFFDStatus(record.severity))}</span>`;
        } else {
          $$payload.out += "<!--[!-->";
          $$payload.out += `—`;
        }
        $$payload.out += `<!--]--></td><td class="typo-body"${attr("title", record.case_status || "—")}>${escape_html(record.case_status || "—")}</td><td class="typo-body"${attr("title", record.case_type || "—")}>${escape_html(record.case_type || "—")}</td><td class="typo-body"${attr("title", record.retest_date || "—")}>${escape_html(record.retest_date ? formatDate(record.retest_date) : "—")}</td><td class="typo-body"><span${attr("class", `active-status ${stringify(record.is_active ? "active" : "inactive")} svelte-11h8kuc`)}>${escape_html(record.is_active ? "Active" : "Inactive")}</span></td></tr>`;
      }
      $$payload.out += `<!--]--></tbody></table>`;
    }
    $$payload.out += `<!--]-->`;
  }
  $$payload.out += `<!--]--></div></div></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]-->`;
  bind_props($$props, { data });
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-DIucPEX8.js.map
