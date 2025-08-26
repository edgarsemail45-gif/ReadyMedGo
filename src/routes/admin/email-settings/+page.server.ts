import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  const isPlatformAdmin = user?.category === 'platform';
  const isProviderAdmin = user?.category === 'provider' && user.is_admin;

  if (!isPlatformAdmin && !isProviderAdmin) {
    throw error(403, 'Access Denied');
  }

  return {
    userCategory: user.category,
    isAdmin: user.is_admin,
    userClientId: user.client_id,
    userClientName: user.client_name || user.company_name
  };
};
