<script>
  export let data;
  import { onMount } from 'svelte';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  let debugInfo = {
    brandingLoaded: false,
    cssApplied: false,
    errors: [],
    cssVariables: {}
  };

  // Debug: log the data received from layout
  onMount(() => {
    console.log('Test page - data from layout:', data);
    console.log('Test page - branding:', data.branding);
    
    debugInfo.brandingLoaded = !!data.branding && Object.keys(data.branding).length > 0;
    
    // Apply the branding CSS to the page
    if (data.branding && Object.keys(data.branding).length > 0) {
      try {
        applyBranding(data.branding);
        debugInfo.cssApplied = true;
      } catch (err) {
        console.error('Error applying branding:', err);
        debugInfo.errors.push(`Error applying branding: ${err.message}`);
      }
    } else {
      debugInfo.errors.push('No branding data received');
    }
  });

  function applyBranding(branding) {
    console.log('Applying branding:', branding);
    
    // Create CSS custom properties
    const cssVars = {
      '--color-primary': branding.primary_colour || '#ff6f00',
      '--color-primary-hover': branding.primary_colour_hover || '#ffa040',
      '--color-primary-dark': branding.primary_colour_dark || '#cc5600',
      '--color-primary-light': branding.primary_colour_light || '#e1e1e1',
      '--color-brand-bg': branding.brand_bg || '#ffffff',
      '--color-secondary-bg': branding.secondary_bg || '#f8f8f8',
      '--logo-primary-color': branding.logo_primary_color || '#777777',
      '--logo-secondary-color': branding.logo_secondary_color || '#777777',
      '--logo-shadow-color': branding.logo_shadow_color || '#000000'
    };

    // Store CSS variables for debugging
    debugInfo.cssVariables = cssVars;

    // Apply CSS variables to the document root
    Object.entries(cssVars).forEach(([property, value]) => {
      document.documentElement.style.setProperty(property, value);
      console.log(`Set CSS variable ${property} = ${value}`);
    });

    // Create and inject custom CSS for buttons and other elements
    const customCSS = `
      .test-button {
        background: ${branding.primary_colour || '#ff6f00'} !important;
        box-shadow: 0 4px 0 ${branding.primary_colour_dark || branding.primary_colour || '#cc5600'} !important;
        color: white !important;
        padding: 12px 24px !important;
        border: none !important;
        border-radius: 6px !important;
        font-size: 16px !important;
        cursor: pointer !important;
        transition: all 0.2s ease !important;
      }
      
      .test-button:hover {
        background-color: ${branding.primary_colour_hover || branding.primary_colour || '#ffa040'} !important;
        transform: translateY(-2px) !important;
      }
      
      .test-button:active {
        transform: translateY(0) !important;
        box-shadow: 0 2px 0 ${branding.primary_colour_dark || branding.primary_colour || '#cc5600'} !important;
      }
      
      .test-card {
        background: ${branding.brand_bg || '#ffffff'} !important;
        border: 2px solid ${branding.primary_colour || '#ff6f00'} !important;
        border-radius: 8px !important;
        padding: 20px !important;
        margin: 10px 0 !important;
      }
      
      .test-secondary-bg {
        background: ${branding.secondary_bg || '#f8f8f8'} !important;
        padding: 20px !important;
        border-radius: 8px !important;
        margin: 10px 0 !important;
      }
      
      .test-primary-text {
        color: ${branding.primary_colour || '#ff6f00'} !important;
        font-weight: bold !important;
      }
      
      .test-logo-preview {
        background: ${branding.logo_primary_color || '#777777'} !important;
        color: white !important;
        padding: 20px !important;
        border-radius: 8px !important;
        text-align: center !important;
        margin: 10px 0 !important;
        box-shadow: 0 4px 8px ${branding.logo_shadow_color || '#000000'} !important;
      }
    `;

    // Remove any existing custom CSS
    const existingStyle = document.getElementById('branding-test-css');
    if (existingStyle) {
      existingStyle.remove();
    }

    // Inject new CSS
    const style = document.createElement('style');
    style.id = 'branding-test-css';
    style.textContent = customCSS;
    document.head.appendChild(style);
    
    console.log('Custom CSS injected:', customCSS);
  }

  function refreshBranding() {
    if (data.branding && Object.keys(data.branding).length > 0) {
      applyBranding(data.branding);
      debugInfo.cssApplied = true;
    }
  }
