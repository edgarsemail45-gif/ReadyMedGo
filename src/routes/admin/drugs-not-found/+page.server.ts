import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  // Only platform admins can access this page
  if (!user?.is_admin || user.category !== 'admin' || user.company_category !== 'platform') {
    throw error(403, 'Access Denied');
  }

  return {};
};
