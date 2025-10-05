<!-- src/routes/admin/branding-settings/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  export let data: {
    canPickClient: boolean;
    initialClient: number | null;
  };

  interface Client {
    id: number;
    company_name: string;
    category?: string;
  }

  let clients: Client[] = [];
  let selectedClient: number | null = null;
  let selectedClientCategory: string = '';

  let colours = {
    primary_colour: '',
    primary_colour_hover: '',
    primary_colour_dark: '',
    primary_colour_light: '',
    brand_bg: '',
    secondary_bg: '',
    logo_primary_color: '',
    logo_secondary_color: '',
    logo_shadow_color: ''
  };

  let logoFile: File | null = null;
  let existingLogoUrl = '';
  let showLogoModal = false; // Change from showLogoUpload to showLogoModal
  let showSuccessModal = false;
  let successMessage = '';

async function loadBranding(id: number | null) {
  if (id === null) {
    // Handle default branding (company_id = 1 for ReadyMedGo)
    selectedClient = 1;
    selectedClientCategory = 'platform';
    
    const res = await fetch(`${BASE_URL}/api/branding-settings?company_id=1`, {
      credentials: 'include'
    });

    const json = await res.json();

    colours = {
      primary_colour: json.primary_colour || '',
      primary_colour_hover: json.primary_colour_hover || '',
      primary_colour_dark: json.primary_colour_dark || '',
      primary_colour_light: json.primary_colour_light || '',
      brand_bg: json.brand_bg || '',
      secondary_bg: json.secondary_bg || '',
      logo_primary_color: json.logo_primary_color || '#777777',
      logo_secondary_color: json.logo_secondary_color || '#777777',
      logo_shadow_color: json.logo_shadow_color || '#000000'
    };

    existingLogoUrl = json.logo_url ?? '';
    logoFile = null;
    showLogoModal = false; // Reset modal state
    return;
  }

  if (!id || isNaN(id)) return;

  selectedClient = id;
  
  // Find the category of the selected client
  const selectedClientData = clients.find(c => c.id === id);
  selectedClientCategory = selectedClientData?.category || '';

        const res = await fetch(`${BASE_URL}/api/branding-settings?company_id=${id}`, {
    credentials: 'include'
  });

  const json = await res.json();

  colours = {
    primary_colour: json.primary_colour || '',
    primary_colour_hover: json.primary_colour_hover || '',
    primary_colour_dark: json.primary_colour_dark || '',
    primary_colour_light: json.primary_colour_light || '',
    brand_bg: json.brand_bg || '',
    secondary_bg: json.secondary_bg || '',
    logo_primary_color: json.logo_primary_color || '#777777',
    logo_secondary_color: json.logo_secondary_color || '#777777',
    logo_shadow_color: json.logo_shadow_color || '#000000'
  };

  existingLogoUrl = json.logo_url ?? '';
  logoFile = null; // clear any previously selected local file
  showLogoModal = false; // Reset modal state
}

onMount(async () => {
  if (data.canPickClient) {
    // Platform admins can pick any client
    const res = await fetch(`${BASE_URL}/api/linked-clients`, {
      credentials: 'include'
    });
    const json = await res.json();
    clients = json.rows;
  } else {
    // Provider admins can only see their own provider company + linked clients
    const res = await fetch(`${BASE_URL}/api/linked-clients`, {
      credentials: 'include'
    });
    const json = await res.json();
    clients = json.rows;
  }

  // Only set the initial selected client if none is currently selected
  if (selectedClient === null) {
    selectedClient = data.initialClient;
    
    if (data.initialClient === 1) {
      selectedClientCategory = 'platform';
    } else {
      // Find the category of the selected client from the loaded clients
      const selectedClientData = clients.find(c => c.id === data.initialClient);
      selectedClientCategory = selectedClientData?.category || '';
    }
    
    await loadBranding(selectedClient);
  }
});

  async function save() {
    try {
      const response = await fetch(`${BASE_URL}/api/saveBranding`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ targetClientId: selectedClient, ...colours })
    });
      
      if (response.ok) {
        successMessage = 'Branding settings saved successfully!';
        showSuccessModal = true;
      } else {
        successMessage = 'Failed to save branding settings. Please try again.';
        showSuccessModal = true;
      }
    } catch (error) {
      console.error('Error saving branding:', error);
      successMessage = 'Error saving branding settings. Please try again.';
      showSuccessModal = true;
    }
  }

