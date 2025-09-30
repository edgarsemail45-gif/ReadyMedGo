<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  const AuthMethods = { BASIC: 'basic', MS365: 'ms365', GMAIL: 'gmail' } as const;
  // Use environment variable if set, otherwise determine based on current location
  const BASE_URL = import.meta.env.VITE_API_URL ?? 
    (typeof window !== 'undefined' && window.location.hostname === 'localhost' 
      ? 'http://localhost:3000' 
      : ''); // In production (Azure), use relative URLs since frontend and backend are on same domain

  /* --- page state ------------------------------------------------------- */
  export let data: any;
  let rows: any[] = [];
  let allProviders: { id: number; name: string }[] = [];
  let loading = false;
  let activeActionRow: any = null;
  
  // Company selection state
  let clients: any[] = [];
  let selectedClient: number | null = null;
  let selectedClientCategory: string = '';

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

  // Confirmation modal
  let showConfirmModal = false;
  let confirmModalData = { title: '', message: '', onConfirm: () => {} };

  /* --------------------------------------------------------------------- */
  
  // Load email settings for a specific company
  async function loadEmailSettings(companyId: number | null) {
    if (companyId === null) return;
    
    selectedClient = companyId;
    
    // Find the category of the selected client
    const selectedClientData = clients.find(c => c.id === companyId);
    selectedClientCategory = selectedClientData?.category || '';
    
    try {
      let url = `${BASE_URL}/api/smtp-settings`;
      url += `?company_id=${companyId}`;
      
      console.log('Loading email settings for company:', companyId, 'from URL:', url);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        throw new Error(`Failed to fetch settings: ${res.status} ${res.statusText}`);
      }
      rows = await res.json();
      console.log('Email settings response:', rows);
      
      // Populate form with active settings (if any)
      const activeSettings = rows.find(r => r.is_active);
      if (activeSettings) {
        providerFormData = {
          smtp_host: activeSettings.smtp_host || '',
          smtp_port: activeSettings.smtp_port || '',
          smtp_user: activeSettings.smtp_user || '',
          smtp_pass: activeSettings.smtp_pass || '',
          smtp_from: activeSettings.smtp_from || '',
          auth_type: activeSettings.auth_type || 'basic'
        };
      } else {
        // Reset form if no active settings exist
        providerFormData = {
          smtp_host: '', smtp_port: '', smtp_user: '', smtp_pass: '', smtp_from: '', auth_type: 'basic'
        };
      }
      
      // Load OAuth config for this company
      await fetchOAuthConfigForCompany(companyId);
      
    } catch (error) {
      console.error('Error loading email settings:', error);
      rows = [];
    }
  }
  
  // Fetch OAuth configuration for a specific company
  async function fetchOAuthConfigForCompany(companyId: number) {
    try {
      // Fetch Microsoft OAuth config
      const msRes = await fetch(
        `${BASE_URL}/api/oauth/app?company_id=${companyId}&provider=microsoft`,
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
        `${BASE_URL}/api/oauth/app?company_id=${companyId}&provider=google`,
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

     onMount(async () => {
     console.log('onMount - user data:', data);
     console.log('User category:', data.userCategory);
     console.log('Is admin:', data.isAdmin);
     console.log('User client ID:', data.userClientId);
     console.log('User client name:', data.userClientName);
     
     // Load available companies for email settings
     const res = await fetch(`${BASE_URL}/api/email-settings-companies`, {
       credentials: 'include'
     });
     const json = await res.json();
     clients = json.rows;
     
     // Set initial selected client
     selectedClient = data.userClientId;
     
     if (data.userClientId === 1) {
       selectedClientCategory = 'platform';
     } else {
       // Find the category of the selected client from the loaded clients
       const selectedClientData = clients.find(c => c.id === data.userClientId);
       selectedClientCategory = selectedClientData?.category || '';
     }
     
     // Load email settings for the selected client
     await loadEmailSettings(selectedClient);
  });

  // Helper function to show styled messages
  function showMessage(title: string, message: string, type: 'success' | 'error' = 'success') {
    messageModalData = { title, message, type };
    showMessageModal = true;
  }

  // Helper function to show confirmation modal
  function showConfirm(title: string, message: string, onConfirm: () => void) {
    confirmModalData = { title, message, onConfirm };
    showConfirmModal = true;
  }

  function handleConfirm() {
    confirmModalData.onConfirm();
    showConfirmModal = false;
  }

  function closeConfirmModal() {
    showConfirmModal = false;
    confirmModalData = { title: '', message: '', onConfirm: () => {} };
  }

  // Activate a specific configuration
  async function activateConfiguration(configId: number) {
    try {
      const res = await fetch(`${BASE_URL}/api/smtp-settings/${configId}/activate`, {
        method: 'POST',
        credentials: 'include'
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to activate configuration');
      }

      showMessage('Success', 'Configuration activated successfully');
      
      // Reload settings to reflect the change
      await loadEmailSettings(selectedClient);
    } catch (error: any) {
      console.error('Failed to activate configuration:', error);
      showMessage('Error', error.message || 'Failed to activate configuration', 'error');
    }
  }

  // Delete a configuration
  let configToDeleteId: number | null = null;
  let showDeleteConfigModal = false;

  function confirmDeleteConfiguration(configId: number) {
    configToDeleteId = configId;
    showDeleteConfigModal = true;
  }

  async function deleteConfiguration() {
    if (!configToDeleteId) return;

    try {
      const res = await fetch(`${BASE_URL}/api/smtp-settings/${configToDeleteId}`, {
        method: 'DELETE',
        credentials: 'include'
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to delete configuration');
      }

      showMessage('Success', 'Configuration deleted successfully');
      showDeleteConfigModal = false;
      configToDeleteId = null;
      
      // Reload settings to reflect the change
      await loadEmailSettings(selectedClient);
    } catch (error: any) {
      console.error('Failed to delete configuration:', error);
      showMessage('Error', error.message || 'Failed to delete configuration', 'error');
    }
  }

  function cancelDeleteConfiguration() {
    showDeleteConfigModal = false;
    configToDeleteId = null;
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
    
    // Check if an active configuration already exists
    const activeConfig = rows.find(r => r.is_active && r.company_id === selectedClient);
    
    if (activeConfig) {
      // Ask user if they want to replace the existing active configuration
      showConfirm(
        'Replace Existing Configuration?',
        `An active ${activeConfig.auth_type === 'basic' ? 'Basic Authentication' : activeConfig.auth_type === 'ms365' ? 'Microsoft 365 (OAuth)' : 'Gmail (OAuth)'} configuration already exists.\n\nDo you want to replace it with the new configuration? The old one will be deactivated.`,
        () => performSave()
      );
    } else {
      // No active config exists, create new one
      performSave();
    }
  }

  // Extracted save logic into separate function
  async function performSave() {
    const isBasic = providerFormData.auth_type === 'basic';
    const isOAuth = providerFormData.auth_type === 'gmail' || providerFormData.auth_type === 'ms365';

    // Basic validation - SMTP host and port are always required
    if (!providerFormData.smtp_host || !providerFormData.smtp_port) {
      showMessage('Validation Error', 'SMTP Host and Port are required for all authentication types.', 'error');
      return;
    }

    // For Basic Authentication, require user, password, and from fields
    if (isBasic && (!providerFormData.smtp_user || !providerFormData.smtp_pass || !providerFormData.smtp_from)) {
      showMessage('Validation Error', 'For Basic Authentication, SMTP User, Password, and From fields are required.', 'error');
      return;
    }

    // For OAuth, validate that OAuth configuration is provided
    if (isOAuth) {
      const provider = providerFormData.auth_type === 'gmail' ? 'google' : 'microsoft';
      const oauthData = provider === 'google' ? oauthConfig.google : oauthConfig.microsoft;
      
      if (!oauthData.oauth_client_id || !oauthData.oauth_client_secret || !oauthData.redirect_uri) {
        showMessage('Validation Error', `For ${providerFormData.auth_type === 'gmail' ? 'Gmail' : 'Microsoft 365'} OAuth, Client ID, Client Secret, and Redirect URI are required.`, 'error');
        return;
      }
    }

    try {
      const payload = {
        company_id: selectedClient,
        smtp_host: providerFormData.smtp_host,
        smtp_port: +providerFormData.smtp_port,
        smtp_user: isBasic ? providerFormData.smtp_user : '',
        smtp_pass: isBasic ? providerFormData.smtp_pass : '',
        smtp_from: isBasic ? providerFormData.smtp_from : '',
        auth_type: providerFormData.auth_type
      };

      // Check if settings already exist
      const existingSettings = rows.find(r => r.company_id === selectedClient);
      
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

      const successMsg = 'Email settings saved successfully';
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

  // Save OAuth configuration for the selected company
  async function saveOAuthConfiguration() {
    if (selectedClient) {
      try {
        // Save Microsoft OAuth config if provided
        if (oauthConfig.microsoft.oauth_client_id || oauthConfig.microsoft.oauth_client_secret || oauthConfig.microsoft.redirect_uri) {
          const msPayload = {
            company_id: selectedClient,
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
            company_id: selectedClient,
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
      console.log('fetchProviders - userCategory:', data.userCategory, 'companyCategory:', data.companyCategory, 'isAdmin:', data.isAdmin);
      
      if (data.userCategory === 'admin' && data.companyCategory === 'provider' && data.isAdmin) {
        // For provider admins, only show their own company
        allProviders = [{ id: data.userClientId, name: data.userClientName }];
        console.log('Provider admin - set allProviders to:', allProviders);
      } else if (data.userCategory === 'admin' && data.companyCategory === 'platform' && data.isAdmin) {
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
        console.log('Unknown user category or not admin:', data.userCategory, data.companyCategory, data.isAdmin);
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
      if (data.userCategory === 'admin' && data.companyCategory === 'provider' && data.isAdmin && data.userClientId) {
        url += `?company_id=${data.userClientId}`;
        console.log('Provider admin - fetching settings for company_id:', data.userClientId);
      } else if (data.userCategory === 'admin' && data.companyCategory === 'platform' && data.isAdmin) {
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
      ? `${BASE_URL}/api/oauth/ms365/initiate` : `${BASE_URL}/api/oauth/google/initiate`;

    window.open(route, '_blank', 'width=600,height=700');

    const timer = setInterval(async () => {
      const res = await fetch(`${BASE_URL}/api/oauth/status?company_id=${row.company_id}`, { credentials: 'include' });
      if ((await res.json()).connected) { 
        clearInterval(timer); 
        // Reload the email settings to show updated OAuth status
        await loadEmailSettings(selectedClient);
        showMessage('Success', 'OAuth authorization completed successfully!');
      }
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

  function handleAdminClick() {
    window.location.href = '/admin';
  }


     // Force component update when company name changes
   $: if (data.userClientName) {
     console.log('Company name changed to:', data.userClientName);
   }

   // Fetch OAuth configuration for provider admins
   async function fetchOAuthConfig() {
     if (data.userCategory === 'admin' && data.companyCategory === 'provider' && data.isAdmin && data.userClientId) {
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
    <button class="button" on:click={handleAdminClick}>
      ← Admin
    </button>
  </div>
  <div class="logo"><span>Ready</span>Med<span>Go</span></div>
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<!-- CONTENT -->
<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">Email Settings</h2>

    <!-- Unified Email Settings View -->
    <div class="provider-form-container">
      <!-- Company Selector -->
      <p class="typo-subtitle align-left pb-5 pt-5">Available Companies</p>
      <div class="company-list">
        {#each clients as c}
          <div class="company-item" class:selected={selectedClient === c.id} on:click={() => {
            loadEmailSettings(c.id);
          }}>
            {c.company_name} ({c.category || 'unknown'})
          </div>
        {/each}
      </div>
      <p class="typo-body" style="color: #666; margin-bottom: 2rem;">
        Configure email settings for <strong>{clients.find(c => c.id === selectedClient)?.company_name || 'selected company'}</strong>. These settings will be used for all system emails sent on behalf of this company.
      </p>
      
      <!-- All Email Configurations -->
      <div class="configurations-section">
        <h4>📧 Email Configurations</h4>
        <p class="typo-body" style="color: #666; margin: 0.5rem 0 1rem 0;">
          You can have multiple email configurations for this company. Only one can be active at a time. 
          Use "Activate" to switch between different configurations.
        </p>
      {#if rows.length > 0}
          <div class="configurations-list">
            {#each rows as config}
              <div class="config-item" class:active={config.is_active}>
                <div class="config-header">
                  <div class="config-info">
                    <strong>{config.auth_type === 'basic' ? 'Basic Authentication' : config.auth_type === 'ms365' ? 'Microsoft 365 (OAuth)' : 'Gmail (OAuth)'}</strong>
                    {#if config.is_active}
                      <span class="active-badge">ACTIVE</span>
                    {/if}
                  </div>
                  <div class="config-actions">
                    {#if !config.is_active}
                      <button class="button small" on:click={() => activateConfiguration(config.id)}>
                        Activate
                      </button>
                    {/if}
                    <button class="button small danger" on:click={() => confirmDeleteConfiguration(config.id)}>
                      Delete
                    </button>
                  </div>
                </div>
                <div class="config-details">
                  <div class="detail-item">
                    <strong>Host:</strong> {config.smtp_host}
                  </div>
                  <div class="detail-item">
                    <strong>Port:</strong> {config.smtp_port}
                  </div>
                  {#if config.auth_type === 'basic' && config.smtp_user}
                    <div class="detail-item">
                      <strong>User:</strong> {config.smtp_user}
                    </div>
                  {/if}
                  {#if config.auth_type === 'ms365' || config.auth_type === 'gmail'}
                    <div class="detail-item">
                      <strong>OAuth Status:</strong>
                      {#if config.oauthStatus?.isComplete}
                        <span class="status-good">✅ Fully Configured</span>
                      {:else if config.oauthStatus?.appConfig === 'configured' && config.oauthStatus?.credentials === 'missing'}
                        <span class="status-warning">⚠️ App Configured, Credentials Missing</span>
                      {:else if config.oauthStatus?.appConfig === 'missing'}
                        <span class="status-error">❌ OAuth App Not Configured</span>
                      {:else}
                        <span class="status-error">❌ Not Configured</span>
                      {/if}
                    </div>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <div class="no-configurations">
            <p>No email configurations found. Create your first configuration using the form below.</p>
          </div>
        {/if}
      </div>
      
      <!-- Form Section Header -->
      <div style="margin: 2rem 0 1rem 0; padding-top: 1rem; border-top: 1px solid #eee;">
        <h4>Create New Configuration</h4>
        <p class="typo-body" style="color: #666; margin: 0.5rem 0;">
          Add a new email configuration for this company. You can have multiple configurations and choose which one is active.
        </p>
        <div style="margin: 0.5rem 0; color: #666;">
          <strong>Email Configuration Options:</strong><br>
          • <strong>Basic Authentication:</strong> Use SMTP with username/password<br>
          • <strong>OAuth (Microsoft 365/Gmail):</strong> Use OAuth authentication (configured below)<br>
          <em>Note: You can only use one method per company - either SMTP Basic Auth OR OAuth, not both.</em>
        </div>
      </div>

      <!-- Authentication Type Selection -->
      <div class="auth-type-section">
        <h4>Authentication Method</h4>
        <div class="form-group">
          <label class="input-label">Choose Authentication Type</label>
          <select class="input-base" bind:value={providerFormData.auth_type}>
            <option value="basic">Basic Authentication (Username/Password)</option>
            <option value="ms365">Microsoft 365 (OAuth)</option>
            <option value="gmail">Gmail (OAuth)</option>
          </select>
        </div>
      </div>

      <!-- SMTP Configuration Section -->
      <div class="smtp-section">
        <h4>SMTP Configuration</h4>
        <p class="typo-body" style="color: #666; margin: 0.5rem 0;">
          Configure the SMTP server details. These are required for all authentication types.
        </p>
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
        </div>
      </div>

      <!-- Basic Authentication Section -->
      {#if providerFormData.auth_type === 'basic'}
        <div class="basic-auth-section">
          <h4>Basic Authentication</h4>
          <p class="typo-body" style="color: #666; margin: 0.5rem 0;">
            Enter your SMTP username and password for basic authentication.
          </p>
          <div class="form-grid">
            <div class="form-group">
              <label class="input-label">SMTP User</label>
              <input
                class="input-base"
                bind:value={providerFormData.smtp_user}
                placeholder="Email address"
              />
            </div>
            
            <div class="form-group">
              <label class="input-label">SMTP Password</label>
              <input
                class="input-base"
                bind:value={providerFormData.smtp_pass}
                placeholder="Password"
                type="password"
              />
            </div>
            
            <div class="form-group">
              <label class="input-label">SMTP From</label>
              <input
                class="input-base"
                bind:value={providerFormData.smtp_from}
                placeholder="From email address"
              />
            </div>
          </div>
        </div>
      {/if}

      <!-- OAuth Configuration Section -->
      {#if providerFormData.auth_type === 'ms365' || providerFormData.auth_type === 'gmail'}
        <div class="oauth-section">
          <h4>OAuth Configuration</h4>
        <p class="typo-body" style="color: #666; margin: 0.5rem 0;">
          Configure OAuth settings for {providerFormData.auth_type === 'gmail' ? 'Gmail' : 'Microsoft 365'} authentication.
          These OAuth credentials are saved separately and will be used when this configuration is active.
        </p>
        
          <!-- Microsoft 365 OAuth -->
          {#if providerFormData.auth_type === 'ms365'}
            <div class="oauth-provider-section">
              <h4 class="oauth-provider-title">Microsoft 365 OAuth Settings</h4>
              <div class="form-grid">
                <div class="form-group">
                  <label class="input-label">Client ID</label>
                  <input
                    class="input-base"
                    bind:value={oauthConfig.microsoft.oauth_client_id}
                    placeholder="Microsoft OAuth Client ID"
                  />
                </div>
                <div class="form-group">
                  <label class="input-label">Client Secret</label>
                  <input
                    class="input-base"
                    bind:value={oauthConfig.microsoft.oauth_client_secret}
                    placeholder="Microsoft OAuth Client Secret"
                    type="password"
                  />
                </div>
                <div class="form-group">
                  <label class="input-label">Redirect URI</label>
                  <input
                    class="input-base"
                    bind:value={oauthConfig.microsoft.redirect_uri}
                    placeholder="Microsoft OAuth Redirect URI"
                  />
                </div>
              </div>
              <div class="oauth-actions">
                <button class="button" on:click={() => connectOAuth({ auth_type: 'ms365', company_id: selectedClient })}>
                  🔗 Connect to Microsoft 365
                </button>
                <p class="oauth-help">
                  Click "Connect to Microsoft 365" to authorize this app to send emails on your behalf. 
                  This will open a new window for Microsoft OAuth authorization.
                </p>
              </div>
            </div>
          {/if}

          <!-- Google OAuth -->
          {#if providerFormData.auth_type === 'gmail'}
            <div class="oauth-provider-section">
              <h4 class="oauth-provider-title">Gmail OAuth Settings</h4>
              <div class="form-grid">
                <div class="form-group">
                  <label class="input-label">Client ID</label>
                  <input
                    class="input-base"
                    bind:value={oauthConfig.google.oauth_client_id}
                    placeholder="Google OAuth Client ID"
                  />
                </div>
                <div class="form-group">
                  <label class="input-label">Client Secret</label>
                  <input
                    class="input-base"
                    bind:value={oauthConfig.google.oauth_client_secret}
                    placeholder="Google OAuth Client Secret"
                    type="password"
                  />
                </div>
                <div class="form-group">
                  <label class="input-label">Redirect URI</label>
                  <input
                    class="input-base"
                    bind:value={oauthConfig.google.redirect_uri}
                    placeholder="Google OAuth Redirect URI"
                  />
                </div>
              </div>
              <div class="oauth-actions">
                <button class="button" on:click={() => connectOAuth({ auth_type: 'gmail', company_id: selectedClient })}>
                  🔗 Connect to Gmail
                </button>
                <p class="oauth-help">
                  Click "Connect to Gmail" to authorize this app to send emails on your behalf. 
                  This will open a new window for Google OAuth authorization.
                </p>
              </div>
            </div>
          {/if}
        </div>
      {/if}
      
               <div class="form-actions">
         <button class="button" on:click={saveProviderSettings}>Save Settings</button>
         <button class="button small" on:click={() => openTestEmailModal(selectedClient || 'new')} disabled={!selectedClient}>
        Test Email
      </button>
      {#if !selectedClient}
        <div class="text-sm text-gray-500 mt-1">
          ⚠️ Test Email disabled: No company selected
        </div>
      {/if}
       </div>
    </div>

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

<!-- Confirmation Modal -->
{#if showConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>{confirmModalData.title}</h3>
      <p style="white-space: pre-line;">{confirmModalData.message}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={handleConfirm}>Yes, Continue</button>
        <button class="button small" on:click={closeConfirmModal}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- Delete Configuration Modal -->
{#if showDeleteConfigModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3 class="error-title">Delete Configuration</h3>
      <p>Are you sure you want to delete this email configuration? This action cannot be undone.</p>
      <div class="modal-buttons">
        <button class="button small danger" on:click={deleteConfiguration}>Yes, Delete</button>
        <button class="button small" on:click={cancelDeleteConfiguration}>Cancel</button>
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

  /* Button styling - inherits from global CSS */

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


    /* Section Styles */
    .auth-type-section,
    .smtp-section,
    .basic-auth-section,
    .oauth-section {
      margin: 2rem 0;
      padding: 1.5rem;
      border: 1px solid #e9ecef;
      border-radius: 8px;
      background: #f8f9fa;
    }

    .auth-type-section h4,
    .smtp-section h4,
    .basic-auth-section h4,
    .oauth-section h4 {
      margin: 0 0 1rem 0;
      color: #333;
      font-size: 1.1rem;
    }

    .oauth-provider-section {
      margin-top: 1rem;
      padding: 1rem;
      background: white;
      border-radius: 6px;
      border: 1px solid #dee2e6;
    }

    .oauth-provider-title {
      font-size: 1rem;
      margin-bottom: 1rem;
      color: #555;
    }

    .oauth-actions {
      margin-top: 1.5rem;
      padding-top: 1rem;
      border-top: 1px solid #dee2e6;
    }

    .oauth-help {
      margin-top: 0.5rem;
      font-size: 0.9rem;
      color: #666;
      font-style: italic;
    }


    /* Company selection styles */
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

    /* Configuration list styles */
    .configurations-section {
      margin-bottom: 2rem;
    }

    .configurations-section h4 {
      margin: 0 0 1rem 0;
      color: #333;
      font-size: 1.1rem;
    }

    .configurations-list {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .config-item {
      border: 1px solid #ddd;
      border-radius: 8px;
      padding: 1rem;
      background: white;
      transition: all 0.2s;
    }

    .config-item.active {
      border-color: #28a745;
      background: #f8fff9;
    }

    .config-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.75rem;
    }

    .config-info {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .config-actions {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }

    .active-badge {
      background: #28a745;
      color: white;
      padding: 0.25rem 0.5rem;
      border-radius: 4px;
      font-size: 0.75rem;
      font-weight: 600;
    }

    .config-details {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 0.5rem;
    }

    .detail-item {
      font-size: 0.9rem;
      color: #666;
    }

    .status-good {
      color: #28a745;
      font-weight: 600;
    }

    .status-warning {
      color: #ffc107;
      font-weight: 600;
    }

    .status-error {
      color: #dc3545;
      font-weight: 600;
    }

    .no-configurations {
      text-align: center;
      padding: 2rem;
      color: #666;
      background: #f8f9fa;
      border-radius: 8px;
      border: 1px solid #e9ecef;
    }
  </style>

