import { V as head, t as pop, $ as stringify, p as push } from './index-CmNEu-0B.js';
import './client-BaQyfDST.js';
import { B as BottomBar } from './BottomBar-6TmCgZWF.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import './exports-DAjI6ZSp.js';
import './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let code = "";
  head($$payload, ($$payload2) => {
    $$payload2.out += `<meta name="viewport" content="width=device-width, initial-scale=1.0">`;
  });
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Home</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"></div></div> <div class="container"><div class="card-wrapper"><div${attr("class", `card login-card ${stringify([""].filter(Boolean).join(" "))}`)}>`;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> <form><input class="input-base access-input typo-body" id="code"${attr("value", code)} placeholder="Enter 6-digit code" maxlength="6" type="text" autocomplete="one-time-code"> <button class="button" type="submit">Verify Code</button></form></div></div></div> `;
  BottomBar($$payload);
  $$payload.out += `<!---->`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-CCuy7Poo.js.map
