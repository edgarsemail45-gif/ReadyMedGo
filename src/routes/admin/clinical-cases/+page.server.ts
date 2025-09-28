import type { PageServerLoad } from './$types';
import { getBranding } from '$lib/server/branding';
import { client } from '$lib/db';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;
  
  // Get company category from database if not in user object
  let company_category = user?.company_category;
  if (!company_category && user?.company_id) {
    const companyRes = await client.query('SELECT category FROM companies WHERE id = $1', [user.company_id]);
    if (companyRes.rows.length > 0) {
      company_category = companyRes.rows[0].category;
    }
  }

  // Get branding data for the user's client
  const brandingData = await getBranding(user?.company_id ?? null, client);

  return {
    userCategory: user?.category || 'user',
    companyCategory: company_category,
    isAdmin: user?.is_admin || false,
    branding: brandingData?.branding ?? null,
    brandingCss: brandingData?.css ?? null,
    logoUrl: brandingData?.logoUrl ?? null
  };
};
