// src/routes/dashboard-clinician/+page.server.ts
import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  if (!user) {
    throw redirect(302, '/login');
  }

    const category = user.category?.toLowerCase?.();

    const isClinician = category === 'clinician';
    const isAdmin = category === 'admin' || user.is_admin === true;

    if (!isClinician && !isAdmin) {
      throw redirect(302, '/unauthorised');
    }


  return {};
};
