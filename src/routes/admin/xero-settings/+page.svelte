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
  let isPlatformAdmin = user.category === 'admin' && user.is_admin && user.company_category === 'platform';
  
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
      const response = await fetch(`${BASE_URL}/api/xero/companies`, {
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
  .content-container {
    padding: 8rem 20px 100px 20px !important; /* Top: 8rem for top bar, Right: 20px, Bottom: 100px, Left: 20px */
    max-width: 1200px;
    margin: 0 auto;
  }

  /* Force top spacing with more specific selector */
  div.content-container {
    padding-top: 8rem !important;
    margin-top: 0 !important;
  }

  .employer-panel {
    background: white;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
    padding: 30px;
  }

  .card {
    background: #f8f9fa;
    border: 1px solid #e9ecef;
    border-radius: 8px;
    padding: 25px;
    margin-bottom: 25px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .card:last-child {
    margin-bottom: 0;
  }

  .card h2 {
    margin: 0 0 20px 0;
    color: #2c3e50;
    font-size: 1.5rem;
    font-weight: 600;
  }

  .form-group {
    margin-bottom: 20px;
  }

  .form-group label {
    display: block;
    margin-bottom: 8px;
    font-weight: 600;
    color: #495057;
  }

  .form-group small {
    display: block;
    margin-top: 5px;
    color: #6c757d;
    font-size: 0.875rem;
  }

  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 20px;
    margin-bottom: 20px;
  }

  .input-base {
    width: 100%;
    padding: 12px;
    border: 1px solid #ced4da;
    border-radius: 6px;
    font-size: 1rem;
    transition: border-color 0.2s;
  }

  .input-base:focus {
    outline: none;
    border-color: var(--primary-color);
    box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.1);
  }

  select.input-base {
    background-color: white;
  }

  .form-actions {
    display: flex;
    gap: 15px;
    align-items: center;
    flex-wrap: wrap;
  }

  .button {
    padding: 10px 20px;
    border: none;
    border-radius: 6px;
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
    text-decoration: none;
    display: inline-block;
    text-align: center;
  }

  .button.small {
    padding: 8px 16px;
    font-size: 0.85rem;
  }

  .button:not(.danger) {
    background: var(--primary-color);
    color: white;
  }

  .button:not(.danger):hover {
    background: var(--primary-hover-color);
    transform: translateY(-1px);
  }

  .button.danger {
    background: #dc3545;
    color: white;
  }

  .button.danger:hover {
    background: #c82333;
    transform: translateY(-1px);
  }

  .button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }

  .connection-status {
    display: flex;
    align-items: center;
    gap: 15px;
    padding: 20px;
    border-radius: 8px;
    margin-bottom: 20px;
  }

  .connection-status.connected {
    background: #d4edda;
    border: 1px solid #c3e6cb;
    color: #155724;
  }

  .connection-status.disconnected {
    background: #f8d7da;
    border: 1px solid #f5c6cb;
    color: #721c24;
  }

  .status-icon {
    font-size: 1.5rem;
    font-weight: bold;
  }

  .connection-details {
    background: white;
    padding: 15px;
    border-radius: 6px;
    border: 1px solid #e9ecef;
  }

  .connection-details p {
    margin: 8px 0;
    color: #495057;
  }

  .config-form, .mapping-form {
    background: white;
    padding: 20px;
    border-radius: 6px;
    border: 1px solid #e9ecef;
    margin-top: 20px;
  }

  .mappings-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 20px;
    background: white;
    border-radius: 6px;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .mappings-table th,
  .mappings-table td {
    padding: 12px 15px;
    text-align: left;
    border-bottom: 1px solid #e9ecef;
  }

  .mappings-table th {
    background: #f8f9fa;
    font-weight: 600;
    color: #495057;
  }

  .mappings-table tr:hover {
    background: #f8f9fa;
  }

  .no-mappings {
    text-align: center;
    color: #6c757d;
    font-style: italic;
    padding: 20px;
  }

  .loading {
    text-align: center;
    padding: 40px;
    color: #6c757d;
  }

  /* Modal Styles */
  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-window {
    background: white;
    padding: 30px;
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  }

  .modal-window h3 {
    margin: 0 0 20px 0;
    color: #2c3e50;
  }

  .modal-buttons {
    display: flex;
    gap: 15px;
    justify-content: flex-end;
    margin-top: 25px;
  }



  /* Responsive Design */
  @media (max-width: 768px) {
    .employer-panel {
      padding: 20px;
    }

    .card {
      padding: 20px;
      margin-bottom: 20px;
    }

    .form-grid {
      grid-template-columns: 1fr;
      gap: 15px;
    }

    .form-actions {
      flex-direction: column;
      align-items: stretch;
    }

    .button {
      width: 100%;
    }

    .connection-status {
      flex-direction: column;
      text-align: center;
      gap: 10px;
    }
  }
</style>

 