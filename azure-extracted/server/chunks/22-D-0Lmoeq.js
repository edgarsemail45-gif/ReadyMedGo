import { r as redirect } from './index2-DzcLzHBX.js';

const load = async ({ locals }) => {
  const user = locals.user;
  if (!user || !user.is_admin || user.category !== "admin" && user.category !== "provider") {
    throw redirect(302, "/unauthorised");
  }
  return { user };
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 22;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-BJnOcyau.js')).default;
const server_id = "src/routes/createaccount/+page.server.ts";
const imports = ["_app/immutable/nodes/22.ByEv3v5O.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/DO3bjr4R.js","_app/immutable/chunks/DVy_nCxv.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/CCyjJk4W.js","_app/immutable/chunks/Bfc47y5P.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/DxSeUJKt.js","_app/immutable/chunks/CuWC-1rT.js","_app/immutable/chunks/DM6c-vwf.js","_app/immutable/chunks/C-b6qnW9.js"];
const stylesheets = ["_app/immutable/assets/22.C-tdSWG1.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=22-D-0Lmoeq.js.map
