<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  export let data;
  let user = data.user;

  let xeroConfig = {
    isConnected: false,
    tenantId: '',
    clientId: '',
    clientSecret: '',
    redirectUri: '',
    appName: '',
    accessToken: '',
    refreshToken: '',
    tokenExpiry: null
  };

  let contactMappings: any[] = [];
  let clients: any[] = [];
  let loading = true;
  let error = null;
  let showAddMapping = false;
  let showConfigForm = false;
  
  // Modal states
  let showAlertModal = false;
  let showConfirmModal = false;
  let alertMessage = '';
  let confirmMessage = '';
  let confirmCallback: (() => void) | null = null;
  
  // Provider selection for platform admins
  let providers: any[] = [];
  let selectedProviderId = '';
  let isPlatformAdmin = user.category === 'admin' && user.is_admin;
  
  let newMapping = {
    clientCompany: '',
    xeroContactId: '',
    xeroContactName: '',
    billingRate: 0
  };

  let configForm = {
    appName: '',
    clientId: '',
    clientSecret: '',
    redirectUri: ''
  };

  onMount(async () => {
    if (isPlatformAdmin) {
      await loadProviders();
    }
    await loadXeroConfig();
    await loadContactMappings();
    await loadClients();
    loading = false;
  });

  async function loadProviders() {
    try {
      const response = await fetch(`${BASE_URL}/api/clients?category=provider`, {
        credentials: 'include'
      });
      
      if (response.ok) {
        providers = await response.json();
        if (providers.length > 0) {
          selectedProviderId = providers[0].id.toString();
        }
      }
    } catch (err) {
      console.error('Error loading providers:', err);
    }
  }

  async function loadXeroConfig() {
    try {
      const url = isPlatformAdmin && selectedProviderId 
        ? `${BASE_URL}/api/xero/config?providerId=${selectedProviderId}`
        : `${BASE_URL}/api/xero/config`;
        
      const response = await fetch(url, {
        credentials: 'include'
      });
      
      if (response.ok) {
        const config = await response.json();
        xeroConfig = { ...xeroConfig, ...config };
        
        // Populate config form with existing values
        configForm = {
          appName: config.appName || 'Drug Interaction Tool',
          clientId: config.clientId || '',
          clientSecret: config.clientSecret || '',
          redirectUri: config.redirectUri || 'http://localhost:3000/api/xero/callback'
        };
      }
    } catch (err) {
      console.error('Error loading Xero config:', err);
    }
  }

  async function loadContactMappings() {
    try {
      const url = isPlatformAdmin && selectedProviderId 
        ? `${BASE_URL}/api/xero/contact-mappings?providerId=${selectedProviderId}`
        : `${BASE_URL}/api/xero/contact-mappings`;
        
      const response = await fetch(url, {
        credentials: 'include'
      });
      
      if (response.ok) {
        contactMappings = await response.json();
      }
    } catch (err) {
      console.error('Error loading contact mappings:', err);
    }
  }

  async function loadClients() {
    try {
      const response = await fetch(`${BASE_URL}/api/xero/clients`, {
        credentials: 'include'
      });
      
      if (response.ok) {
        clients = await response.json();
      }
    } catch (err) {
      console.error('Error loading clients:', err);
    }
  }

  // Watch for provider changes
  $: if (isPlatformAdmin && selectedProviderId) {
    refreshAllData();
  }

  async function refreshAllData() {
    await loadXeroConfig();
    await loadContactMappings();
  }

  // Modal helper functions
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  function showConfirm(message: string, callback: () => void) {
    confirmMessage = message;
    confirmCallback = callback;
    showConfirmModal = true;
  }

  async function saveConfig() {
    if (!configForm.appName || !configForm.clientId || !configForm.clientSecret) {
      showAlert('Please fill in all required fields');
      return;
    }

    try {
      const url = isPlatformAdmin && selectedProviderId 
        ? `${BASE_URL}/api/xero/config?providerId=${selectedProviderId}`
        : `${BASE_URL}/api/xero/config`;
        
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(configForm)
      });

      if (response.ok) {
        showAlert('Configuration saved successfully');
        showConfigForm = false;
        await loadXeroConfig();
      } else {
        const error = await response.json();
        showAlert(error.error || 'Failed to save configuration');
      }
    } catch (err) {
      console.error('Error saving config:', err);
      showAlert('Failed to save configuration');
    }
  }

  async function connectToXero() {
    try {
      const url = isPlatformAdmin && selectedProviderId 
        ? `${BASE_URL}/api/xero/auth?providerId=${selectedProviderId}`
        : `${BASE_URL}/api/xero/auth`;
        
      const response = await fetch(url, {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        window.location.href = data.authUrl;
      } else {
        const error = await response.json();
        showAlert(error.error || 'Failed to start OAuth process');
      }
    } catch (err) {
      console.error('Error connecting to Xero:', err);
      showAlert('Failed to connect to Xero');
    }
  }

  async function disconnectFromXero() {
    showConfirm('Are you sure you want to disconnect from Xero?', async () => {
      try {
        const url = isPlatformAdmin && selectedProviderId 
          ? `${BASE_URL}/api/xero/disconnect?providerId=${selectedProviderId}`
          : `${BASE_URL}/api/xero/disconnect`;
          
        const response = await fetch(url, {
          method: 'POST',
          credentials: 'include'
        });

        if (response.ok) {
          showAlert('Disconnected from Xero successfully');
          await loadXeroConfig();
        } else {
          const error = await response.json();
          showAlert(error.error || 'Failed to disconnect from Xero');
        }
      } catch (err) {
        console.error('Error disconnecting from Xero:', err);
        showAlert('Failed to disconnect from Xero');
      }
    });
  }

  async function addMapping() {
    if (!newMapping.clientCompany || !newMapping.xeroContactName || !newMapping.billingRate) {
      showAlert('Please fill in all required fields');
      return;
    }

    try {
      const url = isPlatformAdmin && selectedProviderId 
        ? `${BASE_URL}/api/xero/contact-mappings?providerId=${selectedProviderId}`
        : `${BASE_URL}/api/xero/contact-mappings`;
        
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(newMapping)
      });

      if (response.ok) {
        showAlert('Contact mapping added successfully');
        showAddMapping = false;
        newMapping = {
          clientCompany: '',
          xeroContactId: '',
          xeroContactName: '',
          billingRate: 0
        };
        await loadContactMappings();
      } else {
        const error = await response.json();
        showAlert(error.error || 'Failed to add contact mapping');
      }
    } catch (err) {
      console.error('Error adding mapping:', err);
      showAlert('Failed to add contact mapping');
    }
  }

  async function deleteMapping(mappingId: number) {
    showConfirm('Are you sure you want to delete this contact mapping?', async () => {
      try {
        const url = isPlatformAdmin && selectedProviderId 
          ? `${BASE_URL}/api/xero/contact-mappings/${mappingId}?providerId=${selectedProviderId}`
          : `${BASE_URL}/api/xero/contact-mappings/${mappingId}`;
          
        const response = await fetch(url, {
          method: 'DELETE',
          credentials: 'include'
        });

        if (response.ok) {
          showAlert('Contact mapping deleted successfully');
          await loadContactMappings();
        } else {
          const error = await response.json();
          showAlert(error.error || 'Failed to delete contact mapping');
        }
      } catch (err) {
        console.error('Error deleting mapping:', err);
        showAlert('Failed to delete contact mapping');
      }
    });
  }

  async function handleLogout() {
    try {
      const res = await fetch(`${BASE_URL}/api/logout`, {
        method: 'POST',
        credentials: 'include'
      });

      if (res.ok) {
        window.location.href = '/';
      } else {
        console.error('Logout failed');
        // Fallback: redirect anyway
        window.location.href = '/';
      }
    } catch (err) {
      console.error('Error during logout:', err);
      // Fallback: redirect anyway
      window.location.href = '/';
    }
  }
