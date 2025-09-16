import { r as redirect, e as error } from './index2-DzcLzHBX.js';

const load = async ({ locals, url }) => {
  const u = locals.user;
  if (!u) throw redirect(302, "/login");
  const isAdmin = u.category === "admin" && u.is_admin;
  const isProviderAdmin = u.category === "provider" && u.is_admin;
  if (!isAdmin && !isProviderAdmin) throw error(403, "Access Denied");
  return { canPickClient: isAdmin || isProviderAdmin, initialClient: u.client_id };
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 7;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-CJ_cSZ2H.js')).default;
const server_id = "src/routes/admin/branding-settings/+page.server.ts";
const imports = ["_app/immutable/nodes/7.CMOB6ilh.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/DO3bjr4R.js","_app/immutable/chunks/DVy_nCxv.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/CCyjJk4W.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/DeKiOCvb.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = ["_app/immutable/assets/7.BUktx-p0.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=7-CrzAfpG9.js.map
