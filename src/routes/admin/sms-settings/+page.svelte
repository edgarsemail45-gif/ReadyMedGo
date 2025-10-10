<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  export let data: any;
  let userInfo = data.userInfo;
  let userCategory = userInfo?.category;
  let companyCategory = userInfo?.companyCategory;
  let isAdmin = userInfo?.isAdmin;
  let userClientId = userInfo?.clientId;
  let rows: any[] = [];
  let allProviders: { id: number; name: string }[] = [];
  let loading = false;
  let activeActionRow: any = null;
  
  // Company selection state
  let clients: any[] = [];
  let selectedClient: number | null = null;
  let selectedClientCategory: string = '';

  // Removed provider admin form state - only platform admins can access SMS settings

  // Platform admin table state
  let newRow: Record<string, any> = {
    company_id: '',
    provider: 'azure',
    phone_number: '',
    api_key: '',
    endpoint_url: '',
    account_sid: '',
    auth_token: ''
  };

  // Modal states
  let showAlertModal = false;
  let alertMessage = '';
  let showConfirmModal = false;
  let confirmMessage = '';
  let confirmCallback: (() => void) | null = null;

  onMount(async () => {
    console.log('SMS Settings - User Info:', userInfo);
    console.log('SMS Settings - User Category:', userCategory);
    console.log('SMS Settings - Company Category:', companyCategory);
    console.log('SMS Settings - Is Admin:', isAdmin);
    
    await fetchSettings();
    await fetchClients();
  });

  async function fetchClients() {
    try {
      const res = await fetch(`${BASE_URL}/api/clients`, { credentials: 'include' });
      if (res.ok) {
        clients = await res.json();
        allProviders = clients.filter((c: any) => c.category === 'provider');
      }
    } catch (err) {
      console.error('Error fetching clients:', err);
    }
  }

  async function fetchSettings() {
    loading = true;
    try {
      // Only platform admins can access SMS settings
      if (!(userCategory === 'admin' && companyCategory === 'platform' && isAdmin)) {
        console.log('Access denied: Only platform admins can access SMS settings');
        return;
      }
      
      const url = `${BASE_URL}/api/sms-settings?category=platform`;
      console.log('Platform admin - fetching all SMS settings');
      
      console.log('Fetching SMS settings from URL:', url);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        throw new Error(`Failed to fetch SMS settings: ${res.status} ${res.statusText}`);
      }
      rows = await res.json();
      console.log('SMS settings response:', rows);
    } catch (error) {
      console.error('Error fetching SMS settings:', error);
      rows = [];
    } finally { 
      loading = false; 
    }
  }

  // Removed handleProviderSelect - using global settings now

  // Removed handleProviderTypeChange - only platform admins can access SMS settings

  function handleNewRowProviderChange(provider: string) {
    if (provider === 'azure') {
      newRow.api_key = '';
      newRow.endpoint_url = '';
      newRow.account_sid = '';
      newRow.auth_token = '';
    } else if (provider === 'twilio') {
      newRow.api_key = '';
      newRow.endpoint_url = '';
      newRow.account_sid = '';
      newRow.auth_token = '';
    }
  }

  // Removed saveProviderSettings - only platform admins can access SMS settings

  async function saveNewRow() {
    // For global SMS settings, we'll use company_id = 1 (platform company)
    newRow.company_id = 1;

    if (!newRow.phone_number.trim()) {
      showAlert('Phone number is required');
      return;
    }

    if (newRow.provider === 'azure' && !newRow.api_key.trim()) {
      showAlert('API key is required for Azure Communication Services');
      return;
    }

    if (newRow.provider === 'twilio' && (!newRow.account_sid.trim() || !newRow.auth_token.trim())) {
      showAlert('Account SID and Auth Token are required for Twilio');
      return;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/sms-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(newRow)
      });

      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to save SMS settings');
        return;
      }

      showAlert('SMS settings saved successfully');
      await fetchSettings();
      
      // Reset form
      newRow = {
        company_id: '',
        provider: 'azure',
        phone_number: '',
        api_key: '',
        endpoint_url: '',
        account_sid: '',
        auth_token: ''
      };
    } catch (err) {
      console.error('Error saving SMS settings:', err);
      showAlert('Server error while saving settings');
    }
  }

  async function deleteRow(row: any) {
    confirmMessage = `Are you sure you want to delete SMS settings for ${row.company_name}?`;
    confirmCallback = async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/sms-settings/${row.id}`, {
          method: 'DELETE',
          credentials: 'include'
        });

        if (!res.ok) {
          const errorData = await res.json();
          showAlert(errorData.error || 'Failed to delete SMS settings');
          return;
        }

        showAlert('SMS settings deleted successfully');
        await fetchSettings();
      } catch (err) {
        console.error('Error deleting SMS settings:', err);
        showAlert('Server error while deleting settings');
      }
    };
    showConfirmModal = true;
  }

  async function toggleActive(row: any) {
    try {
      const res = await fetch(`${BASE_URL}/api/sms-settings/${row.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ is_active: !row.is_active })
      });

      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to update SMS settings');
        return;
      }

      await fetchSettings();
    } catch (err) {
      console.error('Error updating SMS settings:', err);
      showAlert('Server error while updating settings');
    }
  }

  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  function closeAlert() {
    showAlertModal = false;
    alertMessage = '';
  }

  function closeConfirm() {
    showConfirmModal = false;
    confirmMessage = '';
    confirmCallback = null;
  }

  async function confirmAction() {
    if (confirmCallback) {
      await confirmCallback();
    }
    closeConfirm();
  }
