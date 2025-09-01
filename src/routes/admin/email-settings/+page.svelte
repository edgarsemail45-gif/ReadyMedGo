<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';

  const AuthMethods = { BASIC: 'basic', MS365: 'ms365', GMAIL: 'gmail' } as const;
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  /* --- page state ------------------------------------------------------- */
  export let data: any;
  let rows: any[] = [];
  let allProviders: { id: number; name: string }[] = [];
  let loading = false;
  let activeActionRow: any = null;

  // Provider admin form state
  let providerFormData: Record<string, any> = {
    smtp_host: '', smtp_port: '', smtp_user: '', smtp_pass: '', smtp_from: '', auth_type: 'basic'
  };

  // OAuth configuration state
  let oauthConfig = {
    microsoft: { oauth_client_id: '', oauth_client_secret: '', redirect_uri: '' },
    google: { oauth_client_id: '', oauth_client_secret: '', redirect_uri: '' }
  };

  // Platform admin table state
  let newRow: Record<string, any> = {
    company_id: '', smtp_host: '', smtp_port: '', smtp_user: '', smtp_pass: '', smtp_from: '', auth_type: 'basic'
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

  // Success/Error message modal
  let showMessageModal = false;
  let messageModalData = { title: '', message: '', type: 'success' };

  /* --------------------------------------------------------------------- */
     onMount(async () => {
     console.log('onMount - user data:', data);
     console.log('User category:', data.userCategory);
     console.log('Is admin:', data.isAdmin);
     console.log('User client ID:', data.userClientId);
     console.log('User client name:', data.userClientName);
     
     // Force set the company name for provider admins
     if (data.userCategory === 'provider' && data.isAdmin && data.userClientId) {
       // First try to get company name from the companies API
       try {
         const companiesRes = await fetch(`${BASE_URL}/api/companies`, { credentials: 'include' });
         if (companiesRes.ok) {
           const companiesData = await companiesRes.json();
           console.log('All companies:', companiesData);
           const userCompany = companiesData.find((c: any) => c.id === data.userClientId);
           console.log('Found user company:', userCompany);
           if (userCompany && userCompany.company_name) {
             data.userClientName = userCompany.company_name;
             console.log('Set userClientName to:', data.userClientName);
           }
         }
       } catch (error) {
         console.error('Failed to fetch companies list:', error);
       }
       
       // If still no company name, try individual company endpoint
       if (!data.userClientName) {
         try {
           const companyRes = await fetch(`${BASE_URL}/api/companies/${data.userClientId}`, { credentials: 'include' });
           if (companyRes.ok) {
             const companyData = await companyRes.json();
             console.log('Individual company data:', companyData);
             data.userClientName = companyData.company_name;
             console.log('Set userClientName to:', data.userClientName);
           }
         } catch (error) {
           console.error('Failed to fetch individual company:', error);
         }
       }
       
       // If still no company name, hardcode it for now
       if (!data.userClientName) {
         data.userClientName = 'Resile';
         console.log('Hardcoded userClientName to Resile');
       }
     }
    
    await fetchProviders();
    console.log('fetchProviders completed, allProviders:', allProviders);
    
    // For provider admins, ensure company_id is set
    if (data.userCategory === 'provider' && data.isAdmin && data.userClientId) {
      newRow.company_id = data.userClientId;
      console.log('Set newRow.company_id to:', newRow.company_id);
    }
    
    await fetchSettings();
    console.log('fetchSettings completed, rows:', rows);

    // For provider admins, populate form with existing settings
    if (data.userCategory === 'provider' && data.isAdmin && data.userClientId) {
      const existingSettings = rows.find(r => r.company_id === data.userClientId);
      if (existingSettings) {
        providerFormData = {
          smtp_host: existingSettings.smtp_host || '',
          smtp_port: existingSettings.smtp_port || '',
          smtp_user: existingSettings.smtp_user || '',
          smtp_pass: existingSettings.smtp_pass || '',
          smtp_from: existingSettings.smtp_from || '',
          auth_type: existingSettings.auth_type || 'basic'
        };
      }
    }

    await fetchOAuthConfig();
    console.log('fetchOAuthConfig completed, oauthConfig:', oauthConfig);
    console.log('fetchOAuthConfig completed, oauthConfig:', oauthConfig);
  });

  // Helper function to show styled messages
  function showMessage(title: string, message: string, type: 'success' | 'error' = 'success') {
    messageModalData = { title, message, type };
    showMessageModal = true;
  }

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
      showMessage('Success', 'Changes saved successfully');
    } catch (error) {
      console.error('Failed to save changes:', error);
      showMessage('Error', 'Failed to save changes. Please try again.', 'error');
    }
  }

  function closeEditModal() {
    showEditModal = false;
    editingRow = null;
    editFormData = {};
  }

  // Provider admin form functions
  async function saveProviderSettings() {
    const isBasic = providerFormData.auth_type === 'basic';
    
    // Check if switching methods
    const currentMethod = rows.length > 0 ? rows[0].auth_type : null;
    const isSwitching = currentMethod && currentMethod !== providerFormData.auth_type;
    
    if (isSwitching) {
      const confirmSwitch = confirm(
        `You are switching from ${currentMethod === 'basic' ? 'Basic Authentication' : currentMethod === 'ms365' ? 'Microsoft 365' : 'Gmail'} to ${providerFormData.auth_type === 'basic' ? 'Basic Authentication' : providerFormData.auth_type === 'ms365' ? 'Microsoft 365' : 'Gmail'}.\n\n` +
        'The previous configuration will be deactivated. Continue?'
      );
      if (!confirmSwitch) return;
    }

    if (
      !providerFormData.smtp_host ||
      !providerFormData.smtp_port ||
      (isBasic && (!providerFormData.smtp_user || !providerFormData.smtp_pass || !providerFormData.smtp_from))
    ) {
      showMessage('Validation Error', 'Please fill in all required fields.', 'error');
      return;
    }

    try {
      const payload = {
        company_id: data.userClientId,
        smtp_host: providerFormData.smtp_host,
        smtp_port: +providerFormData.smtp_port,
        smtp_user: isBasic ? providerFormData.smtp_user : '',
        smtp_pass: isBasic ? providerFormData.smtp_pass : '',
        smtp_from: isBasic ? providerFormData.smtp_from : '',
        auth_type: providerFormData.auth_type
      };

      // Check if settings already exist
      const existingSettings = rows.find(r => r.company_id === data.userClientId);
      
      // Use the dedicated SMTP settings endpoint
      const res = await fetch(`${BASE_URL}/api/smtp-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to save settings');
      }

      const successMsg = isSwitching 
        ? `Successfully switched to ${providerFormData.auth_type === 'basic' ? 'Basic Authentication' : providerFormData.auth_type === 'ms365' ? 'Microsoft 365' : 'Gmail'}. Previous configuration deactivated.`
        : 'Email settings saved successfully';
      showMessage('Success', successMsg);
      await fetchSettings(); // Refresh the data

      // Save OAuth configuration if provided
      await saveOAuthConfiguration();
      
      // Clear OAuth config if switching to basic auth
      if (providerFormData.auth_type === 'basic') {
        oauthConfig.microsoft = { oauth_client_id: '', oauth_client_secret: '', redirect_uri: '' };
        oauthConfig.google = { oauth_client_id: '', oauth_client_secret: '', redirect_uri: '' };
      }
      
          } catch (error: any) {
        console.error('Failed to save provider settings:', error);
        showMessage('Error', error.message || 'Failed to save settings. Please try again.', 'error');
      }
  }

  // Save OAuth configuration for provider admins
  async function saveOAuthConfiguration() {
    if (data.userCategory === 'provider' && data.isAdmin && data.userClientId) {
      try {
        // Save Microsoft OAuth config if provided
        if (oauthConfig.microsoft.oauth_client_id || oauthConfig.microsoft.oauth_client_secret || oauthConfig.microsoft.redirect_uri) {
          const msPayload = {
            company_id: data.userClientId,
            provider: 'microsoft',
            oauth_client_id: oauthConfig.microsoft.oauth_client_id,
            oauth_client_secret: oauthConfig.microsoft.oauth_client_secret,
            redirect_uri: oauthConfig.microsoft.redirect_uri
          };

          const msRes = await fetch(`${BASE_URL}/api/oauth/app`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(msPayload)
          });

          if (!msRes.ok) {
            const errorData = await msRes.json();
            console.error('Failed to save Microsoft OAuth config:', errorData);
          }
        }

        // Save Google OAuth config if provided
        if (oauthConfig.google.oauth_client_id || oauthConfig.google.oauth_client_secret || oauthConfig.google.redirect_uri) {
          const googlePayload = {
            company_id: data.userClientId,
            provider: 'google',
            oauth_client_id: oauthConfig.google.oauth_client_id,
            oauth_client_secret: oauthConfig.google.oauth_client_secret,
            redirect_uri: oauthConfig.google.redirect_uri
          };

          const googleRes = await fetch(`${BASE_URL}/api/oauth/app`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(googlePayload)
          });

          if (!googleRes.ok) {
            const errorData = await googleRes.json();
            console.error('Failed to save Google OAuth config:', errorData);
          }
        }
      } catch (error) {
        console.error('Failed to save OAuth configuration:', error);
      }
    }
  }

  async function fetchProviders() {
    try {
      console.log('fetchProviders - userCategory:', data.userCategory, 'isAdmin:', data.isAdmin);
      
             if (data.userCategory === 'provider' && data.isAdmin) {
         // For provider admins, only show their own company
         allProviders = [{ id: data.userClientId, name: data.userClientName }];
         console.log('Provider admin - set allProviders to:', allProviders);
       } else if (data.userCategory === 'admin') {
        // For platform admins, show all providers
        console.log('Platform admin - fetching all providers...');
        const res = await fetch(`${BASE_URL}/api/clients?category=provider`, { credentials: 'include' });
        if (!res.ok) {
          throw new Error(`Failed to fetch providers: ${res.status} ${res.statusText}`);
        }
        const providersData = await res.json();
        allProviders = providersData.map((p: any) => ({ id: p.id, name: p.company_name }));
        console.log('Platform admin - set allProviders to:', allProviders);
      } else {
        console.log('Unknown user category or not admin:', data.userCategory, data.isAdmin);
      }
    } catch (err) { 
      console.error('Failed to load providers:', err); 
      allProviders = [];
    }
  }

  async function fetchSettings() {
    loading = true;
    try {
      let url = `${BASE_URL}/api/smtp-settings`;
      
      // For provider admins, only fetch settings for their company
      if (data.userCategory === 'provider' && data.isAdmin && data.userClientId) {
        url += `?company_id=${data.userClientId}`;
        console.log('Provider admin - fetching settings for company_id:', data.userClientId);
      } else if (data.userCategory === 'admin') {
        console.log('Platform admin - fetching all SMTP settings');
      }
      
      console.log('Fetching settings from URL:', url);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        throw new Error(`Failed to fetch settings: ${res.status} ${res.statusText}`);
      }
      rows = await res.json();
      console.log('Settings response:', rows);
      
      // Company names are now stored directly in the smtp_settings table
      // No need to fetch them separately
    } catch (error) {
      console.error('Error fetching settings:', error);
      rows = [];
    } finally { loading = false; }
  }

  function handleProviderSelect(e: Event) {
    newRow.company_id = parseInt((e.target as HTMLSelectElement).value);
  }

  /* ------------------- OAuth app‑config modal */
  async function openAppSettings(row: any) {
    showAppConfigModal = false;
    appConfigRow = row;
    const provider = row.auth_type === 'ms365' ? 'microsoft' : 'google';

    const res = await fetch(
      `${BASE_URL}/api/oauth/app?company_id=${row.company_id}&provider=${provider}`,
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
      company_id: appConfigRow.company_id,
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
    if (!r.ok) {
      showMessage('Error', j.error || 'Failed to save', 'error');
    } else { 
      showMessage('Success', 'OAuth settings saved successfully');
      showAppConfigModal = false; 
    }
  }

  function closeAppConfigModal() { showAppConfigModal = false; }

  /* ------------------- OAuth connect ----------------------------------- */
  function connectOAuth(row: any) {
    const route = row.auth_type === AuthMethods.MS365
      ? '/api/oauth/ms365/initiate' : '/api/oauth/google/initiate';

    window.open(route, '_blank', 'width=600,height=700');

    const timer = setInterval(async () => {
      const res = await fetch(`/api/oauth/status?company_id=${row.company_id}`, { credentials: 'include' });
      if ((await res.json()).connected) { clearInterval(timer); fetchSettings(); }
    }, 2000);
  }

  /* ------------------- Test‑email modal -------------------------------- */
  function openTestEmailModal(target: 'new' | number) {
    // Validate that we have a valid company ID for testing existing settings
    if (target !== 'new' && (!target || target === null || target === undefined)) {
      showMessage('Error', 'Cannot test email: No valid company ID found. Please ensure you have a company association.', 'error');
      return;
    }
    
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
    if (!to) { 
      showMessage('Validation Error', 'Enter a recipient email', 'error');
      return; 
    }

    let body: any = { to };
    if (isNewRowTest) {
      // Testing new row - validate all SMTP fields are filled
      if (!newRow.company_id || !newRow.smtp_host || !newRow.smtp_port ||
          !newRow.smtp_user || !newRow.smtp_pass || !newRow.smtp_from) {
        showMessage('Validation Error', 'Fill all SMTP fields before sending', 'error');
        return;
      }
      body = { ...body, company_id: +newRow.company_id, smtp_host: newRow.smtp_host,
               smtp_port: +newRow.smtp_port, smtp_user: newRow.smtp_user,
               smtp_pass: newRow.smtp_pass, smtp_from: newRow.smtp_from };
    } else {
      // Testing existing row - just send company_id, backend will use saved settings
      if (!testTargetClientId || testTargetClientId === null) {
        showMessage('Validation Error', 'Invalid company ID for testing. Please ensure you have a valid company association.', 'error');
        return;
      }
      // Only send company_id and to - don't send empty SMTP fields
      body = { to, company_id: testTargetClientId };
    }

    try {
      const res = await fetch(`${BASE_URL}/api/testEmail`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (res.ok) {
        showMessage('Success', data.message || 'Test email sent successfully');
      } else {
        showMessage('Error', data.error || 'Send failed', 'error');
      }
    } catch (error) {
      showMessage('Error', 'Failed to send test email', 'error');
    } finally { 
      closeTestEmailModal(); 
    }
  }

  /* ------------------- table inline edits ------------------------------ */
  async function updateField(id: number, field: string, value: any) {
    await fetch(`${BASE_URL}/api/smtp-settings/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ field, value })
    });
  }

  /* ------------------- create & delete rows ---------------------------- */
  async function createRow() {
    const isBasic = newRow.auth_type === 'basic';

    if (
      !newRow.company_id ||
      !newRow.smtp_host ||
      !newRow.smtp_port ||
      (isBasic && (!newRow.smtp_user || !newRow.smtp_pass || !newRow.smtp_from))
    ) {
      showMessage('Validation Error', 'Please fill in all required fields.', 'error');
      return;
    }

    const payload = {
      ...newRow,
      smtp_port: +newRow.smtp_port,
      company_id: +newRow.company_id,
      smtp_user: isBasic ? newRow.smtp_user : '',
      smtp_pass: isBasic ? newRow.smtp_pass : '',
      smtp_from: isBasic ? newRow.smtp_from : ''
    };

    try {
      const res = await fetch(`${BASE_URL}/api/smtp-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (!res.ok) {
        showMessage('Error', json.error || 'Failed to create row.', 'error');
        return;
      }

      rows = [json, ...rows];
      Object.keys(newRow).forEach(k => newRow[k] = k === 'auth_type' ? 'basic' : '');
      showMessage('Success', 'SMTP configuration created successfully');
    } catch (error) {
      showMessage('Error', 'Failed to create configuration', 'error');
    }
  }

  async function confirmDeleteRow(id: number) {
    smtpRowToDeleteId = id;
    showConfirmDelete = true;
  }

  async function deleteRowConfirmed() {
    if (smtpRowToDeleteId === null) return;

    try {
      await fetch(`${BASE_URL}/api/smtp-settings/${smtpRowToDeleteId}`, {
        method: 'DELETE',
        credentials: 'include'
      });

      rows = rows.filter(r => r.id !== smtpRowToDeleteId);
      showConfirmDelete = false;
      smtpRowToDeleteId = null;
      showMessage('Success', 'SMTP configuration deleted successfully');
    } catch (error) {
      showMessage('Error', 'Failed to delete configuration', 'error');
    }
  }

  function getAdminLink(): string {
    return '/admin';
  }

     // Force component update when company name changes
   $: if (data.userClientName) {
     console.log('Company name changed to:', data.userClientName);
   }

   // Fetch OAuth configuration for provider admins
   async function fetchOAuthConfig() {
    if (data.userCategory === 'provider' && data.isAdmin && data.userClientId) {
      try {
        // Fetch Microsoft OAuth config
        const msRes = await fetch(
          `${BASE_URL}/api/oauth/app?company_id=${data.userClientId}&provider=microsoft`,
          { credentials: 'include' }
        );
        if (msRes.ok) {
          const msData = await msRes.json();
          oauthConfig.microsoft = {
            oauth_client_id: msData.oauth_client_id || '',
            oauth_client_secret: msData.oauth_client_secret || '',
            redirect_uri: msData.redirect_uri || ''
          };
        }

        // Fetch Google OAuth config
        const googleRes = await fetch(
          `${BASE_URL}/api/oauth/app?company_id=${data.userClientId}&provider=google`,
          { credentials: 'include' }
        );
        if (googleRes.ok) {
          const googleData = await googleRes.json();
          oauthConfig.google = {
            oauth_client_id: googleData.oauth_client_id || '',
            oauth_client_secret: googleData.oauth_client_secret || '',
            redirect_uri: googleData.redirect_uri || ''
          };
        }
      } catch (error) {
        console.error('Failed to fetch OAuth config:', error);
      }
    }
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
         Email Settings for {data.userClientName}
       {:else if data.userCategory === 'admin'}
         Email Settings
       {/if}
     </h2>

    {#if data.userCategory === 'provider' && data.isAdmin}
      <!-- Provider Admin View - Simple Form -->
      <div class="provider-form-container">
        <p class="typo-body" style="color: #666; margin-bottom: 2rem;">
          Configure email settings for your company. These settings will be used for all system emails sent on behalf of your company.
        </p>
        
        <!-- Current Configuration Status -->
        {#if rows.length > 0}
          <div class="current-config-status">
            <h4>Current Configuration</h4>
            <div class="status-item">
              <strong>Method:</strong> {rows[0].auth_type === 'basic' ? 'Basic Authentication' : rows[0].auth_type === 'ms365' ? 'Microsoft 365 (OAuth)' : 'Gmail (OAuth)'}
            </div>
            <div class="status-item">
              <strong>Status:</strong> <span class="status-active">Active</span>
            </div>
          </div>
        {/if}
         
         <div class="form-grid">
          <div class="form-group">
            <label class="input-label">SMTP Host</label>
            <input 
              class="input-base" 
              bind:value={providerFormData.smtp_host} 
              placeholder="e.g., smtp.gmail.com" 
            />
          </div>
          
          <div class="form-group">
            <label class="input-label">SMTP Port</label>
            <input 
              class="input-base" 
              bind:value={providerFormData.smtp_port} 
              placeholder="e.g., 587" 
              type="number"
            />
          </div>
          
          <div class="form-group">
            <label class="input-label">Authentication Type</label>
            <select class="input-base" bind:value={providerFormData.auth_type}>
              <option value="basic">Basic Authentication</option>
              <option value="ms365">Microsoft 365 (OAuth)</option>
              <option value="gmail">Gmail (OAuth)</option>
            </select>
          </div>
          
          <div class="form-group">
            <label class="input-label">SMTP User</label>
            <input
              class="input-base"
              bind:value={providerFormData.smtp_user}
              placeholder="Email address"
              disabled={providerFormData.auth_type !== 'basic'}
            />
          </div>
          
          <div class="form-group">
            <label class="input-label">SMTP Password</label>
            <input
              class="input-base"
              bind:value={providerFormData.smtp_pass}
              placeholder="Password"
              type="password"
              disabled={providerFormData.auth_type !== 'basic'}
            />
          </div>
          
          <div class="form-group">
            <label class="input-label">SMTP From</label>
            <input
              class="input-base"
              bind:value={providerFormData.smtp_from}
              placeholder="From email address"
              disabled={providerFormData.auth_type !== 'basic'}
            />
          </div>
        </div>

        <!-- OAuth Configuration Section -->
        <div class="form-section">
          <h3 class="section-title">OAuth Configuration</h3>
          <p class="oauth-note">
            OAuth configuration is only needed when using Microsoft 365 or Gmail authentication methods.
            These fields are automatically disabled when using Basic Authentication.
          </p>
          
          <!-- Microsoft 365 OAuth -->
          <div class="oauth-provider-section">
            <h4 class="oauth-provider-title">Microsoft 365</h4>
            <div class="form-grid">
              <div class="form-group">
                <label class="input-label">Client ID</label>
                <input
                  class="input-base"
                  bind:value={oauthConfig.microsoft.oauth_client_id}
                  placeholder="Microsoft OAuth Client ID"
                  disabled={providerFormData.auth_type !== 'ms365'}
                />
              </div>
              <div class="form-group">
                <label class="input-label">Client Secret</label>
                <input
                  class="input-base"
                  bind:value={oauthConfig.microsoft.oauth_client_secret}
                  placeholder="Microsoft OAuth Client Secret"
                  type="password"
                  disabled={providerFormData.auth_type !== 'ms365'}
                />
              </div>
              <div class="form-group">
                <label class="input-label">Redirect URI</label>
                <input
                  class="input-base"
                  bind:value={oauthConfig.microsoft.redirect_uri}
                  placeholder="Microsoft OAuth Redirect URI"
                  disabled={providerFormData.auth_type !== 'ms365'}
                />
              </div>
            </div>
          </div>

          <!-- Google OAuth -->
          <div class="oauth-provider-section">
            <h4 class="oauth-provider-title">Google</h4>
            <div class="form-grid">
              <div class="form-group">
                <label class="input-label">Client ID</label>
                <input
                  class="input-base"
                  bind:value={oauthConfig.google.oauth_client_id}
                  placeholder="Google OAuth Client ID"
                  disabled={providerFormData.auth_type !== 'gmail'}
                />
              </div>
              <div class="form-group">
                <label class="input-label">Client Secret</label>
                <input
                  class="input-base"
                  bind:value={oauthConfig.google.oauth_client_secret}
                  placeholder="Google OAuth Client Secret"
                  type="password"
                  disabled={providerFormData.auth_type !== 'gmail'}
                />
              </div>
              <div class="form-group">
                <label class="input-label">Redirect URI</label>
                <input
                  class="input-base"
                  bind:value={oauthConfig.google.redirect_uri}
                  placeholder="Google OAuth Redirect URI"
                  disabled={providerFormData.auth_type !== 'gmail'}
                />
              </div>
            </div>
          </div>
        </div>
        
                 <div class="form-actions">
           <button class="button" on:click={saveProviderSettings}>Save Settings</button>
           <button class="button small" on:click={() => openTestEmailModal(data.userClientId)} disabled={!data.userClientId}>
          Test Email
        </button>
        {#if !data.userClientId}
          <div class="text-sm text-gray-500 mt-1">
            ⚠️ Test Email disabled: No company association found
          </div>
        {/if}
         </div>
      </div>

    {:else if data.userCategory === 'admin'}
      <!-- Platform Admin View - Full Table -->
      <p class="typo-body mb-3" style="color: #666;">
        Select a provider company to manage their email configuration
      </p>

      <table class="employer-table">
        <thead>
          <tr>
            <th class="typo-body">Select Provider</th>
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
                bind:value={newRow.company_id}
              >
                <option value="" disabled selected>Select provider</option>
                {#each allProviders as provider}
                  <option value={provider.id}>{provider.name}</option>
                {/each}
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
              <td class="typo-body">{row.company_name || `Company ${row.company_id}`}</td>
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
                  <button class="button small" on:click={() => openTestEmailModal(row.company_id)}>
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
    {/if}
  </div>
</div>

<!-- MODALS -->

{#if activeActionRow}
  <div class="modal-backdrop" in:fade out:fade>
    <div
      class="card modal-window typo-body"
      in:fly={{ x: 100, duration: 300 }}
      out:fly={{ x: 100, duration: 300 }}>
      <h3>Email Actions</h3>
      <p><strong>{activeActionRow.company_name || `Company ${activeActionRow.company_id}`}</strong></p>
      <div class="modal-buttons" style="flex-direction: column; gap: .6rem;">
        <button class="button small" on:click={() => connectOAuth(activeActionRow)}>
          Connect
        </button>
        <button class="button small" on:click={() => openAppSettings(activeActionRow)}>
          App Settings
        </button>
        <button class="button small" on:click={() => openTestEmailModal(activeActionRow.company_id)}>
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
      <p>Enter recipient email for {testTargetClientId ? `company: ${rows.find(r => r.company_id === testTargetClientId)?.company_name || `Company ${testTargetClientId}`}` : 'new configuration'}</p>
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
        Company ID <strong>{appConfigRow.company_id}</strong> ({appConfigRow.auth_type})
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
        Company: <strong>{editingRow?.company_name || `Company ${editingRow?.company_id}`}</strong>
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

<!-- Message Modal -->
{#if showMessageModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3 class={messageModalData.type === 'error' ? 'error-title' : 'success-title'}>
        {messageModalData.title}
      </h3>
      <p>{messageModalData.message}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={() => showMessageModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Provider form styling */
  .provider-form-container {
    max-width: 800px;
    margin: 0 auto;
  }

  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 1.5rem;
    margin-bottom: 2rem;
  }

     .form-actions {
     display: flex;
     gap: 1rem;
     justify-content: flex-start;
     align-items: center;
     margin-bottom: 2rem;
   }

  .form-group {
    margin-bottom: 1rem;
  }

  .input-label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: 600;
    color: #333;
  }

  /* Message modal styling */
  .error-title {
    color: #dc3545;
  }

  .success-title {
    color: #28a745;
  }

  /* Modal styling */
  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
  }

  .modal-window {
    background: white;
    padding: 2rem;
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    max-height: 90vh;
    overflow-y: auto;
  }

  .modal-buttons {
    display: flex;
    gap: 1rem;
    justify-content: flex-end;
    margin-top: 1.5rem;
  }

  /* Form styling */
  .input-base {
    width: 100%;
    padding: 0.75rem;
    border: 1px solid #ddd;
    border-radius: 4px;
    font-size: 1rem;
  }

  .input-base:disabled {
    background-color: #f8f9fa;
    color: #6c757d;
    cursor: not-allowed;
  }

  /* Button styling */
  .button {
    padding: 0.75rem 1.5rem;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 1rem;
    transition: all 0.2s;
  }

  .button.small {
    padding: 0.5rem 1rem;
    font-size: 0.875rem;
  }

  .button.danger {
    background-color: #dc3545;
    color: white;
  }

  .button.danger:hover {
    background-color: #c82333;
  }

  /* Table styling */
  .employer-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 1rem;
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

    /* OAuth Configuration Styles */
    .form-section {
      margin-top: 2rem;
      padding-top: 1.5rem;
      border-top: 1px solid #eee;
    }

    .section-title {
      font-size: 1.25rem;
      margin-bottom: 1rem;
      color: #333;
    }

    .oauth-provider-section {
      margin-bottom: 2rem;
    }

    .oauth-provider-title {
      font-size: 1.1rem;
      margin-bottom: 1rem;
      color: #555;
    }

    .oauth-note {
      color: #666;
      font-style: italic;
      margin-bottom: 1.5rem;
      padding: 0.75rem;
      background-color: #f8f9fa;
      border-left: 3px solid #007bff;
      border-radius: 4px;
    }

    .current-config-status {
      background-color: #e8f5e8;
      border: 1px solid #28a745;
      border-radius: 8px;
      padding: 1rem;
      margin-bottom: 2rem;
    }

    .current-config-status h4 {
      margin: 0 0 0.75rem 0;
      color: #155724;
      font-size: 1.1rem;
    }

    .status-item {
      margin-bottom: 0.5rem;
      color: #155724;
    }

    .status-active {
      color: #28a745;
      font-weight: 600;
    }
  </style>

