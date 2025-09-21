import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
// @ts-ignore: importing .js module into .ts file
import { client } from '$lib/db';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  if (!user || !user.is_admin || (user.category !== 'admin' && user.category !== 'provider')) {
    throw redirect(302, '/unauthorised');
  }

  // Get company category from database
  let company_category = null;
  if (user.company_id) {
    const companyRes = await client.query(
      'SELECT category FROM companies WHERE id = $1',
      [user.company_id]
    );
    if (companyRes.rows.length > 0) {
      company_category = companyRes.rows[0].category;
    }
  }

  // Add company_category to user object
  const userWithCompanyCategory = {
    ...user,
    company_category
  };

  return { user: userWithCompanyCategory };
};
