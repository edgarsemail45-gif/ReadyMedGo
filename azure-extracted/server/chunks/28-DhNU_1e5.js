import { e as error } from './index2-DzcLzHBX.js';

const load = async ({ locals }) => {
  if (!locals.user) {
    throw error(403, "Access Denied");
  }
  if (locals.user.category === "clinician") {
    throw error(403, "Access Denied");
  }
  return {};
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 28;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-irPAi27I.js')).default;
const server_id = "src/routes/referral/+page.server.ts";
const imports = ["_app/immutable/nodes/28.oGsRanOS.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/DVy_nCxv.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/CCyjJk4W.js","_app/immutable/chunks/Bfc47y5P.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = ["_app/immutable/assets/28.BMqwxc8l.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=28-DhNU_1e5.js.map
