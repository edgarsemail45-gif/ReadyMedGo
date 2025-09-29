import { writable } from 'svelte/store';

export interface WorkerBranding {
  primary_colour?: string;
  primary_colour_hover?: string;
  primary_colour_dark?: string;
  primary_colour_light?: string;
  primary_colour_rgb?: string;
  brand_bg?: string;
  secondary_bg?: string;
  logo_primary_color?: string;
  logo_secondary_color?: string;
  logo_shadow_color?: string;
  logoUrl?: string;
  companyName?: string;
  providerInfo?: {
    providerId: number;
    providerName: string;
  } | null;
}

export interface BrandingStore {
  branding: WorkerBranding | null;
  css: string | null;
  isLoading: boolean;
  error: string | null;
}

function createBrandingStore() {
  const { subscribe, set, update } = writable<BrandingStore>({
    branding: null,
    css: null,
    isLoading: false,
    error: null
  });

  return {
    subscribe,
    
    // Set branding data
    setBranding: (branding: WorkerBranding, css: string) => {
      set({ branding, css, isLoading: false, error: null });
    },
    
    // Set loading state
    setLoading: (isLoading: boolean) => {
      update(state => ({ ...state, isLoading }));
    },
    
    // Set error state
    setError: (error: string) => {
      set({ branding: null, css: null, isLoading: false, error });
    },
    
    // Clear branding (reset to default)
    clear: () => {
      set({ branding: null, css: null, isLoading: false, error: null });
    },
    
    // Fetch branding for a worker based on company context
    fetchWorkerBranding: async (accessCode: string, baseUrl: string) => {
      update(state => ({ ...state, isLoading: true, error: null }));
      
      try {
        // Determine if this is an access code or worker token
        // Access codes are typically numeric, worker tokens are UUIDs
        const isWorkerToken = accessCode.includes('-') && accessCode.length > 20;
        
        let apiUrl;
        if (isWorkerToken) {
          apiUrl = `${baseUrl}/api/workerCompany?ref=${accessCode}`;
        } else {
          apiUrl = `${baseUrl}/api/workerCompany?accessCode=${accessCode}`;
        }
        
        // Get the company context directly from the access code or worker token
        const companyRes = await fetch(apiUrl);
        
        if (!companyRes.ok) {
          throw new Error('Failed to fetch company details');
        }
        
        const companyData = await companyRes.json();
        
        // Now fetch the branding for this company
        const brandingRes = await fetch(`${baseUrl}/api/workerBranding?clientId=${companyData.clientId}`);
        
        if (!brandingRes.ok) {
          throw new Error('Failed to fetch branding');
        }
        
        const brandingData = await brandingRes.json();
        
        if (brandingData.branding && brandingData.css) {
          const finalBranding = {
            ...brandingData.branding,
            logoUrl: brandingData.logoUrl,
            companyName: companyData.companyName,
            providerInfo: companyData.providerInfo
          };
          set({
            branding: finalBranding,
            css: brandingData.css,
            isLoading: false,
            error: null
          });
        } else {
          // No custom branding, use default
          const defaultBranding = {
            companyName: companyData.companyName,
            providerInfo: companyData.providerInfo
          };
          set({ 
            branding: defaultBranding, 
            css: null, 
            isLoading: false, 
            error: null 
          });
        }
        
      } catch (error) {
        console.error('Error fetching worker branding:', error);
        set({ 
          branding: null, 
          css: null, 
          isLoading: false, 
          error: error instanceof Error ? error.message : 'Failed to fetch branding' 
        });
      }
    }
  };
}

export const workerBrandingStore = createBrandingStore();
