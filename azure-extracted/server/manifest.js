const manifest = (() => {
function __memo(fn) {
	let value;
	return () => value ??= (value = fn());
}

return {
	appDir: "_app",
	appPath: "_app",
	assets: new Set(["favicon.png","style.css"]),
	mimeTypes: {".png":"image/png",".css":"text/css"},
	_: {
		client: {"start":"_app/immutable/entry/start.DCRHlwnh.js","app":"_app/immutable/entry/app.aMeL87uq.js","imports":["_app/immutable/entry/start.DCRHlwnh.js","_app/immutable/chunks/DM6c-vwf.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/DxSeUJKt.js","_app/immutable/entry/app.aMeL87uq.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/DeKiOCvb.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/DxSeUJKt.js"],"stylesheets":[],"fonts":[],"uses_env_dynamic_public":false},
		nodes: [
			__memo(() => import('./chunks/0-Dn7ub9eS.js')),
			__memo(() => import('./chunks/1-BOd_ao3Q.js')),
			__memo(() => import('./chunks/2-CzDn1jsl.js')),
			__memo(() => import('./chunks/3-BYwAhURz.js')),
			__memo(() => import('./chunks/4-MXSrUWtl.js')),
			__memo(() => import('./chunks/5-DYE51Pku.js')),
			__memo(() => import('./chunks/6-z0idMZqK.js')),
			__memo(() => import('./chunks/7-CrzAfpG9.js')),
			__memo(() => import('./chunks/8-DdECij5V.js')),
			__memo(() => import('./chunks/9-DiXNIQzj.js')),
			__memo(() => import('./chunks/10-CG--9S6z.js')),
			__memo(() => import('./chunks/11-BlQApAWV.js')),
			__memo(() => import('./chunks/12-D8FYta2U.js')),
			__memo(() => import('./chunks/13-DJVh9oZS.js')),
			__memo(() => import('./chunks/14-Cfvmnpjs.js')),
			__memo(() => import('./chunks/15-BtBStPBz.js')),
			__memo(() => import('./chunks/16-YPDTjf1I.js')),
			__memo(() => import('./chunks/17-D6SidnKk.js')),
			__memo(() => import('./chunks/18-CrgIby3j.js')),
			__memo(() => import('./chunks/19-DaNlubSy.js')),
			__memo(() => import('./chunks/20-CDDg9sVy.js')),
			__memo(() => import('./chunks/21-vfdDOiYV.js')),
			__memo(() => import('./chunks/22-D-0Lmoeq.js')),
			__memo(() => import('./chunks/23-FK_ekfM8.js')),
			__memo(() => import('./chunks/24-Cbxd6t6c.js')),
			__memo(() => import('./chunks/25-B9Zym1RK.js')),
			__memo(() => import('./chunks/26-D4xBKZdT.js')),
			__memo(() => import('./chunks/27-B1RNK5lI.js')),
			__memo(() => import('./chunks/28-DhNU_1e5.js')),
			__memo(() => import('./chunks/29-DLaQKOTy.js')),
			__memo(() => import('./chunks/30-BaIVvvl6.js')),
			__memo(() => import('./chunks/31-CjwpPYu0.js')),
			__memo(() => import('./chunks/32-DG8ICBeL.js')),
			__memo(() => import('./chunks/33-xSB8iI-3.js')),
			__memo(() => import('./chunks/34-V4WA1azo.js')),
			__memo(() => import('./chunks/35-Bo2d4TLp.js'))
		],
		routes: [
			{
				id: "/",
				pattern: /^\/$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 2 },
				endpoint: null
			},
			{
				id: "/2fa",
				pattern: /^\/2fa\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 3 },
				endpoint: null
			},
			{
				id: "/access-tool",
				pattern: /^\/access-tool\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 4 },
				endpoint: null
			},
			{
				id: "/admin",
				pattern: /^\/admin\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 5 },
				endpoint: null
			},
			{
				id: "/admin/audit",
				pattern: /^\/admin\/audit\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 6 },
				endpoint: null
			},
			{
				id: "/admin/branding-settings",
				pattern: /^\/admin\/branding-settings\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 7 },
				endpoint: null
			},
			{
				id: "/admin/branding-settings/test-page",
				pattern: /^\/admin\/branding-settings\/test-page\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 8 },
				endpoint: null
			},
			{
				id: "/admin/clinical-cases",
				pattern: /^\/admin\/clinical-cases\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 9 },
				endpoint: null
			},
			{
				id: "/admin/drugs-not-found",
				pattern: /^\/admin\/drugs-not-found\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 10 },
				endpoint: null
			},
			{
				id: "/admin/email-settings",
				pattern: /^\/admin\/email-settings\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 11 },
				endpoint: null
			},
			{
				id: "/admin/enquiries",
				pattern: /^\/admin\/enquiries\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 12 },
				endpoint: null
			},
			{
				id: "/admin/invoice-generation",
				pattern: /^\/admin\/invoice-generation\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 13 },
				endpoint: null
			},
			{
				id: "/admin/providers",
				pattern: /^\/admin\/providers\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 14 },
				endpoint: null
			},
			{
				id: "/admin/referrals",
				pattern: /^\/admin\/referrals\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 15 },
				endpoint: null
			},
			{
				id: "/admin/tables",
				pattern: /^\/admin\/tables\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 16 },
				endpoint: null
			},
			{
				id: "/admin/xero-settings",
				pattern: /^\/admin\/xero-settings\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 17 },
				endpoint: null
			},
			{
				id: "/approvals",
				pattern: /^\/approvals\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 18 },
				endpoint: null
			},
			{
				id: "/consent",
				pattern: /^\/consent\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 19 },
				endpoint: null
			},
			{
				id: "/contact-us",
				pattern: /^\/contact-us\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 20 },
				endpoint: null
			},
			{
				id: "/create-company",
				pattern: /^\/create-company\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 21 },
				endpoint: null
			},
			{
				id: "/createaccount",
				pattern: /^\/createaccount\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 22 },
				endpoint: null
			},
			{
				id: "/dashboard-clinician",
				pattern: /^\/dashboard-clinician\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 24 },
				endpoint: null
			},
			{
				id: "/dashboard",
				pattern: /^\/dashboard\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 23 },
				endpoint: null
			},
			{
				id: "/history",
				pattern: /^\/history\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 25 },
				endpoint: null
			},
			{
				id: "/login",
				pattern: /^\/login\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 26 },
				endpoint: null
			},
			{
				id: "/questionnaire",
				pattern: /^\/questionnaire\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 27 },
				endpoint: null
			},
			{
				id: "/referral",
				pattern: /^\/referral\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 28 },
				endpoint: null
			},
			{
				id: "/release-notes",
				pattern: /^\/release-notes\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 29 },
				endpoint: null
			},
			{
				id: "/reset-password",
				pattern: /^\/reset-password\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 30 },
				endpoint: null
			},
			{
				id: "/terms",
				pattern: /^\/terms\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 31 },
				endpoint: null
			},
			{
				id: "/thankyou",
				pattern: /^\/thankyou\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 32 },
				endpoint: null
			},
			{
				id: "/tool",
				pattern: /^\/tool\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 33 },
				endpoint: null
			},
			{
				id: "/unauthorised",
				pattern: /^\/unauthorised\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 34 },
				endpoint: null
			},
			{
				id: "/uploads/[...file]",
				pattern: /^\/uploads(?:\/(.*))?\/?$/,
				params: [{"name":"file","optional":false,"rest":true,"chained":true}],
				page: null,
				endpoint: __memo(() => import('./chunks/_server.ts-bc1VY4el.js'))
			},
			{
				id: "/who-are-we",
				pattern: /^\/who-are-we\/?$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 35 },
				endpoint: null
			}
		],
		matchers: async () => {
			
			return {  };
		},
		server_assets: {}
	}
}
})();

const prerendered = new Set([]);

const base = "";

export { base, manifest, prerendered };
//# sourceMappingURL=manifest.js.map
