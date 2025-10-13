import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  if (!user || !user.is_admin || (user.category !== 'admin' && user.category !== 'provider')) {
    throw redirect(302, '/unauthorised');
  }

  return { user };
};