</script>

<svelte:head>
  <title>Xero Settings - Admin</title>
</svelte:head>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => (window.location.href = '/admin')}>
      ← Admin
    </button>
  </div>
  <div class="logo"><span>Ready</span>Med<span>Go</span></div>
  <div class="top-bar-right">
    <button class="button" on:click={handleLogout}>Log Out</button>
  </div>
</div>

<!-- CONTENT -->
<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">Xero Settings</h2>

    {#if loading}
      <div class="loading">
        <p>Loading Xero configuration...</p>
      </div>
    {:else}
    <!-- Provider Selection for Platform Admins -->
    {#if isPlatformAdmin}
      <div class="card">
        <h2 class="typo-subtitle pb-5">Provider Selection</h2>
        <div class="form-group">
          <label>Select Provider</label>
          <select bind:value={selectedProviderId} class="input-base">
            {#each providers as provider}
              <option value={provider.id}>{provider.company_name}</option>
            {/each}
          </select>
          <small>Choose which provider's Xero configuration to view and manage</small>
        </div>
      </div>
    {/if}

    <!-- Xero Connection Status -->
    <div class="card">
      <h2 class="typo-subtitle pb-5">Xero Connection Status</h2>
      
      {#if xeroConfig.isConnected}
        <div class="connection-status connected">
          <span class="status-icon">✓</span>
          <span>Connected to Xero</span>
          <button class="button small danger" on:click={disconnectFromXero}>
            Disconnect
          </button>
        </div>
        <div class="connection-details">
          <p><strong>Tenant ID:</strong> {xeroConfig.tenantId}</p>
          <p><strong>App Name:</strong> {xeroConfig.appName}</p>
        </div>
      {:else}
        <div class="connection-status disconnected">
          <span class="status-icon">×</span>
          <span>Not connected to Xero</span>
          <button class="button small" on:click={connectToXero}>
            Connect to Xero
          </button>
        </div>
      {/if}
    </div>

    <!-- Xero App Configuration -->
    <div class="card">
      <h2 class="typo-subtitle pb-5">Xero App Configuration</h2>
      {#if !showConfigForm}
        <button class="button small" on:click={() => showConfigForm = true}>
          Configure App
        </button>
      {/if}

      {#if showConfigForm}
        <div class="config-form" in:fly={{ y: -20, duration: 300 }}>
          <div class="form-grid">
            <div class="form-group">
              <label>App Name</label>
              <input type="text" bind:value={configForm.appName} class="input-base" />
            </div>

            <div class="form-group">
              <label>Client ID</label>
              <input type="text" bind:value={configForm.clientId} class="input-base" />
            </div>

            <div class="form-group">
              <label>Client Secret</label>
              <input type="password" bind:value={configForm.clientSecret} class="input-base" />
            </div>

            <div class="form-group">
              <label>Redirect URI</label>
              <input type="text" bind:value={configForm.redirectUri} class="input-base" />
            </div>
          </div>

          <div class="form-actions">
            <button class="button small" on:click={saveConfig}>Save Configuration</button>
            <button class="button small pb-5" on:click={() => showConfigForm = false}>Cancel</button>
          </div>
        </div>
      {/if}
    </div>

    <!-- Contact Mappings -->
    <div class="card">
      <h2 class="typo-subtitle pb-5">Client to Xero Contact Mapping</h2>
      {#if !showAddMapping}
        <button class="button small pb-5" on:click={() => showAddMapping = true}>
          Add Mapping
        </button>
      {/if}

      {#if showAddMapping}
        <div class="mapping-form" in:fly={{ y: -20, duration: 300 }}>
          <div class="form-grid">
            <div class="form-group">
              <label>Client Company</label>
              <select bind:value={newMapping.clientCompany} class="input-base">
                <option value="">Select a client</option>
                {#each clients as client}
                  <option value={client.company}>{client.company}</option>
                {/each}
              </select>
            </div>

            <div class="form-group">
              <label>Xero Contact Name</label>
              <input type="text" bind:value={newMapping.xeroContactName} class="input-base" />
            </div>

            <div class="form-group">
              <label>Billing Rate ($)</label>
              <input type="number" bind:value={newMapping.billingRate} class="input-base" step="0.01" min="0" />
            </div>
          </div>

                                           <div class="form-actions">
              <button class="button small" on:click={addMapping}>Add Mapping</button>
              <button class="button small pb-5" on:click={() => showAddMapping = false}>Cancel</button>
            </div>
        </div>
      {/if}

      {#if contactMappings.length > 0}
        <table class="mappings-table">
          <thead>
            <tr>
              <th>Client Company</th>
              <th>Xero Contact Name</th>
              <th>Billing Rate</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {#each contactMappings as mapping}
              <tr>
                <td>{mapping.client_company}</td>
                <td>{mapping.xero_contact_name}</td>
                <td>${mapping.billing_rate}</td>
                <td>
                  <button 
                    class="button small danger" 
                    on:click={() => deleteMapping(mapping.id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <p class="no-mappings">No contact mappings found.</p>
      {/if}
    </div>
  {/if}
  </div>
</div>

<!-- Alert Modal -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Alert</h3>
      <p>{alertMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={() => showAlertModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<!-- Confirm Modal -->
{#if showConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Confirm Action</h3>
      <p>{confirmMessage}</p>
      <div class="modal-buttons">
        <button class="button small danger" on:click={() => { confirmCallback?.(); showConfirmModal = false; }}>Yes</button>
        <button class="button small" on:click={() => showConfirmModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .card {
    background: white;
    border-radius: 8px;
    padding: 1.5rem;
    margin-bottom: 1.5rem;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
  }

  .config-form {
    background: #f8f9fa;
    padding: 1rem;
    border-radius: 4px;
    margin-bottom: 1rem;
  }

  .config-info {
    background: #e7f3ff;
    padding: 1rem;
    border-radius: 4px;
    margin-bottom: 1rem;
    border-left: 4px solid #007bff;
  }

  .config-info a {
    color: #007bff;
    text-decoration: underline;
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 1rem;
  }

  .form-group {
    margin-bottom: 1rem;
  }

  .form-group label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: bold;
  }

  .form-group small {
    color: #666;
    font-size: 0.8rem;
  }

  .config-summary {
    background: #f8f9fa;
    padding: 1rem;
    border-radius: 4px;
  }

  .config-summary p {
    margin: 0.5rem 0;
  }

  .connection-status {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 1rem;
    border-radius: 4px;
    margin-bottom: 1rem;
  }

  .connection-status.connected {
    background-color: #d4edda;
    color: #155724;
    border: 1px solid #c3e6cb;
  }

  .connection-status.disconnected {
    background-color: #f8d7da;
    color: #721c24;
    border: 1px solid #f5c6cb;
  }

  .status-icon {
    font-size: 1.2em;
    font-weight: bold;
  }

  .connection-details {
    margin-top: 1rem;
  }

  .connection-info {
    margin-top: 1rem;
    color: #666;
  }

  .mapping-form {
    background: #f8f9fa;
    padding: 1rem;
    border-radius: 4px;
    margin-bottom: 1rem;
  }

  .form-actions {
    display: flex;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  .mappings-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 1rem;
  }

  .mappings-table th,
  .mappings-table td {
    padding: 0.75rem;
    text-align: left;
    border-bottom: 1px solid #ddd;
  }

  .mappings-table th {
    background-color: #f8f9fa;
    font-weight: bold;
  }

  .no-mappings {
    text-align: center;
    color: #666;
    font-style: italic;
    padding: 2rem;
  }

  .loading {
    text-align: center;
    padding: 2rem;
    color: #666;
  }

  .button.danger {
    background-color: #dc3545;
    color: white;
    box-shadow: 0 4px 0 #962323;
  }

     .button.danger:hover {
     background-color: #c82333;
   }

   .config-button {
     margin-bottom: 1.25rem !important;
     display: block;
   }

   .modal-buttons {
     display: flex;
     gap: 0.5rem;
     margin-top: 1rem;
     justify-content: flex-end;
   }
 </style> 