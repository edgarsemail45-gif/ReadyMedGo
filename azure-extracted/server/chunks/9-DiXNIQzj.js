import { g as getBranding } from './branding-CU0ZyRPM.js';
import { c as client } from './db-DU7OPv6l.js';
import 'dotenv/config';
import 'pg';

const load = async ({ locals }) => {
  const brandingData = await getBranding(locals.user?.client_id ?? null, client);
  return {
    userCategory: locals.user?.category || "user",
    isAdmin: locals.user?.isAdmin || false,
    branding: brandingData?.branding ?? null,
    brandingCss: brandingData?.css ?? null,
    logoUrl: brandingData?.logoUrl ?? null
  };
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 9;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-B7tDRQYr.js')).default;
const server_id = "src/routes/admin/clinical-cases/+page.server.ts";
const imports = ["_app/immutable/nodes/9.xntHUFeK.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/hX6bvmB2.js","_app/immutable/chunks/DO3bjr4R.js","_app/immutable/chunks/DVy_nCxv.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/DeKiOCvb.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/DxSeUJKt.js","_app/immutable/chunks/DM6c-vwf.js"];
const stylesheets = ["_app/immutable/assets/9.C_7R9fXz.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=9-DiXNIQzj.js.map
