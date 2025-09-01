import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { client } from '$lib/db';
import { getBranding } from '$lib/server/branding';

export const load: PageServerLoad = async ({ locals, url }) => {
  const u = locals.user;
  if (!u) throw error(401, 'login');

  const idParam = url.searchParams.get('company_id');
  const clientId = idParam ? Number(idParam) : u.company_id;
  
  if (!clientId || isNaN(clientId)) throw error(400, 'Missing or invalid company_id');

  try {
    const result = await getBranding(clientId, client);
    
    if (!result) {
      // If no branding found, return default values
      return {
        branding: {
          company_id: clientId,
          primary_colour: '#ff6f00',
          primary_colour_hover: '#ffa040',
          primary_colour_dark: '#cc5600',
          primary_colour_light: '#e1e1e1',
          brand_bg: '#ffffff',
          secondary_bg: '#f8f8f8',
          logo_primary_color: '#777777',
          logo_secondary_color: '#777777',
          logo_shadow_color: '#000000'
        }
      };
    }
    
    return {
      branding: result.branding
    };
  } catch (err) {
    console.error('Error loading branding:', err);
    // Return default branding on error
    return {
      branding: {
        company_id: clientId,
        primary_colour: '#ff6f00',
        primary_colour_hover: '#ffa040',
        primary_colour_dark: '#cc5600',
        primary_colour_light: '#e1e1e1',
        brand_bg: '#ffffff',
        secondary_bg: '#f8f8f8',
        logo_primary_color: '#777777',
        logo_secondary_color: '#777777',
        logo_shadow_color: '#000000'
      }
    };
  }
};
