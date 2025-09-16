import { X as bind_props, t as pop, p as push } from './index-CmNEu-0B.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button small">← Branding Config</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button small">Log Out</button></div></div> <div class="content-container"><h2 class="typo-subtitle pb-5">Test Page</h2> <div style="margin-bottom: 2rem; padding: 1rem; background: #f5f5f5; border-radius: 4px;"><h3>Debug Information</h3> <p><strong>Branding Data:</strong></p> <pre style="background: white; padding: 1rem; border-radius: 4px; overflow-x: auto;">${escape_html(JSON.stringify(data.branding, null, 2))}</pre> <p><strong>Branding CSS:</strong></p> <pre style="background: white; padding: 1rem; border-radius: 4px; overflow-x: auto; max-height: 200px; overflow-y: auto;">${escape_html(data.brandingCss || "No CSS")}</pre></div> <div style="padding:2rem"><h1 class="typo-title">Branding preview</h1> <p class="typo-body">Primary button</p> <button class="button">Example</button></div></div>`;
  bind_props($$props, { data });
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-C73CLgZs.js.map
