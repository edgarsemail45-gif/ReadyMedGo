import type { Client, Pool } from 'pg';

export interface BrandingData {
  primary_colour?: string;
  primary_colour_hover?: string;
  primary_colour_dark?: string;
  primary_colour_light?: string;
  primary_colour_rgb?: string;
  brand_bg?: string;
  secondary_bg?: string;
  logo_primary_color?: string;
  logo_secondary_color?: string;
  logo_shadow_color?: string;
  [key: string]: unknown;
}

export interface BrandingPayload {
  branding: BrandingData;
  css: string;
  logoUrl: string | null;
}

export function buildCss(b: any): string {
  return `
    /* Branding CSS - Generated at ${Date.now()} */
    :root {
      --color-primary: ${b.primary_colour ?? '#ff6f00'};
      --color-primary-hover: ${b.primary_colour_hover ?? '#ffa040'};
      --color-primary-dark: ${b.primary_colour_dark ?? '#cc5600'};
      --color-primary-light: ${b.primary_colour_light ?? '#e1e1e1'};
      --color-primary-rgb: ${b.primary_colour_rgb ?? '255, 111, 0'};
      --color-brand-bg: ${b.brand_bg ?? '#ffffff'};
      --color-secondary-bg: ${b.secondary_bg ?? '#f8f8f8'};
      --logo-primary-color: ${b.logo_primary_color ?? '#777777'};
      --logo-secondary-color: ${b.logo_secondary_color ?? '#777777'};
      --logo-shadow-color: ${b.logo_shadow_color ?? '#000000'};
    }
    
    /* Force override all button styles with maximum specificity */
    html body .button, html body button, html body a.button, html body input[type="submit"], html body input[type="button"] {
      background: ${b.primary_colour ?? '#ff6f00'} !important;
      box-shadow: 0 4px 0 ${b.primary_colour_dark ?? b.primary_colour ?? '#cc5600'} !important;
    }
    
    html body .button:hover, html body button:hover, html body a.button:hover, html body input[type="submit"]:hover, html body input[type="button"]:hover {
      background-color: ${b.primary_colour_hover ?? b.primary_colour ?? '#ffa040'} !important;
    }
    
    /* Preserve danger button styling */
    html body .button.danger {
      background: #cc3232 !important;
      box-shadow: 0 4px 0 #962323 !important;
    }
    
    html body .button.danger:hover {
      background-color: #962323 !important;
    }
    
    html body .input-base:focus {
      border-color: ${b.primary_colour ?? '#ff6f00'} !important;
      box-shadow: 0 0 0 2px rgba(var(--color-primary-rgb), 0.2) !important;
    }
    
    /* Override top bar and bottom bar with maximum specificity */
    html body .top-bar, html body .bottom-bar {
      background-color: ${b.primary_colour_light ?? b.primary_colour ?? '#e1e1e1'} !important;
    }
    
    /* Force override any inline styles with maximum specificity */
    html body *[style*="background"] {
      background: ${b.primary_colour ?? '#ff6f00'} !important;
    }
    
    /* Additional high-specificity overrides */
    html body div.button,
    html body span.button,
    html body label.button {
      background: ${b.primary_colour ?? '#ff6f00'} !important;
      box-shadow: 0 4px 0 ${b.primary_colour_dark ?? b.primary_colour ?? '#cc5600'} !important;
    }
    
    html body div.button:hover,
    html body span.button:hover,
    html body label.button:hover {
      background-color: ${b.primary_colour_hover ?? b.primary_colour ?? '#ffa040'} !important;
    }
  `.trim();
}

export async function getBranding(
  clientId: number | null,
  db: Pool | Client
): Promise<BrandingPayload | null> {
  // If clientId is null, check for default branding (company_id = 1 for ReadyMedGo)
  if (!clientId || isNaN(clientId)) {
    const defaultBrandingRes = await db.query(
      'SELECT * FROM branding_settings WHERE company_id = 1 LIMIT 1'
    );
    
    if (!defaultBrandingRes.rows.length) {
      return null;
    }
    
    const branding = defaultBrandingRes.rows[0];
    
    return {
      branding,
      css: buildCss(branding),
      logoUrl: null // Default branding doesn't have a logo
    };
  }

  const brandingRes = await db.query(
    'SELECT * FROM branding_settings WHERE company_id = $1 LIMIT 1',
    [clientId]
  );

  const providerRes = await db.query(
    'SELECT provider_id FROM provider_clients WHERE company_id = $1 LIMIT 1',
    [clientId]
  );

  const providerId = providerRes.rows[0]?.provider_id ?? clientId;

  const logoRes = await db.query(
    'SELECT logo_url, updated_at FROM provider_logos WHERE company_id = $1 LIMIT 1',
    [providerId]
  );

  const branding = brandingRes.rows[0];
  const logo = logoRes.rows[0];

  const logoUrl = logo?.logo_url
    ? `${logo.logo_url}?v=${new Date(logo.updated_at).getTime()}`
    : null;

  // If no branding found, return null
  if (!branding) {
    return null;
  }

  return {
    branding,
    css: buildCss(branding),
    logoUrl
  };
}