</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button small" on:click={() => (window.location.href = '/admin/branding-settings')}>← Branding Config</button>
  </div>
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<div class="content-container">
  <h2 class="typo-subtitle pb-5">Branding Test Page</h2>
  
  <!-- Debug info -->
  <div style="margin-bottom: 2rem; padding: 1rem; background: #f5f5f5; border-radius: 4px;">
    <h3>Debug Information</h3>
    <p><strong>Status:</strong> Branding Loaded: {debugInfo.brandingLoaded ? '✅ Yes' : '❌ No'} | CSS Applied: {debugInfo.cssApplied ? '✅ Yes' : '❌ No'}</p>
            <p><strong>Company ID:</strong> {data.branding?.company_id || 'Not set'}</p>
    <p><strong>Branding Data:</strong></p>
    <pre style="background: white; padding: 1rem; border-radius: 4px; overflow-x: auto;">{JSON.stringify(data.branding, null, 2)}</pre>
    
    {#if debugInfo.errors.length > 0}
      <p><strong>Errors:</strong></p>
      <ul style="color: red;">
        {#each debugInfo.errors as error}
          <li>{error}</li>
        {/each}
      </ul>
    {/if}
    
    {#if debugInfo.cssVariables && Object.keys(debugInfo.cssVariables).length > 0}
      <p><strong>CSS Variables Applied:</strong></p>
      <pre style="background: white; padding: 1rem; border-radius: 4px; overflow-x: auto;">{JSON.stringify(debugInfo.cssVariables, null, 2)}</pre>
    {/if}
    
    <button class="button small" on:click={refreshBranding}>Refresh Branding</button>
  </div>
  
  <!-- Branding Preview Section -->
  <div class="test-card">
    <h3 class="test-primary-text">Primary Color Test</h3>
    <p>This section shows the primary color: <span style="color: {data.branding?.primary_colour || '#ff6f00'}">{data.branding?.primary_colour || '#ff6f00'}</span></p>
    <button class="test-button">Primary Button</button>
    <button class="test-button" style="margin-left: 10px;">Another Button</button>
  </div>

  <div class="test-secondary-bg">
    <h3>Secondary Background Test</h3>
    <p>This section uses the secondary background color: {data.branding?.secondary_bg || '#f8f8f8'}</p>
    <p>Primary color text: <span class="test-primary-text">This should be in primary color</span></p>
  </div>

  <div class="test-card">
    <h3>Color Palette Test</h3>
    <div style="display: flex; gap: 10px; flex-wrap: wrap; margin: 15px 0;">
      <div style="background: {data.branding?.primary_colour || '#ff6f00'}; color: white; padding: 10px; border-radius: 4px; min-width: 100px; text-align: center;">
        Primary<br/>{data.branding?.primary_colour || '#ff6f00'}
      </div>
      <div style="background: {data.branding?.primary_colour_hover || '#ffa040'}; color: white; padding: 10px; border-radius: 4px; min-width: 100px; text-align: center;">
        Hover<br/>{data.branding?.primary_colour_hover || '#ffa040'}
      </div>
      <div style="background: {data.branding?.primary_colour_dark || '#cc5600'}; color: white; padding: 10px; border-radius: 4px; min-width: 100px; text-align: center;">
        Dark<br/>{data.branding?.primary_colour_dark || '#cc5600'}
      </div>
      <div style="background: {data.branding?.primary_colour_light || '#e1e1e1'}; color: black; padding: 10px; border-radius: 4px; min-width: 100px; text-align: center;">
        Light<br/>{data.branding?.primary_colour_light || '#e1e1e1'}
      </div>
    </div>
  </div>

  <div class="test-logo-preview">
    <h3>Logo Color Preview</h3>
    <p>Primary Logo Color: {data.branding?.logo_primary_color || '#777777'}</p>
    <p>Secondary Logo Color: {data.branding?.logo_secondary_color || '#777777'}</p>
    <p>Shadow Color: {data.branding?.logo_shadow_color || '#000000'}</p>
  </div>

  <div class="test-card">
    <h3>Form Elements Test</h3>
    <input type="text" placeholder="Test input field" class="input-base" style="margin-right: 10px;" />
    <select class="input-base">
      <option>Test dropdown</option>
      <option>Option 1</option>
      <option>Option 2</option>
    </select>
  </div>

  <div class="test-secondary-bg">
    <h3>CSS Variables Test</h3>
    <p>Check the browser's developer tools to see the CSS custom properties applied to :root</p>
    <p>Primary color variable: <code>--color-primary</code> = <span style="color: {data.branding?.primary_colour || '#ff6f00'}">{data.branding?.primary_colour || '#ff6f00'}</span></p>
  </div>
</div>

<style>
  .content-container {
    padding: 20px;
    max-width: 1200px;
    margin: 0 auto;
  }
  
  .test-button {
    font-family: inherit;
    font-size: 16px;
  }
  
  .input-base {
    padding: 8px 12px;
    border: 1px solid #ccc;
    border-radius: 4px;
    font-size: 14px;
  }
  
  .input-base:focus {
    outline: none;
    border-color: var(--color-primary, #ff6f00);
    box-shadow: 0 0 0 2px rgba(255, 111, 0, 0.2);
  }
</style>