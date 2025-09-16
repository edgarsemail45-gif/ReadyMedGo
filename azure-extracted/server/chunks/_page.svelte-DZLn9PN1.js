import { t as pop, p as push } from './index-CmNEu-0B.js';
import { R as ReferralBranding } from './ReferralBranding-9pfTHysc.js';
import './index3-DAW8tF1Y.js';

function _page($$payload, $$props) {
  push();
  const BASE_URL = "http://localhost:3000";
  let accessCode = null;
  $$payload.out += `<div class="form-screen">`;
  ReferralBranding($$payload, { accessCode, baseUrl: BASE_URL });
  $$payload.out += `<!----> <div class="card form-card"><h2 class="typo-title">Thank you</h2> <p class="typo-body">Your employer will be in touch with you shortly.</p></div></div>`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-DZLn9PN1.js.map
