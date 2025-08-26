<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';           /* used by modals */

  const AuthMethods = { BASIC: 'basic', MS365: 'ms365', GMAIL: 'gmail' } as const;
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  /* --- page state ------------------------------------------------------- */
  export let data: any;
  let rows: any[] = [];
  let allProviders: { id: number; name: string }[] = [];
  let loading = false;
  let activeActionRow: any = null;

  let newRow: Record<string, any> = {
    client_id: '', smtp_host: '', smtp_port: '',
    smtp_user: '', smtp_pass: '', smtp_from: '',
    auth_type: 'basic'
  };



  /* test‑email modal */
  let showTestEmailModal = false;
  let testEmailAddress = '';
  let testTargetClientId: number | null = null;
  let isNewRowTest = false;

  /* app‑config modal */
  let showAppConfigModal = false;
  let appConfigRow: any = null;
  let appConfig = {
    provider: 'gmail',
    oauth_client_id: '',
    oauth_client_secret: '',
    redirect_uri: ''
  };

  let showConfirmDelete = false;
  let smtpRowToDeleteId: number | null = null;

  /* Edit modal */
  let showEditModal = false;
  let editingRow: any = null;
  let editFormData: Record<string, any> = {};

  /* --------------------------------------------------------------------- */
  onMount(async () => {
    console.log('onMount - user data:', data);
    
    await fetchProviders();
    console.log('fetchProviders completed, allProviders:', allProviders);
    
    // For provider admins, ensure client_id is set
    if (data.userCategory === 'provider' && data.isAdmin && data.userClientId) {
      newRow.client_id = data.userClientId;
      console.log('Set newRow.client_id to:', newRow.client_id);
    }
    
    await fetchSettings();
    console.log('fetchSettings completed, rows:', rows);
  });

  /* ------------------- Edit modal functions ----------------------------- */
  function openEditModal(row: any) {
    editingRow = row;
    editFormData = {
      smtp_host: row.smtp_host || '',
      smtp_port: row.smtp_port || '',
      smtp_user: row.smtp_user || '',
      smtp_pass: row.smtp_pass || '',
      smtp_from: row.smtp_from || '',
      auth_type: row.auth_type || 'basic'
    };
    showEditModal = true;
    activeActionRow = null; // Close the actions modal
  }

  async function saveEditModal() {
    if (!editingRow) return;

    try {
      // Update each field that has changed
      for (const [field, value] of Object.entries(editFormData)) {
        if (value !== editingRow[field]) {
          await updateField(editingRow.id, field, value);
          editingRow[field] = value; // Update local state
        }
      }
      
      showEditModal = false;
      editingRow = null;
      editFormData = {};
      alert('Changes saved successfully');
    } catch (error) {
      console.error('Failed to save changes:', error);
      alert('Failed to save changes. Please try again.');
    }
  }

  function closeEditModal() {
    showEditModal = false;
    editingRow = null;
    editFormData = {};
  }

  async function fetchProviders() {
    try {
      if (data.userCategory === 'provider' && data.isAdmin) {
        // For provider admins, only show their own company
        allProviders = [{ id: data.userClientId, name: data.userClientName }];
        console.log('Provider admin - set allProviders to:', allProviders);
      } else {
        // For platform admins, show all providers
        const res = await fetch(`${BASE_URL}/api/clients?category=provider`, { credentials: 'include' });
        allProviders = (await res.json()).map((p: any) => ({ id: p.id, name: p.company_name }));
        console.log('Platform admin - set allProviders to:', allProviders);
      }
    } catch (err) { console.error('Failed to load providers:', err); }
  }

  async function fetchSettings() {
    loading = true;
    try {
      let url = `${BASE_URL}/api/tables/smtp_settings`;
      
      // For provider admins, only fetch settings for their company
      if (data.userCategory === 'provider' && data.isAdmin && data.userClientId) {
        url += `?client_id=${data.userClientId}`;
        console.log('Provider admin - fetching settings for client_id:', data.userClientId);
      }
      
      console.log('Fetching settings from URL:', url);
      const res = await fetch(url, { credentials: 'include' });
      rows = await res.json();
      console.log('Settings response:', rows);
      
      // Company names are now stored directly in the smtp_settings table
      // No need to fetch them separately
    } catch (error) {
      console.error('Error fetching settings:', error);
    } finally { loading = false; }
  }

  function handleProviderSelect(e: Event) {
    newRow.client_id = parseInt((e.target as HTMLSelectElement).value);
  }

  /* ------------------- OAuth app‑config modal -------------------------- */
