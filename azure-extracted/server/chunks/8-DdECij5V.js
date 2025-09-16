import { e as error } from './index2-DzcLzHBX.js';
import { c as client } from './db-DU7OPv6l.js';
import { g as getBranding } from './branding-CU0ZyRPM.js';
import 'dotenv/config';
import 'pg';

const load = async ({ locals, url }) => {
  const u = locals.user;
  if (!u) throw error(401, "login");
  const idParam = url.searchParams.get("client_id");
  const clientId = idParam ? Number(idParam) : u.client_id;
  if (!clientId || isNaN(clientId)) throw error(400, "Missing or invalid client_id");
  const result = await getBranding(clientId, client);
  return {
    branding: result?.branding ?? {},
    // CSS is now handled by the layout
    css: null
  };
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 8;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-C73CLgZs.js')).default;
const server_id = "src/routes/admin/branding-settings/test-page/+page.server.ts";
const imports = ["_app/immutable/nodes/8.CSkJhijy.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/DeKiOCvb.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = [];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=8-DdECij5V.js.map
