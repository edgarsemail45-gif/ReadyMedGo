import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  if (!user?.is_admin || (user.category !== 'admin' && user.category !== 'provider')) {
    throw error(403, 'Access Denied');
  }

  return {
    userCategory: user.category,
    isAdmin: user.is_admin
  };
};