async function openAppSettings(row: any) {
  showAppConfigModal = false;
  appConfigRow = row;
  const provider = row.auth_type === 'ms365' ? 'microsoft' : 'google';

  const res = await fetch(
    `${BASE_URL}/api/oauth/app?client_id=${row.client_id}&provider=${provider}`,
    { credentials: 'include' }
  );
  const data = await res.json();

  // 🔥 Set all fields directly from backend response
  appConfig = {
    provider,
    oauth_client_id: data.oauth_client_id || '',
    oauth_client_secret: data.oauth_client_secret || '',
    redirect_uri: data.redirect_uri || ''
  };

  showAppConfigModal = true;
}



async function saveAppConfig() {
  const payload: any = {
  client_id: appConfigRow.client_id,
  provider: appConfig.provider,          // already 'microsoft' / 'google'
  oauth_client_id: appConfig.oauth_client_id,
  redirect_uri: appConfig.redirect_uri
};

if (appConfig.oauth_client_secret) payload.oauth_client_secret = appConfig.oauth_client_secret;
  // if secret left blank, omit it => backend keeps old secret
  if (!payload.oauth_client_secret) delete payload.oauth_client_secret;

  const r = await fetch(`${BASE_URL}/api/oauth/app`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload)
  });
  const j = await r.json();
  if (!r.ok) alert(j.error || 'Failed to save');
  else { alert('Saved'); showAppConfigModal = false; }
}


  function closeAppConfigModal() { showAppConfigModal = false; }

  /* ------------------- OAuth connect ----------------------------------- */
  function connectOAuth(row: any) {
    const route = row.auth_type === AuthMethods.MS365
      ? '/api/oauth/ms365/initiate' : '/api/oauth/google/initiate';

    window.open(route, '_blank', 'width=600,height=700');

    const timer = setInterval(async () => {
      const res = await fetch(`/api/oauth/status?client_id=${row.client_id}`, { credentials: 'include' });
      if ((await res.json()).connected) { clearInterval(timer); fetchSettings(); }
    }, 2000);
  }

  /* ------------------- Test‑email modal -------------------------------- */
  function openTestEmailModal(target: 'new' | number) {
    isNewRowTest = target === 'new';
    testTargetClientId = isNewRowTest ? null : (target as number);
    testEmailAddress = '';
    showTestEmailModal = true;
  }
  function closeTestEmailModal() {
    showTestEmailModal = false;
    testEmailAddress = '';
    testTargetClientId = null;
    isNewRowTest = false;
  }

  async function submitTestEmail() {
    const to = testEmailAddress.trim();
    if (!to) { alert('Enter a recipient email'); return; }

    let body: any = { to };
    if (isNewRowTest) {
      if (!newRow.client_id || !newRow.smtp_host || !newRow.smtp_port ||
          !newRow.smtp_user || !newRow.smtp_pass || !newRow.smtp_from) {
        alert('Fill all SMTP fields before sending'); return;
      }
      body = { ...body, client_id: +newRow.client_id, smtp_host: newRow.smtp_host,
               smtp_port: +newRow.smtp_port, smtp_user: newRow.smtp_user,
               smtp_pass: newRow.smtp_pass, smtp_from: newRow.smtp_from };
    } else body.client_id = testTargetClientId;

    try {
      const res = await fetch(`${BASE_URL}/api/testEmail`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      alert(res.ok ? data.message : data.error || 'Send failed');
    } finally { closeTestEmailModal(); }
  }

  /* ------------------- table inline edits ------------------------------ */
  async function updateField(id: number, field: string, value: any) {
    await fetch(`${BASE_URL}/api/tables/smtp_settings`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id, field, value })
    });
  }

  /* ------------------- create & delete rows ---------------------------- */
 async function createRow() {
  const isBasic = newRow.auth_type === 'basic';

  if (
    !newRow.client_id ||
    !newRow.smtp_host ||
    !newRow.smtp_port ||
    (isBasic && (!newRow.smtp_user || !newRow.smtp_pass || !newRow.smtp_from))
  ) {
    alert('Please fill in all required fields.');
    return;
  }

  const payload = {
    ...newRow,
    smtp_port: +newRow.smtp_port,
    client_id: +newRow.client_id,
    smtp_user: isBasic ? newRow.smtp_user : '',
    smtp_pass: isBasic ? newRow.smtp_pass : '',
    smtp_from: isBasic ? newRow.smtp_from : ''
  };

  const res = await fetch(`${BASE_URL}/api/tables/smtp_settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload)
  });

  const json = await res.json();
  if (!res.ok) {
    alert(json.error || 'Failed to create row.');
    return;
  }

  rows = [json, ...rows];
  Object.keys(newRow).forEach(k => newRow[k] = k === 'auth_type' ? 'basic' : '');
}


async function confirmDeleteRow(id: number) {
  smtpRowToDeleteId = id;
  showConfirmDelete = true;
}

async function deleteRowConfirmed() {
  if (smtpRowToDeleteId === null) return;

  await fetch(`${BASE_URL}/api/tables/smtp_settings/${smtpRowToDeleteId}`, {
    method: 'DELETE',
    credentials: 'include'
  });

  rows = rows.filter(r => r.id !== smtpRowToDeleteId);
  showConfirmDelete = false;
  smtpRowToDeleteId = null;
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
  <div class="logo"><span>Ready</span>Med<span>Go</span></div>
  <div class="top-bar-right">
    <button class="button" on:click={() => (window.location.href = '/login')}>Log Out</button>
  </div>
</div>

<!-- CONTENT -->
<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">
      {#if data.userCategory === 'provider' && data.isAdmin}
        Email configuration for {data.userClientName}
      {:else}
        Email Settings
      {/if}
    </h2>

    <!-- Remove the Save Changes button section -->

    <!-- Provider Selection Section -->
    {#if data.userCategory === 'provider' && data.isAdmin}
      <p class="typo-body mb-3" style="color: #666;">
        You are managing email configuration for your company: <strong>{data.userClientName}</strong>
      </p>
    {:else}
      <p class="typo-body mb-3" style="color: #666;">
        Select a provider company to manage their email configuration
      </p>
    {/if}

<table class="employer-table">
  <thead>
    <tr>
      <th class="typo-body">
        {#if data.userCategory === 'provider' && data.isAdmin}
          Company
        {:else}
          Select Provider
        {/if}
      </th>
      <th class="typo-body">SMTP Host</th>
      <th class="typo-body">SMTP Port</th>
      <th class="typo-body">SMTP User</th>
      <th class="typo-body">SMTP Password</th>
      <th class="typo-body">SMTP From</th>
      <th class="typo-body">Auth Type</th>
      <th class="typo-body">Actions</th>
    </tr>
    <tr>
      <td>
        <select 
          class="input-base" 
          on:change={handleProviderSelect} 
          bind:value={newRow.client_id}
          disabled={data.userCategory === 'provider' && data.isAdmin}
        >
          {#if data.userCategory === 'provider' && data.isAdmin}
            <!-- For provider admins, show their company as selected -->
            <option value={data.userClientId} selected>{data.userClientName}</option>
          {:else}
            <!-- For platform admins, show placeholder and all options -->
            <option value="" disabled selected>Select provider</option>
            {#each allProviders as provider}
              <option value={provider.id}>{provider.name}</option>
            {/each}
          {/if}
        </select>
      </td>
      <td><input class="input-base" bind:value={newRow.smtp_host} placeholder="e.g., smtp.gmail.com" /></td>
      <td><input class="input-base" bind:value={newRow.smtp_port} placeholder="e.g., 587" /></td>
      <td>
        <input
          class="input-base"
          bind:value={newRow.smtp_user}
          placeholder="Email address"
          disabled={newRow.auth_type !== 'basic'}
        />
      </td>
      <td>
        <input
          class="input-base"
          bind:value={newRow.smtp_pass}
          placeholder="Password"
          disabled={newRow.auth_type !== 'basic'}
        />
      </td>
      <td>
        <input
          class="input-base"
          bind:value={newRow.smtp_from}
          placeholder="From email address"
          disabled={newRow.auth_type !== 'basic'}
        />
      </td>
      <td>
        <select class="input-base" bind:value={newRow.auth_type}>
          <option value="basic">Basic Authentication</option>
          <option value="ms365">Microsoft 365 (OAuth)</option>
          <option value="gmail">Gmail (OAuth)</option>
        </select>
      </td>
      <td>
        <div style="display: flex; gap: 6px;">
          <button class="button small" on:click={createRow}>Add</button>
          <button class="button small" on:click={() => openTestEmailModal('new')}>Test Email</button>
        </div>
      </td>
    </tr>
  </thead>

  <tbody>
    {#each rows as row}
      <tr>
        <td class="typo-body">{row.company_name || `Client ${row.client_id}`}</td>
        <td class="typo-body">{row.smtp_host}</td>
        <td class="typo-body">{row.smtp_port}</td>
        <td class="typo-body">{row.smtp_user}</td>
        <td class="typo-body">{row.smtp_pass}</td>
        <td class="typo-body">{row.smtp_from}</td>
        <td class="typo-body">{row.auth_type}</td>
        <td style="display: flex; gap: 6px;">
          {#if row.auth_type === 'basic'}
            <button class="button small" on:click={() => openEditModal(row)}>
              Edit
            </button>
            <button class="button small" on:click={() => openTestEmailModal(row.client_id)}>
              Test Email
            </button>
            <button class="button small danger" on:click={() => confirmDeleteRow(row.id)}>
              Delete
            </button>
          {:else}
            <button class="button small" on:click={() => activeActionRow = row}>
              Show Actions
            </button>
          {/if}
        </td>
      </tr>
    {/each}
  </tbody>
</table>

  </div>
</div>

{#if activeActionRow}
  <div class="modal-backdrop" in:fade out:fade>
    <div
      class="card modal-window typo-body"
      in:fly={{ x: 100, duration: 300 }}
      out:fly={{ x: 100, duration: 300 }}>
      <h3>Email Actions</h3>
      <p><strong>{activeActionRow.company_name || `Client ${activeActionRow.client_id}`}</strong></p>
      <div class="modal-buttons" style="flex-direction: column; gap: .6rem;">
        <button class="button small" on:click={() => connectOAuth(activeActionRow)}>
          Connect
        </button>
        <button class="button small" on:click={() => openAppSettings(activeActionRow)}>
          App Settings
        </button>
        <button class="button small" on:click={() => openTestEmailModal(activeActionRow.client_id)}>
          Test Email
        </button>
        <button class="button small" on:click={() => openEditModal(activeActionRow)}>
          Edit
        </button>

        <button class="button small danger" on:click={() => confirmDeleteRow(activeActionRow.id)}>
          Delete Record
        </button>

        <button class="button small" on:click={() => (activeActionRow = null)}>
          Cancel
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showTestEmailModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>Send Test Email</h3>
      <p>Enter recipient email for {testTargetClientId ? `company: ${rows.find(r => r.client_id === testTargetClientId)?.company_name || `Client ${testTargetClientId}`}` : 'new configuration'}</p>
      <input class="input-base" type="email" bind:value={testEmailAddress} placeholder="example@example.com" />
      <div class="modal-buttons">
        <button class="button small" on:click={submitTestEmail} disabled={!testEmailAddress.trim()}>Send</button>
        <button class="button small" on:click={closeTestEmailModal}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

{#if showAppConfigModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>Custom OAuth App</h3>
      <p style="margin-bottom: 1rem;">
        Client ID <strong>{appConfigRow.client_id}</strong> ({appConfigRow.auth_type})
      </p>

      <div class="form-group">
        <label class="typo-body">OAuth Client ID</label>
        <input
          class="input-base"
          bind:value={appConfig.oauth_client_id}
          placeholder="OAuth Client ID"
        />
      </div>

      <div class="form-group">
        <label class="typo-body">Secret</label>
        <input
          class="input-base"
          bind:value={appConfig.oauth_client_secret}
          type="password"
          placeholder="Secret"
        />
      </div>

      <div class="form-group">
        <label class="typo-body">Redirect URI</label>
        <input
          class="input-base"
          bind:value={appConfig.redirect_uri}
          placeholder="Redirect URI"
        />
      </div>

      <div class="modal-buttons" style="margin-top: 1rem;">
        <button class="button small" on:click={saveAppConfig}>Save</button>
        <button class="button small" on:click={closeAppConfigModal}>Cancel</button>
      </div>
    </div>
  </div>
{/if}



{#if showConfirmDelete}
  <div class="modal-backdrop" in:fade out:fade>
    <div
      class="card modal-window typo-body"
      in:fly={{ x: 100, duration: 300 }}
      out:fly={{ x: 100, duration: 300 }}
    >
      <h3>Confirm Deletion</h3>
      <p>
        Are you sure you want to delete this SMTP configuration?
      </p>

      <div class="modal-buttons" style="display: flex; gap: 1rem; justify-content: flex-end; margin-top: 1rem;">
        <button class="button danger" on:click={deleteRowConfirmed}>Yes, Delete</button>
        <button class="button" on:click={() => {
          showConfirmDelete = false;
          smtpRowToDeleteId = null;
        }}>
          Cancel
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Edit Modal -->
{#if showEditModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>Edit Email Configuration</h3>
      <p style="margin-bottom: 1rem;">
        Company: <strong>{editingRow?.company_name || `Client ${editingRow?.client_id}`}</strong>
      </p>

      <div class="form-group">
        <label class="typo-body">SMTP Host</label>
        <input
          class="input-base"
          bind:value={editFormData.smtp_host}
          placeholder="SMTP Host"
        />
      </div>

      <div class="form-group">
        <label class="typo-body">SMTP Port</label>
        <input
          class="input-base"
          bind:value={editFormData.smtp_port}
          type="number"
          placeholder="SMTP Port"
        />
      </div>

      <div class="form-group">
        <label class="typo-body">SMTP User</label>
        <input
          class="input-base"
          bind:value={editFormData.smtp_user}
          placeholder="SMTP User"
        />
      </div>

      <div class="form-group">
        <label class="typo-body">SMTP Password</label>
        <input
          class="input-base"
          bind:value={editFormData.smtp_pass}
          type="password"
          placeholder="SMTP Password"
        />
      </div>

      <div class="form-group">
        <label class="typo-body">SMTP From</label>
        <input
          class="input-base"
          bind:value={editFormData.smtp_from}
          placeholder="SMTP From"
        />
      </div>

      <div class="form-group">
        <label class="typo-body">Auth Type</label>
        <select class="input-base" bind:value={editFormData.auth_type}>
          <option value="basic">Basic</option>
          <option value="ms365">Microsoft 365</option>
          <option value="gmail">Gmail</option>
        </select>
      </div>

      <div class="modal-buttons" style="margin-top: 1rem;">
        <button class="button small" on:click={saveEditModal}>Save Changes</button>
        <button class="button small" on:click={closeEditModal}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Style for disabled select to make it look greyed out but still readable */
  select.input-base:disabled {
    background-color: #f8f9fa;
    color: #000000;
    cursor: not-allowed;
    opacity: 1;
    border-color: #dee2e6;
  }
  
  select.input-base:disabled option {
    color: #000000;
    background-color: #f8f9fa;
  }
  
  /* Style for the descriptive text above the table */
  .typo-body.mb-3 {
    margin-bottom: 1rem;
    font-size: 0.9rem;
    line-height: 1.4;
  }
  
  .typo-body.mb-3 strong {
    color: #333;
    font-weight: 600;
  }
</style>

