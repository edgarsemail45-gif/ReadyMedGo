import { a1 as fallback, X as bind_props, t as pop, p as push, a2 as current_component } from './index-CmNEu-0B.js';
import { w as writable } from './index3-DAW8tF1Y.js';

function onDestroy(fn) {
  var context = (
    /** @type {Component} */
    current_component
  );
  (context.d ??= []).push(fn);
}
function createBrandingStore() {
  const { subscribe, set, update } = writable({
    branding: null,
    css: null,
    isLoading: false,
    error: null
  });
  return {
    subscribe,
    // Set branding data
    setBranding: (branding, css) => {
      set({ branding, css, isLoading: false, error: null });
    },
    // Set loading state
    setLoading: (isLoading) => {
      update((state) => ({ ...state, isLoading }));
    },
    // Set error state
    setError: (error) => {
      set({ branding: null, css: null, isLoading: false, error });
    },
    // Clear branding (reset to default)
    clear: () => {
      set({ branding: null, css: null, isLoading: false, error: null });
    },
    // Fetch branding for a referral based on company context
    fetchReferralBranding: async (accessCode, baseUrl) => {
      update((state) => ({ ...state, isLoading: true, error: null }));
      try {
        const companyRes = await fetch(`${baseUrl}/api/referralCompany?accessCode=${accessCode}`);
        if (!companyRes.ok) {
          throw new Error("Failed to fetch company details");
        }
        const companyData = await companyRes.json();
        const brandingRes = await fetch(`${baseUrl}/api/referralBranding?clientId=${companyData.clientId}`);
        if (!brandingRes.ok) {
          throw new Error("Failed to fetch branding");
        }
        const brandingData = await brandingRes.json();
        if (brandingData.branding && brandingData.css) {
          set({
            branding: {
              ...brandingData.branding,
              logoUrl: brandingData.logoUrl,
              companyName: companyData.companyName
            },
            css: brandingData.css,
            isLoading: false,
            error: null
          });
        } else {
          set({ branding: null, css: null, isLoading: false, error: null });
        }
      } catch (error) {
        console.error("Error fetching referral branding:", error);
        set({
          branding: null,
          css: null,
          isLoading: false,
          error: error instanceof Error ? error.message : "Failed to fetch branding"
        });
      }
    }
  };
}
const referralBrandingStore = createBrandingStore();
function ReferralBranding($$payload, $$props) {
  push();
  let accessCode = fallback($$props["accessCode"], null);
  let baseUrl = fallback($$props["baseUrl"], "");
  onDestroy(() => {
  });
  if (accessCode && baseUrl) {
    referralBrandingStore.fetchReferralBranding(accessCode, baseUrl);
  }
  $$payload.out += `<div style="display: none;"></div>`;
  bind_props($$props, { accessCode, baseUrl });
  pop();
}

export { ReferralBranding as R, referralBrandingStore as r };
//# sourceMappingURL=ReferralBranding-9pfTHysc.js.map
