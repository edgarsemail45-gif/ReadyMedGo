import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  console.log('IN +page.server.ts, locals.user =', locals.user); // optional debug

  const user = locals.user;

  if (!user || !user.is_admin) {
    throw redirect(302, '/unauthorised'); // or '/login'
  }

  return { user }; // makes user available in $page.data.user
};