async function uploadLogo() {
  if (!logoFile || !selectedClient) return;

  const fd = new FormData();
  fd.append('logo', logoFile);
  fd.append('targetClientId', selectedClient.toString());

  try {
    const response = await fetch(`${BASE_URL}/api/uploadLogo`, {
      method: 'POST',
      body: fd,
      credentials: 'include'
    });

    if (response.ok) {
      const result = await response.json();
      // Immediately update the logo display with the new URL
      if (result.logo_url) {
        existingLogoUrl = result.logo_url;
        // Clear the file input and preview
        logoFile = null;
        // Reset the file input element
        const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
        if (fileInput) fileInput.value = '';
        // Close modal automatically
        showLogoModal = false;
      }
    } else {
      successMessage = 'Failed to upload logo. Please try again.';
      showSuccessModal = true;
    }
  } catch (err) {
    console.error('Error uploading logo:', err);
    successMessage = 'Error uploading logo. Please try again.';
    showSuccessModal = true;
  }
}

  function testLink() {
          const clientParam = selectedClient ? `?company_id=${selectedClient}` : '';
    const fullUrl = `/admin/branding-settings/test-page${clientParam}`;
    window.open(fullUrl, '_blank');
  }

  async function generateTestReport() {
    try {
      // Pass the selected client ID to the API
      const body = selectedClient ? { targetClientId: selectedClient } : {};
      
      const res = await fetch(`${BASE_URL}/api/generateTestReport`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
      });
      
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'test-report.docx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } else {
        const errorData = await res.json();
        successMessage = errorData.error || 'Failed to generate test report';
        showSuccessModal = true;
      }
    } catch (err) {
      console.error('Error generating test report:', err);
      successMessage = 'Error generating test report';
      showSuccessModal = true;
    }
  }

  async function debugLogos() {
    try {
      const res = await fetch(`${BASE_URL}/api/debug-logos`, {
        credentials: 'include'
      });
      
      if (res.ok) {
        const data = await res.json();
        console.log('Debug logos data:', data);
        successMessage = 'Check console for debug information';
        showSuccessModal = true;
      } else {
        successMessage = 'Failed to get debug information';
        showSuccessModal = true;
      }
    } catch (err) {
      console.error('Error getting debug info:', err);
      successMessage = 'Error getting debug information';
      showSuccessModal = true;
    }
  }

  function getAdminLink(): string {
    return '/admin';
  }
</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => (window.location.href = getAdminLink())}>
      ← Admin
    </button>
  </div>
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

  <div class="content-container">
    <h2 class="typo-subtitle pt-5 pb-5">Branding Settings</h2>
    
<!-- Both platform and provider admins see the clickable company list -->
<p class="typo-subtitle align-left pb-5 pt-5">Available Companies</p>
<div class="company-list">
  {#each clients as c}
    <div class="company-item" class:selected={selectedClient === c.id} on:click={() => {
      selectedClient = c.id;
      loadBranding(c.id);
    }}>
      {c.company_name} ({c.category || 'unknown'})
    </div>
  {/each}
</div>

{#if selectedClientCategory === 'provider'}
<p class="typo-subtitle align-left pt-5 pb-5">Logo</p>

{#if existingLogoUrl}
  <div class="logo-container" style="border: 3px solid {colours.primary_colour_dark || '#333'}; border-radius: 8px; padding: 1rem; display: inline-block; margin-bottom: 1rem;">
    <img src={existingLogoUrl.startsWith('http') ? existingLogoUrl : `${BASE_URL}${existingLogoUrl}`} alt="logo" style="max-height:80px; display: block;" />
  </div>
  
  <div class="logo-actions" style="margin-bottom: 1rem;">
    <button class="button small" on:click={() => showLogoModal = true}>Replace Logo</button>
    <a class="button small" href={existingLogoUrl.startsWith('http') ? existingLogoUrl : `${BASE_URL}${existingLogoUrl}`} download style="text-decoration: none;">Download</a>
    <button class="button small" on:click={generateTestReport}>Test Report</button>
  </div>
{:else}
  <!-- Show file input directly when no existing logo -->
  <div class="report-pill input-narrow" style="gap: 0.75rem;">
    <input type="file" on:change={(e) => {
      const target = e.target as HTMLInputElement;
      logoFile = target.files?.[0] ?? null;
    }} />
  </div>
  <button class="button small" on:click={uploadLogo}>Upload</button>
{/if}
{/if}

<p class="typo-subtitle align-left pt-5 pb-5" style="margin-top: 2rem;">Colours</p>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.primary_colour} />
  <span class="severity-pill" style="background-color: {colours.primary_colour}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Primary</span>
</div>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.primary_colour_hover} />
  <span class="severity-pill" style="background-color: {colours.primary_colour_hover}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Primary Hover</span>
</div>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.primary_colour_dark} />
  <span class="severity-pill" style="background-color: {colours.primary_colour_dark}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Primary Dark</span>
