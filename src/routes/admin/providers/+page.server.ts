import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { client } from '$lib/db';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  // Get company category from database if not in user object
  let company_category = user?.company_category;
  if (!company_category && user?.company_id) {
    const companyRes = await client.query('SELECT category FROM companies WHERE id = $1', [user.company_id]);
    if (companyRes.rows.length > 0) {
      company_category = companyRes.rows[0].category;
    }
  }

  // Only platform admins can access this page
  if (!user?.is_admin || user.category !== 'admin' || company_category !== 'platform') {
    throw error(403, 'Access Denied');
  }

  try {
    // Get all providers (companies with category 'provider')
    const providersResult = await client.query(
      'SELECT id, company_name FROM companies WHERE category = $1 ORDER BY company_name',
      ['provider']
    );
    const providers = providersResult.rows;

    // Get all clients (companies with category 'client')
    const clientsResult = await client.query(
      'SELECT id, company_name FROM companies WHERE category = $1 ORDER BY company_name',
      ['client']
    );
    const clients = clientsResult.rows;

    // Get existing provider-client relationships with names
    const relationshipsResult = await client.query(`
      SELECT 
        pc.provider_id,
        pc.company_id,
        p.company_name as provider_name,
        c.company_name as client_name,
        pc.created_at as assigned_date
      FROM provider_clients pc
      JOIN companies p ON pc.provider_id = p.id
              JOIN companies c ON pc.company_id = c.id
      ORDER BY p.company_name, c.company_name
    `);
    const providerClientRelationships = relationshipsResult.rows;

    return {
      providers,
      clients,
      providerClientRelationships
    };
  } catch (err) {
    console.error('Error loading providers page data:', err);
    throw error(500, 'Failed to load data');
  }
};
