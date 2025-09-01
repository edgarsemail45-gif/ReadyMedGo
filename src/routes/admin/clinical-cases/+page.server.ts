import type { PageServerLoad } from './$types';
import { getBranding } from '$lib/server/branding';
import { client } from '$lib/db';

export const load: PageServerLoad = async ({ locals }) => {
  // Get branding data for the user's client
  const brandingData = await getBranding(locals.user?.company_id ?? null, client);

  return {
    userCategory: locals.user?.category || 'user',
    isAdmin: locals.user?.isAdmin || false,
    branding: brandingData?.branding ?? null,
    brandingCss: brandingData?.css ?? null,
    logoUrl: brandingData?.logoUrl ?? null
  };
};
