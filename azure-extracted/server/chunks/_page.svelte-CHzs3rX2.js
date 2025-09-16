import { a0 as ensure_array_like, $ as stringify, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  data.userCategory;
  data.isAdmin;
  let openApprovals = [];
  let pastApprovals = [];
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
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Back to Dashboard</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container svelte-17p31sk"><div class="approvals-panel svelte-17p31sk"><h2 class="typo-subtitle svelte-17p31sk">Approvals</h2> `;
  {
    $$payload.out += "<!--[!-->";
    $$payload.out += `<div class="table-section svelte-17p31sk"><h3 class="typo-subtitle svelte-17p31sk">Open Approvals</h3> <div class="table-container svelte-17p31sk">`;
    if (openApprovals.length === 0) {
      $$payload.out += "<!--[-->";
      $$payload.out += `<div class="no-records svelte-17p31sk"><p>No open approvals found.</p></div>`;
    } else {
      $$payload.out += "<!--[!-->";
      const each_array = ensure_array_like(openApprovals);
      $$payload.out += `<table class="approvals-table svelte-17p31sk"><thead><tr class="svelte-17p31sk"><th class="typo-body svelte-17p31sk">Referral</th><th class="typo-body svelte-17p31sk">Approval Type</th><th class="typo-body svelte-17p31sk">Company</th><th class="typo-body svelte-17p31sk">Created Date</th><th class="typo-body svelte-17p31sk">Actions</th></tr></thead><tbody><!--[-->`;
      for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
        let approval = each_array[$$index];
        $$payload.out += `<tr class="svelte-17p31sk"><td class="typo-body svelte-17p31sk"${attr("title", approval.referral_name)}>${escape_html(approval.referral_name)}</td><td class="typo-body svelte-17p31sk"><span${attr("class", `approval-type-pill ${stringify(approval.approval_type.toLowerCase())} svelte-17p31sk`)}>${escape_html(approval.approval_type)}</span></td><td class="typo-body svelte-17p31sk"${attr("title", approval.company)}>${escape_html(approval.company)}</td><td class="typo-body svelte-17p31sk"${attr("title", formatDateTime(approval.created_date))}>${escape_html(formatDateTime(approval.created_date))}</td><td class="typo-body svelte-17p31sk"><div class="approval-actions svelte-17p31sk"><button class="button small approve svelte-17p31sk">Approve</button> <button class="button small reject svelte-17p31sk">Reject</button></div></td></tr>`;
      }
      $$payload.out += `<!--]--></tbody></table>`;
    }
    $$payload.out += `<!--]--></div></div> <div class="table-section svelte-17p31sk"><h3 class="typo-subtitle svelte-17p31sk">Past Approvals</h3> <div class="table-container svelte-17p31sk">`;
    if (pastApprovals.length === 0) {
      $$payload.out += "<!--[-->";
      $$payload.out += `<div class="no-records svelte-17p31sk"><p>No past approvals found.</p></div>`;
    } else {
      $$payload.out += "<!--[!-->";
      const each_array_1 = ensure_array_like(pastApprovals);
      $$payload.out += `<table class="approvals-table svelte-17p31sk"><thead><tr class="svelte-17p31sk"><th class="typo-body svelte-17p31sk">Referral</th><th class="typo-body svelte-17p31sk">Approval Type</th><th class="typo-body svelte-17p31sk">Company</th><th class="typo-body svelte-17p31sk">Created Date</th><th class="typo-body svelte-17p31sk">Decision</th><th class="typo-body svelte-17p31sk">Approval Date</th><th class="typo-body svelte-17p31sk">Approver</th></tr></thead><tbody><!--[-->`;
      for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
        let approval = each_array_1[$$index_1];
        $$payload.out += `<tr class="svelte-17p31sk"><td class="typo-body svelte-17p31sk"${attr("title", approval.referral_name)}>${escape_html(approval.referral_name)}</td><td class="typo-body svelte-17p31sk"><span${attr("class", `approval-type-pill ${stringify(approval.approval_type.toLowerCase())} svelte-17p31sk`)}>${escape_html(approval.approval_type)}</span></td><td class="typo-body svelte-17p31sk"${attr("title", approval.company)}>${escape_html(approval.company)}</td><td class="typo-body svelte-17p31sk"${attr("title", formatDateTime(approval.created_date))}>${escape_html(formatDateTime(approval.created_date))}</td><td class="typo-body svelte-17p31sk"><span${attr("class", `decision-pill ${stringify(approval.approved ? "approved" : "rejected")} svelte-17p31sk`)}>${escape_html(approval.approved ? "Approved" : "Rejected")}</span></td><td class="typo-body svelte-17p31sk"${attr("title", approval.approval_date ? formatDateTime(approval.approval_date) : "")}>${escape_html(approval.approval_date ? formatDateTime(approval.approval_date) : "—")}</td><td class="typo-body svelte-17p31sk"${attr("title", approval.approver_name || "")}>${escape_html(approval.approver_name || "—")}</td></tr>`;
      }
      $$payload.out += `<!--]--></tbody></table>`;
    }
    $$payload.out += `<!--]--></div></div>`;
  }
  $$payload.out += `<!--]--></div></div> `;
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
//# sourceMappingURL=_page.svelte-CHzs3rX2.js.map