</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => (window.location.href = '/admin')}>
      ← Admin
    </button>
  </div>

  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>

  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<!-- CONTENT -->
<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">SMS Settings</h2>

    {#if loading}
      <div class="loading">
        <p>Loading SMS settings...</p>
      </div>
    {:else}
      <!-- Access Control -->
      {#if !(userCategory === 'admin' && companyCategory === 'platform' && isAdmin)}
        <div class="error">
          <p>Access Denied: Only platform administrators can access SMS settings.</p>
        </div>
      {:else}
        <!-- Platform Admin Interface -->
        <div class="card">
          <h3 class="typo-subtitle pb-3">Global SMS Settings</h3>
          <p class="typo-caption" style="color: #666; margin-bottom: 1rem;">
            Configure SMS settings for the entire platform. These settings will be used for all SMS communications.
          </p>

          <div class="form-group">
            <label class="input-label">SMS Provider</label>
            <select class="input-base" bind:value={newRow.provider} on:change={() => handleNewRowProviderChange(newRow.provider)}>
              <option value="azure">Azure Communication Services</option>
              <option value="infobip">Infobip</option>
              <option value="twilio">Twilio</option>
            </select>
          </div>

          <div class="form-group">
            <label class="input-label">Phone Number</label>
            <input 
              class="input-base" 
              type="tel" 
              bind:value={newRow.phone_number} 
              placeholder="+1234567890"
            />
          </div>

          {#if newRow.provider === 'azure'}
            <div class="form-group">
              <label class="input-label">API Key (Connection String)</label>
              <input 
                class="input-base" 
                type="password" 
                bind:value={newRow.api_key} 
                placeholder="endpoint=https://xxx.communication.azure.com/;accesskey=xxx"
              />
            </div>
            <div class="form-group">
              <label class="input-label">Endpoint URL (Optional)</label>
              <input 
                class="input-base" 
                type="url" 
                bind:value={newRow.endpoint_url} 
                placeholder="https://your-resource.communication.azure.com (will be extracted from connection string)"
              />
              <small class="form-help">The endpoint will be automatically extracted from your connection string, so this field is optional.</small>
            </div>
          {:else if newRow.provider === 'infobip'}
            <div class="form-group">
              <label class="input-label">API Key</label>
              <input 
                class="input-base" 
                type="password" 
                bind:value={newRow.api_key} 
                placeholder="Your Infobip API Key"
              />
            </div>
            <div class="form-group">
              <label class="input-label">Base URL</label>
              <input 
                class="input-base" 
                type="url" 
                bind:value={newRow.endpoint_url} 
                placeholder="https://api.infobip.com or your regional endpoint"
              />
              <small class="form-help">Default: https://api.infobip.com (use your regional endpoint if different)</small>
            </div>
          {:else if newRow.provider === 'twilio'}
            <div class="form-group">
              <label class="input-label">Account SID</label>
              <input 
                class="input-base" 
                type="text" 
                bind:value={newRow.account_sid} 
                placeholder="Twilio Account SID"
              />
            </div>
            <div class="form-group">
              <label class="input-label">Auth Token</label>
              <input 
                class="input-base" 
                type="password" 
                bind:value={newRow.auth_token} 
                placeholder="Twilio Auth Token"
              />
            </div>
          {/if}

          <div class="form-group">
            <button class="button" on:click={saveNewRow}>
              Add SMS Settings
            </button>
          </div>
        </div>

        <!-- Existing Settings Display -->
        <div class="card">
          <h3 class="typo-subtitle pb-3">Current SMS Configuration</h3>
          
          {#if rows.length === 0}
            <p>No SMS settings configured yet. Configure settings above to enable SMS functionality.</p>
          {:else}
            <div class="sms-config-display">
              {#each rows as row}
                <div class="config-item">
                  <div class="config-header">
                    <h4>{row.provider === 'azure' ? 'Azure Communication Services' : 'Twilio'}</h4>
                    <span class="status-badge {row.is_active ? 'active' : 'inactive'}">
                      {row.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div class="config-details">
                    <p><strong>Phone Number:</strong> {row.phone_number}</p>
                    <p><strong>Status:</strong> {row.is_active ? 'Enabled' : 'Disabled'}</p>
                  </div>
                  <div class="config-actions">
                    <button class="button small" on:click={() => toggleActive(row)}>
                      {row.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                    <button class="button small danger" on:click={() => deleteRow(row)}>
                      Delete
                    </button>
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
</div>

<!-- ALERT MODAL -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Notification</h3>
      <p>{alertMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={closeAlert}>OK</button>
      </div>
    </div>
  </div>
{/if}

<!-- CONFIRM MODAL -->
{#if showConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Confirm Action</h3>
      <p>{confirmMessage}</p>
      <div class="modal-buttons">
        <button class="button small danger" on:click={confirmAction}>Yes, Delete</button>
        <button class="button small" on:click={closeConfirm}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .loading {
    text-align: center;
    padding: 2rem;
  }

  .error {
    text-align: center;
    padding: 2rem;
    color: #dc3545;
    background-color: #f8d7da;
    border: 1px solid #f5c6cb;
    border-radius: 4px;
  }

  .card {
    background: white;
    border: 1px solid #ddd;
    border-radius: 8px;
    padding: 1.5rem;
    margin-bottom: 1.5rem;
  }

  .form-group {
    margin-bottom: 1rem;
  }

  .form-group:last-child {
    margin-bottom: 0;
  }

  .input-label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: 600;
    color: #333;
  }

  .input-base {
    width: 100%;
    padding: 0.5rem;
    border: 1px solid #ccc;
    border-radius: 4px;
    font-size: 1rem;
  }

  .table-container {
    overflow-x: auto;
  }

  .employer-table {
    width: 100%;
    border-collapse: collapse;
  }

  .employer-table th,
  .employer-table td {
    padding: 0.75rem;
    text-align: left;
    border-bottom: 1px solid #ddd;
  }

  .employer-table th {
    background-color: #f8f9fa;
    font-weight: 600;
  }

  .status-badge {
    padding: 4px 8px;
    border-radius: 12px;
    font-size: 0.75rem;
    font-weight: 500;
    text-transform: uppercase;
  }

  .status-badge.active {
    background-color: #d4edda;
    color: #155724;
    border: 1px solid #c3e6cb;
  }

  .status-badge.inactive {
    background-color: #f8d7da;
    color: #721c24;
    border: 1px solid #f5c6cb;
  }

  .button {
    background-color: #007bff;
    color: white;
    border: none;
    padding: 0.5rem 1rem;
    border-radius: 4px;
    cursor: pointer;
    font-size: 1rem;
  }

  .button:hover {
    background-color: #0056b3;
  }

  .button.small {
    padding: 0.25rem 0.5rem;
    font-size: 0.875rem;
    margin-right: 0.5rem;
  }

  .button.danger {
    background-color: #dc3545;
  }

  .button.danger:hover {
    background-color: #c82333;
  }

  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0, 0, 0, 0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
  }

  .modal-window {
    background: white;
    border-radius: 8px;
    padding: 1.5rem;
    max-width: 500px;
    width: 90%;
  }

  .modal-buttons {
    display: flex;
    gap: 0.5rem;
    justify-content: flex-end;
    margin-top: 1rem;
  }

  .sms-config-display {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .config-item {
    border: 1px solid #ddd;
    border-radius: 8px;
    padding: 1.5rem;
    background: #f9f9f9;
  }

  .config-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
  }

  .config-header h4 {
    margin: 0;
    color: #333;
  }

  .config-details {
    margin-bottom: 1rem;
  }

  .config-details p {
    margin: 0.5rem 0;
    color: #666;
  }

  .config-actions {
    display: flex;
    gap: 0.5rem;
  }

  .form-help {
    display: block;
    margin-top: 0.25rem;
    font-size: 0.875rem;
    color: #666;
    font-style: italic;
  }
</style>
