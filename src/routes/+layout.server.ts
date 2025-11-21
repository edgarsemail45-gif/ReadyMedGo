import type { LayoutServerLoad } from './$types';
// @ts-ignore: importing .js module into .ts file
import { client } from '$lib/db';
import { getBranding } from '$lib/server/branding';

const DEFAULT_PAGES = new Set([
  '/login',
  '/terms',
  '/thankyou',
  '/unauthorised',
  '/who-are-we',
  '/',
  '/branding-kit'
]);

export const load: LayoutServerLoad = async ({ url, locals }) => {
  // Get user info for the status bar
  let userInfo = null;
  if (locals.user) {
    // Get additional user details from database
    const userRes = await client.query(
      'SELECT first_name, last_name, category, is_admin, company_id FROM users WHERE id = $1',
      [locals.user.userId]
    );
    
    if (userRes.rows.length > 0) {
      const user = userRes.rows[0];
      
      // Get company name and category if user belongs to a company
      let companyName = null;
      let companyCategory = null;
      if (user.company_id) {
        const companyRes = await client.query(
          'SELECT company_name, category FROM companies WHERE id = $1',
          [user.company_id]
        );
        if (companyRes.rows.length > 0) {
          companyName = companyRes.rows[0].company_name;
          companyCategory = companyRes.rows[0].category;
        }
      }
      
      userInfo = {
        username: locals.user.username,
        firstName: user.first_name,
        lastName: user.last_name,
        category: user.category,
        isAdmin: user.is_admin,
        clientId: user.company_id,
        companyName,
        companyCategory,
        isImpersonation: locals.user.isImpersonation || false,
        originalAdminId: locals.user.originalAdminId
      };
    }
  }

  // For default pages or unauthenticated users, use default branding (ReadyMedGo)
  if (DEFAULT_PAGES.has(url.pathname) || !locals.user) {
    const brandingData = await getBranding(null, client);
    return { 
      branding: brandingData?.branding ?? null, 
      brandingCss: brandingData?.css ?? null, 
      logoUrl: brandingData?.logoUrl ?? null,
      userInfo
    };
  }

  // Special case: For test page, use the company_id from URL parameter
  if (url.pathname === '/admin/branding-settings/test-page') {
    const clientIdParam = url.searchParams.get('company_id');
    
    if (clientIdParam) {
      const clientId = Number(clientIdParam);
      
      if (!isNaN(clientId)) {
        const brandingData = await getBranding(clientId, client);
        
        return {
          branding: brandingData?.branding ?? null,
          brandingCss: brandingData?.css ?? null,
          logoUrl: brandingData?.logoUrl ?? null,
          userInfo
        };
      }
    }
    
    // Fallback: if no valid company_id, use default branding
    const defaultBrandingData = await getBranding(null, client);
    return {
      branding: defaultBrandingData?.branding ?? null,
      brandingCss: defaultBrandingData?.css ?? null,
      logoUrl: defaultBrandingData?.logoUrl ?? null,
      userInfo
    };
  }

  // For all other authenticated users (admins, providers, referrers), use their specific client branding
          const brandingData = await getBranding(locals.user?.company_id ?? null, client);

  if (!brandingData) {
    return { branding: null, brandingCss: null, logoUrl: null, userInfo };
  }

  return {
    branding: brandingData.branding,
    brandingCss: brandingData.css,
    logoUrl: brandingData.logoUrl,
    userInfo
  };
};
