import { e as error } from './index2-DzcLzHBX.js';

const load = ({ locals }) => {
  if (!locals.user) throw error(403, "Access Denied");
  const { category, is_admin } = locals.user;
  const ok = category === "admin" && is_admin || category === "provider" && is_admin;
  if (!ok) throw error(403, "Access Denied");
  return {};
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 21;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-Bxl8Y8UA.js')).default;
const server_id = "src/routes/create-company/+page.server.ts";
const imports = ["_app/immutable/nodes/21.B7_OGfmE.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/DO3bjr4R.js","_app/immutable/chunks/DVy_nCxv.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/CCyjJk4W.js","_app/immutable/chunks/Bfc47y5P.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/CuWC-1rT.js","_app/immutable/chunks/Cr0dhY3v.js","_app/immutable/chunks/DM6c-vwf.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = ["_app/immutable/assets/21.Cmnpqw1l.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=21-vfdDOiYV.js.map
