import { V as head, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  data.user;
  const today = /* @__PURE__ */ new Date();
  const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1e3);
  today.toISOString().split("T")[0];
  thirtyDaysAgo.toISOString().split("T")[0];
  head($$payload, ($$payload2) => {
    $$payload2.title = `<title>Invoice Generation - Admin</title>`;
  });
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Admin</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container"><div class="employer-panel"><h2 class="typo-subtitle pb-5">Generate Xero Invoice</h2> `;
  {
    $$payload.out += "<!--[-->";
    $$payload.out += `<div class="loading svelte-cgz224"><p>Loading invoice generation data...</p></div>`;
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
//# sourceMappingURL=_page.svelte-yWyhW8Hp.js.map
