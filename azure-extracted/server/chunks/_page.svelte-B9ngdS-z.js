import { t as pop, $ as stringify, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let accessCode = "";
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">Who Are We?</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Contact Us</button></div></div> <div class="container"><div class="card-wrapper"><div${attr("class", `card login-card ${stringify("")}`)}>`;
  {
    $$payload.out += "<!--[-->";
    $$payload.out += `<button class="button">Portal Login</button> <hr class="divider"> <input class="input-base access-input typo-body" type="text"${attr("value", accessCode)} placeholder="Enter Access Code"> <button class="button">Submit Access Code</button>`;
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]-->`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-B9ngdS-z.js.map
