import { a0 as ensure_array_like, t as pop, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let editedRows = /* @__PURE__ */ new Map();
  const tableOptions = [
    "brands",
    "drugs",
    "drugs_not_found",
    "generics",
    "history",
    "interactions",
    "referrals",
    "users"
  ];
  let rows = [];
  let newRecord = {};
  const each_array = ensure_array_like(tableOptions);
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Admin</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container"><div class="employer-panel"><h2 class="typo-subtitle pb-5">Admin Tables</h2> <div class="table-section svelte-1wof50k"><div class="table-header-bar"><div class="button-group svelte-1wof50k"><select class="input-base search-input typo-body"><!--[-->`;
  for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
    let table = each_array[$$index];
    $$payload.out += `<option${attr("value", table)}>${escape_html(table)}</option>`;
  }
  $$payload.out += `<!--]--></select></div> <div class="button-group svelte-1wof50k" style="gap: 0.5rem;"><button${attr("disabled", editedRows.size === 0, true)} class="button small">Save Changes (${escape_html(editedRows.size)})</button></div></div> `;
  {
    $$payload.out += "<!--[!-->";
    {
      $$payload.out += "<!--[!-->";
      if (rows.length === 0) {
        $$payload.out += "<!--[-->";
        $$payload.out += `<p class="typo-body">No data found in this table.</p>`;
      } else {
        $$payload.out += "<!--[!-->";
        const each_array_1 = ensure_array_like(Object.keys(rows[0]));
        const each_array_2 = ensure_array_like(Object.keys(rows[0]));
        const each_array_3 = ensure_array_like(rows);
        $$payload.out += `<div class="table-container svelte-1wof50k"><table class="employer-table svelte-1wof50k"><thead><tr><!--[-->`;
        for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
          let col = each_array_1[$$index_1];
          $$payload.out += `<th class="typo-body">${escape_html(col)}</th>`;
        }
        $$payload.out += `<!--]--><th class="typo-body">Actions</th></tr><tr><!--[-->`;
        for (let $$index_2 = 0, $$length = each_array_2.length; $$index_2 < $$length; $$index_2++) {
          let col = each_array_2[$$index_2];
          if (col === "id") {
            $$payload.out += "<!--[-->";
            $$payload.out += `<td></td>`;
          } else {
            $$payload.out += "<!--[!-->";
            $$payload.out += `<td><input class="input-base access-input typo-body"${attr("value", newRecord[col])}${attr("placeholder", `New ${col}`)}></td>`;
          }
          $$payload.out += `<!--]-->`;
        }
        $$payload.out += `<!--]--><td><button class="button small">Add</button></td></tr></thead><tbody><!--[-->`;
        for (let $$index_4 = 0, $$length = each_array_3.length; $$index_4 < $$length; $$index_4++) {
          let row = each_array_3[$$index_4];
          const each_array_4 = ensure_array_like(Object.entries(row));
          $$payload.out += `<tr><!--[-->`;
          for (let $$index_3 = 0, $$length2 = each_array_4.length; $$index_3 < $$length2; $$index_3++) {
            let [field, value] = each_array_4[$$index_3];
            $$payload.out += `<td${attr("contenteditable", field !== "id")} class="typo-body">${escape_html(value)}</td>`;
          }
          $$payload.out += `<!--]--><td><button class="button small delete-button svelte-1wof50k">Delete</button></td></tr>`;
        }
        $$payload.out += `<!--]--></tbody></table></div>`;
      }
      $$payload.out += `<!--]-->`;
    }
    $$payload.out += `<!--]-->`;
  }
  $$payload.out += `<!--]--></div></div></div> <div style="height: 100px;"></div>`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-D2KyJTw8.js.map
