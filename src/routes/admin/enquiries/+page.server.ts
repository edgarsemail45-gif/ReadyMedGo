import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  // Platform admins and provider admins can access this page
  const isPlatformAdmin = user?.category === 'admin' && user?.is_admin && user?.company_category === 'platform';
  const isProviderAdmin = user?.category === 'admin' && user?.is_admin && user?.company_category === 'provider';
  
  if (!isPlatformAdmin && !isProviderAdmin) {
    throw error(403, 'Access Denied');
  }

  return {
    userCategory: user.category,
    isAdmin: user.is_admin
  };
};
