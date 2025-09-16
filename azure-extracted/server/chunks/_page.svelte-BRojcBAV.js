import { V as head, X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  let user = data.user;
  user.category === "admin" && user.is_admin;
  head($$payload, ($$payload2) => {
    $$payload2.title = `<title>Xero Settings - Admin</title>`;
  });
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Admin</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container"><div class="employer-panel"><h2 class="typo-subtitle pb-5">Xero Settings</h2> `;
  {
    $$payload.out += "<!--[-->";
    $$payload.out += `<div class="loading svelte-1pq0973"><p>Loading Xero configuration...</p></div>`;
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
//# sourceMappingURL=_page.svelte-BRojcBAV.js.map
