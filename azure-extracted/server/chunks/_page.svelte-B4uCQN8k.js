import { a0 as ensure_array_like, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import { a as attr } from './attributes-BeaNKpgU.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  let rows = [];
  let allProviders = [];
  let newRow = {
    client_id: "",
    smtp_host: "",
    smtp_port: "",
    smtp_user: "",
    smtp_pass: "",
    smtp_from: "",
    auth_type: "basic"
  };
  const each_array_1 = ensure_array_like(rows);
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Admin</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container"><div class="employer-panel"><h2 class="typo-subtitle pb-5">`;
  if (data.userCategory === "provider" && data.isAdmin) {
    $$payload.out += "<!--[-->";
    $$payload.out += `Email configuration for ${escape_html(data.userClientName)}`;
  } else {
    $$payload.out += "<!--[!-->";
    $$payload.out += `Email Settings`;
  }
  $$payload.out += `<!--]--></h2>  `;
  if (data.userCategory === "provider" && data.isAdmin) {
    $$payload.out += "<!--[-->";
    $$payload.out += `<p class="typo-body mb-3 svelte-qp3b2y" style="color: #666;">You are managing email configuration for your company: <strong class="svelte-qp3b2y">${escape_html(data.userClientName)}</strong></p>`;
  } else {
    $$payload.out += "<!--[!-->";
    $$payload.out += `<p class="typo-body mb-3 svelte-qp3b2y" style="color: #666;">Select a provider company to manage their email configuration</p>`;
  }
  $$payload.out += `<!--]--> <table class="employer-table"><thead><tr><th class="typo-body">`;
  if (data.userCategory === "provider" && data.isAdmin) {
    $$payload.out += "<!--[-->";
    $$payload.out += `Company`;
  } else {
    $$payload.out += "<!--[!-->";
    $$payload.out += `Select Provider`;
  }
  $$payload.out += `<!--]--></th><th class="typo-body">SMTP Host</th><th class="typo-body">SMTP Port</th><th class="typo-body">SMTP User</th><th class="typo-body">SMTP Password</th><th class="typo-body">SMTP From</th><th class="typo-body">Auth Type</th><th class="typo-body">Actions</th></tr><tr><td><select class="input-base svelte-qp3b2y"${attr("disabled", data.userCategory === "provider" && data.isAdmin, true)}>`;
  if (data.userCategory === "provider" && data.isAdmin) {
    $$payload.out += "<!--[-->";
    $$payload.out += `<option${attr("value", data.userClientId)} selected class="svelte-qp3b2y">${escape_html(data.userClientName)}</option>`;
  } else {
    $$payload.out += "<!--[!-->";
    const each_array = ensure_array_like(allProviders);
    $$payload.out += `<option value="" disabled selected class="svelte-qp3b2y">Select provider</option> <!--[-->`;
    for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
      let provider = each_array[$$index];
      $$payload.out += `<option${attr("value", provider.id)} class="svelte-qp3b2y">${escape_html(provider.name)}</option>`;
    }
    $$payload.out += `<!--]-->`;
  }
  $$payload.out += `<!--]--></select></td><td><input class="input-base"${attr("value", newRow.smtp_host)} placeholder="e.g., smtp.gmail.com"></td><td><input class="input-base"${attr("value", newRow.smtp_port)} placeholder="e.g., 587"></td><td><input class="input-base"${attr("value", newRow.smtp_user)} placeholder="Email address"${attr("disabled", newRow.auth_type !== "basic", true)}></td><td><input class="input-base"${attr("value", newRow.smtp_pass)} placeholder="Password"${attr("disabled", newRow.auth_type !== "basic", true)}></td><td><input class="input-base"${attr("value", newRow.smtp_from)} placeholder="From email address"${attr("disabled", newRow.auth_type !== "basic", true)}></td><td><select class="input-base svelte-qp3b2y"><option value="basic" class="svelte-qp3b2y">Basic Authentication</option><option value="ms365" class="svelte-qp3b2y">Microsoft 365 (OAuth)</option><option value="gmail" class="svelte-qp3b2y">Gmail (OAuth)</option></select></td><td><div style="display: flex; gap: 6px;"><button class="button small">Add</button> <button class="button small">Test Email</button></div></td></tr></thead><tbody><!--[-->`;
  for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
    let row = each_array_1[$$index_1];
    $$payload.out += `<tr><td class="typo-body">${escape_html(row.company_name || `Client ${row.client_id}`)}</td><td class="typo-body">${escape_html(row.smtp_host)}</td><td class="typo-body">${escape_html(row.smtp_port)}</td><td class="typo-body">${escape_html(row.smtp_user)}</td><td class="typo-body">${escape_html(row.smtp_pass)}</td><td class="typo-body">${escape_html(row.smtp_from)}</td><td class="typo-body">${escape_html(row.auth_type)}</td><td style="display: flex; gap: 6px;">`;
    if (row.auth_type === "basic") {
      $$payload.out += "<!--[-->";
      $$payload.out += `<button class="button small">Edit</button> <button class="button small">Test Email</button> <button class="button small danger">Delete</button>`;
    } else {
      $$payload.out += "<!--[!-->";
      $$payload.out += `<button class="button small">Show Actions</button>`;
    }
    $$payload.out += `<!--]--></td></tr>`;
  }
  $$payload.out += `<!--]--></tbody></table></div></div> `;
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
//# sourceMappingURL=_page.svelte-B4uCQN8k.js.map
