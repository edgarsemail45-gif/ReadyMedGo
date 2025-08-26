import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  return {
    userCategory: locals.user?.category || 'user',
    isAdmin: locals.user?.is_admin || false
  };
};
