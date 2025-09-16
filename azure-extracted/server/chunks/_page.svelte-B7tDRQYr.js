import { V as head, a0 as ensure_array_like, $ as stringify, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import './client-BaQyfDST.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import './exports-DAjI6ZSp.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  data.userCategory;
  data.isAdmin;
  let filteredCases = [];
  let filterCriteria = {
    referral_name: "",
    company: "",
    severity: "",
    case_status: ""
  };
  let searchTerm = "";
  function formatDateTime(dateString) {
    if (!dateString) return "—";
    return new Date(dateString).toLocaleDateString("en-GB", {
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
        return "severity-minor";
      case "moderate":
        return "severity-moderate";
      case "major":
        return "severity-major";
      default:
        return "";
    }
  }
  function getCaseStatusClass(caseStatus) {
    if (!caseStatus) return "";
    switch (caseStatus.toLowerCase()) {
      case "awaiting-submission":
        return "case-status-awaiting";
      case "report-sent":
        return "case-status-completed";
      case "awaiting-employer-ok":
        return "case-status-pending";
      default:
        return "";
    }
  }
  if (typeof window !== "undefined" && data.brandingCss) {
    setTimeout(
      () => {
        const style = document.createElement("style");
        style.textContent = data.brandingCss;
        style.setAttribute("data-branding-forced", "true");
        document.head.appendChild(style);
      },
      100
    );
  }
  head($$payload, ($$payload2) => {
    if (data.logoUrl) {
      $$payload2.out += "<!--[-->";
      $$payload2.out += `<link rel="preload" as="image"${attr("href", data.logoUrl)} fetchpriority="high">`;
    } else {
      $$payload2.out += "<!--[!-->";
    }
    $$payload2.out += `<!--]--> `;
    if (data.brandingCss) {
      $$payload2.out += "<!--[-->";
      $$payload2.out += `<style data-branding="true">{@html data.brandingCss}</style>`;
    } else {
      $$payload2.out += "<!--[!-->";
    }
    $$payload2.out += `<!--]-->`;
  });
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Back to Dashboard</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container svelte-yq7pzl"><div class="employer-panel svelte-yq7pzl"><h2 class="typo-subtitle svelte-yq7pzl">Clinical Assessments</h2> <div class="table-section svelte-yq7pzl"><div class="table-header-bar svelte-yq7pzl"><div class="search-filter-group svelte-yq7pzl"><input type="text" placeholder="Search clinical assessments..." class="input-base search-input typo-body svelte-yq7pzl"${attr("value", searchTerm)}> <button class="button small">Filter</button></div></div> <div class="table-container svelte-yq7pzl"><div class="table-border">`;
  {
    $$payload.out += "<!--[!-->";
    if (filteredCases.length === 0) {
      $$payload.out += "<!--[-->";
      $$payload.out += `<div class="no-records svelte-yq7pzl"><p>No clinical assessments found.</p> `;
      if (Object.values(filterCriteria).some((v) => v)) {
        $$payload.out += "<!--[-->";
        $$payload.out += `<button class="button small">Clear Filters</button>`;
      } else {
        $$payload.out += "<!--[!-->";
      }
      $$payload.out += `<!--]--></div>`;
    } else {
      $$payload.out += "<!--[!-->";
      const each_array = ensure_array_like(filteredCases);
      $$payload.out += `<table class="employer-table svelte-yq7pzl"><thead><tr><th class="sortable typo-body svelte-yq7pzl"${attr("data-sort", "")}>Date Triggered</th><th class="sortable typo-body svelte-yq7pzl"${attr("data-sort", "")}>Referral Name</th><th class="sortable typo-body svelte-yq7pzl"${attr("data-sort", "")}>Company</th><th class="sortable typo-body svelte-yq7pzl"${attr("data-sort", "")}>Severity</th><th class="sortable typo-body svelte-yq7pzl"${attr("data-sort", "")}>Status</th><th class="svelte-yq7pzl">Actions</th></tr></thead><tbody class="svelte-yq7pzl"><!--[-->`;
      for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
        let record = each_array[$$index];
        $$payload.out += `<tr class="svelte-yq7pzl"><td class="typo-body svelte-yq7pzl"${attr("title", formatDateTime(record.timestamp))}>${escape_html(formatDateTime(record.timestamp))}</td><td class="typo-body svelte-yq7pzl"${attr("title", record.referral_name || "—")}>${escape_html(record.referral_name || "—")}</td><td class="typo-body svelte-yq7pzl"${attr("title", record.company || "—")}>${escape_html(record.company || "—")}</td><td class="typo-body svelte-yq7pzl">`;
        if (record.severity) {
          $$payload.out += "<!--[-->";
          $$payload.out += `<span${attr("class", `severity-pill ${stringify(getSeverityClass(record.severity))} svelte-yq7pzl`)}>${escape_html(record.severity)}</span>`;
        } else {
          $$payload.out += "<!--[!-->";
          $$payload.out += `—`;
        }
        $$payload.out += `<!--]--></td><td class="typo-body svelte-yq7pzl">`;
        if (record.case_status) {
          $$payload.out += "<!--[-->";
          $$payload.out += `<span${attr("class", `case-status-pill ${stringify(getCaseStatusClass(record.case_status))} svelte-yq7pzl`)}>${escape_html(record.case_status)}</span>`;
        } else {
          $$payload.out += "<!--[!-->";
          $$payload.out += `—`;
        }
        $$payload.out += `<!--]--></td><td class="typo-body svelte-yq7pzl"><button class="button small">Mark Complete</button></td></tr>`;
      }
      $$payload.out += `<!--]--></tbody></table>`;
    }
    $$payload.out += `<!--]-->`;
  }
  $$payload.out += `<!--]--></div></div></div></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]-->`;
  bind_props($$props, { data });
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-B7tDRQYr.js.map