</div>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.primary_colour_light} />
  <span class="severity-pill" style="background-color: {colours.primary_colour_light}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Primary Light</span>
</div>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.brand_bg} />
  <span class="severity-pill" style="background-color: {colours.brand_bg}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Brand Background</span>
</div>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.secondary_bg} />
  <span class="severity-pill" style="background-color: {colours.secondary_bg}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Secondary Background</span>
</div>

<p class="typo-subtitle align-left pt-5 pb-5" style="margin-top: 2rem;">Logo Colors</p>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.logo_primary_color} />
  <span class="severity-pill" style="background-color: {colours.logo_primary_color}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Logo Primary Color</span>
</div>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.logo_secondary_color} />
  <span class="severity-pill" style="background-color: {colours.logo_secondary_color}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Logo Secondary Color</span>
</div>

<div class="report-pill input-narrow">
  <input type="color" bind:value={colours.logo_shadow_color} />
  <span class="severity-pill" style="background-color: {colours.logo_shadow_color}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;"></span>
  <span class="typo-body" style="margin-left: auto;">Logo Shadow Color</span>
</div>

<div class="button-group" style="margin-top: 1rem; margin-bottom: 2rem;">
  <button class="button small" on:click={save}>Save</button>
  <button class="button small" on:click={testLink}>Test page</button>
  <button class="button small" on:click={debugLogos}>Debug Logos</button>
</div>

    <!-- Add bottom padding to prevent content from being cut off by bottom bar -->
    <div style="height: 100px;"></div>
  </div>

  <!-- Logo Replace Modal -->
  {#if showLogoModal}
    <div class="modal-backdrop" in:fade out:fade>
      <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
        <h3>Replace Logo</h3>
        
        <div class="form-group">
          <label class="input-label">Choose New Logo File</label>
          <input 
            type="file" 
            accept="image/*"
            on:change={(e) => {
              const target = e.target as HTMLInputElement;
              logoFile = target.files?.[0] ?? null;
            }} 
            class="input-base typo-body"
          />
        </div>

        {#if logoFile}
          <div class="form-group">
            <label class="input-label">Preview</label>
            <img src={URL.createObjectURL(logoFile)} alt="preview" style="max-height:120px; max-width:100%; border: 1px solid #ddd; border-radius: 4px;" />
          </div>
        {/if}

        <div class="modal-buttons">
          <button class="button small" on:click={async () => {
            if (logoFile) {
              await uploadLogo();
              showLogoModal = false;
            }
          }} disabled={!logoFile}>Upload</button>
          <button class="button small" on:click={() => showLogoModal = false}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Success/Error Modal -->
  {#if showSuccessModal}
    <div class="modal-backdrop" in:fade out:fade>
      <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
        <h3>{successMessage.includes('successfully') ? 'Success!' : 'Notice'}</h3>
        
        <div class="form-group">
          <p class="typo-body">{successMessage}</p>
        </div>

        <div class="modal-buttons">
          <button class="button small" on:click={() => showSuccessModal = false}>
            OK
          </button>
        </div>
      </div>
    </div>
  {/if}

<style>
  .company-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-bottom: 1rem;
    max-width: 400px; /* Limit the width like a dropdown */
  }

  .company-item {
    padding: 0.75rem 1rem;
    border: 1px solid #ddd;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.2s;
    background: white;
  }

  .company-item:hover {
    background: #f5f5f5;
    border-color: #007bff;
  }

  .company-item.selected {
    background: #e3f2fd;
    border-color: #007bff;
    font-weight: 600;
  }
</style>
