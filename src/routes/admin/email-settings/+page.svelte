<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  const AuthMethods = { BASIC: 'basic', MS365: 'ms365', GMAIL: 'gmail', RELAY: 'relay' } as const;
  // Use environment variable if set, otherwise determine based on current location
  const BASE_URL = import.meta.env.VITE_API_URL ?? 
    (typeof window !== 'undefined' && window.location.hostname === 'localhost' 
      ? 'http://localhost:3000' 
      : ''); // In production (Azure), use relative URLs since frontend and backend are on same domain

  /* --- page state ------------------------------------------------------- */
  export let data: any;
  let rows: any[] = [];
  let loading = false;
  
  // Company selection state
  let clients: any[] = [];
  let selectedClient: number | null = null;
  let selectedClientCategory: string = '';

  // Email configuration state - always show all three methods
  let emailConfigs: {
    basic: {
      smtp_host: string; smtp_port: string; smtp_user: string; smtp_pass: string; smtp_from: string;
      isConfigured: boolean; isActive: boolean; configId: number | null;
    };
    microsoft: {
      smtp_host: string; smtp_port: string; smtp_from: string; oauth_client_id: string; oauth_client_secret: string; redirect_uri: string;
      isConfigured: boolean; isActive: boolean; configId: number | null; hasOAuthTokens: boolean;
    };
    google: {
      smtp_host: string; smtp_port: string; smtp_from: string; oauth_client_id: string; oauth_client_secret: string; redirect_uri: string;
      isConfigured: boolean; isActive: boolean; configId: number | null; hasOAuthTokens: boolean;
    };
    relay: {
      smtp_from: string;
      isConfigured: boolean; isActive: boolean; configId: number | null;
    };
  } = {
    basic: {
      smtp_host: '', smtp_port: '', smtp_user: '', smtp_pass: '', smtp_from: '',
      isConfigured: false, isActive: false, configId: null
    },
    microsoft: {
      smtp_host: '', smtp_port: '', smtp_from: '', oauth_client_id: '', oauth_client_secret: '', redirect_uri: '',
      isConfigured: false, isActive: false, configId: null, hasOAuthTokens: false
    },
    google: {
      smtp_host: '', smtp_port: '', smtp_from: '', oauth_client_id: '', oauth_client_secret: '', redirect_uri: '',
      isConfigured: false, isActive: false, configId: null, hasOAuthTokens: false
    },
    relay: {
      smtp_from: '',
      isConfigured: false, isActive: false, configId: null
    }
  };


  /* test‑email modal */
  let showTestEmailModal = false;
  let testEmailAddress = '';
  let testTargetClientId: number | null = null;
  let isNewRowTest = false;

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
      
      // Reset all configurations
      emailConfigs = {
        basic: {
          smtp_host: '', smtp_port: '', smtp_user: '', smtp_pass: '', smtp_from: '',
          isConfigured: false, isActive: false, configId: null
        },
        microsoft: {
          smtp_host: '', smtp_port: '', smtp_from: '', oauth_client_id: '', oauth_client_secret: '', redirect_uri: '',
          isConfigured: false, isActive: false, configId: null, hasOAuthTokens: false
        },
        google: {
          smtp_host: '', smtp_port: '', smtp_from: '', oauth_client_id: '', oauth_client_secret: '', redirect_uri: '',
          isConfigured: false, isActive: false, configId: null, hasOAuthTokens: false
        },
        relay: {
          smtp_from: '',
          isConfigured: false, isActive: false, configId: null
        }
      };
      
      // Populate configurations from existing settings
      // Prioritize active configurations when multiple records exist for the same auth_type
      const configsByType: { [key: string]: any } = {};
      
      for (const setting of rows) {
        const authType = setting.auth_type;
        const key = authType === 'ms365' ? 'microsoft' : authType === 'gmail' ? 'google' : authType;
        
        // If we haven't seen this auth_type yet, or if this one is active and the previous wasn't
        if (!configsByType[key] || (setting.is_active && !configsByType[key].is_active)) {
          configsByType[key] = setting;
        }
      }
      
      // Now populate emailConfigs from the prioritized settings
      for (const [key, setting] of Object.entries(configsByType)) {
        const authType = setting.auth_type;
        
        if (authType === 'basic') {
          emailConfigs.basic = {
            smtp_host: setting.smtp_host || '',
            smtp_port: setting.smtp_port || '',
            smtp_user: setting.smtp_user || '',
            smtp_pass: setting.smtp_pass || '',
            smtp_from: setting.smtp_from || '',
            isConfigured: true,
            isActive: setting.is_active || false,
            configId: setting.id
          };
        } else if (authType === 'ms365') {
          emailConfigs.microsoft = {
            smtp_host: setting.smtp_host || '',
            smtp_port: setting.smtp_port || '',
            smtp_from: setting.smtp_from || '',
            oauth_client_id: '', // Will be loaded separately
            oauth_client_secret: '', // Will be loaded separately
            redirect_uri: '', // Will be loaded separately
            isConfigured: true,
            isActive: setting.is_active || false,
            configId: setting.id,
            hasOAuthTokens: false // Will be checked separately
          };
        } else if (authType === 'gmail') {
          emailConfigs.google = {
            smtp_host: setting.smtp_host || '',
            smtp_port: setting.smtp_port || '',
            smtp_from: setting.smtp_from || '',
            oauth_client_id: '', // Will be loaded separately
            oauth_client_secret: '', // Will be loaded separately
            redirect_uri: '', // Will be loaded separately
            isConfigured: true,
            isActive: setting.is_active || false,
            configId: setting.id,
            hasOAuthTokens: false // Will be checked separately
          };
        } else if (authType === 'relay') {
          emailConfigs.relay = {
            smtp_from: setting.smtp_from || '',
            isConfigured: true,
            isActive: setting.is_active || false,
            configId: setting.id
          };
        }
      }
      
      // Load OAuth configurations
      await loadOAuthConfigurations(companyId);
      
      // Force reactivity update
      emailConfigs = { ...emailConfigs };
      
    } catch (error) {
      console.error('Error loading email settings:', error);
      rows = [];
    }
  }
  
  // Load OAuth configurations for a specific company
  async function loadOAuthConfigurations(companyId: number) {
    try {
      // Fetch Microsoft OAuth config
      const msRes = await fetch(
        `${BASE_URL}/api/oauth/app?company_id=${companyId}&provider=microsoft`,
        { credentials: 'include' }
      );
      if (msRes.ok) {
        const msData = await msRes.json();
        emailConfigs.microsoft.oauth_client_id = msData.oauth_client_id || '';
        emailConfigs.microsoft.oauth_client_secret = msData.oauth_client_secret || '';
        emailConfigs.microsoft.redirect_uri = msData.redirect_uri || '';
        // Force reactivity update
        emailConfigs = { ...emailConfigs };
      }

      // Fetch Google OAuth config
      const googleRes = await fetch(
        `${BASE_URL}/api/oauth/app?company_id=${companyId}&provider=google`,
        { credentials: 'include' }
      );
      if (googleRes.ok) {
        const googleData = await googleRes.json();
        console.log('Google OAuth data received:', googleData);
        emailConfigs.google.oauth_client_id = googleData.oauth_client_id || '';
        emailConfigs.google.oauth_client_secret = googleData.oauth_client_secret || '';
        emailConfigs.google.redirect_uri = googleData.redirect_uri || '';
        console.log('Google OAuth fields populated:', {
          client_id: emailConfigs.google.oauth_client_id,
          client_secret: emailConfigs.google.oauth_client_secret ? '***' : 'empty',
          redirect_uri: emailConfigs.google.redirect_uri
        });
        // Force reactivity update
        emailConfigs = { ...emailConfigs };
      } else {
        console.log('Google OAuth fetch failed:', googleRes.status, googleRes.statusText);
      }

      // Check OAuth token status for both providers
      await checkOAuthTokenStatus(companyId);
    } catch (error) {
      console.error('Failed to fetch OAuth config:', error);
    }
  }

  // Check if OAuth tokens are available for the company
  async function checkOAuthTokenStatus(companyId: number) {
    try {
      // Check Microsoft OAuth status
      const msStatusRes = await fetch(
        `${BASE_URL}/api/oauth-status/${companyId}`,
        { credentials: 'include' }
      );
      if (msStatusRes.ok) {
        const msStatus = await msStatusRes.json();
        if (msStatus.authType === 'ms365') {
          emailConfigs.microsoft.hasOAuthTokens = msStatus.isComplete;
        }
      }

      // Check Google OAuth status (we'll need to check this differently)
      // For now, we'll assume it's false and let the user test it
      emailConfigs.google.hasOAuthTokens = false;
    } catch (error) {
      console.error('Failed to check OAuth token status:', error);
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
     if (data.userCategory === 'admin' && data.companyCategory === 'platform' && data.isAdmin) {
       // Platform admin - don't auto-load any company data, wait for user to select
       selectedClient = null;
       selectedClientCategory = '';
     } else {
       // Regular user - load their own company data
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
     }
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


  // Save configuration for a specific authentication method
  async function saveConfiguration(method: 'basic' | 'microsoft' | 'google') {
    const config = emailConfigs[method];
    
    // Validate required fields
    if (!config.smtp_host || !config.smtp_port) {
      showMessage('Validation Error', 'SMTP Host and Port are required for all authentication methods.', 'error');
      return;
    }

    if (method === 'basic') {
      const basicConfig = config as typeof emailConfigs.basic;
      if (!basicConfig.smtp_user || !basicConfig.smtp_pass || !basicConfig.smtp_from) {
      showMessage('Validation Error', 'For Basic Authentication, SMTP User, Password, and From fields are required.', 'error');
      return;
    }
    } else if (method === 'microsoft' || method === 'google') {
      const oauthConfig = config as typeof emailConfigs.microsoft;
      if (!oauthConfig.oauth_client_id || !oauthConfig.oauth_client_secret || !oauthConfig.redirect_uri) {
        showMessage('Validation Error', `For ${method === 'microsoft' ? 'Microsoft 365' : 'Gmail'} OAuth, Client ID, Client Secret, and Redirect URI are required.`, 'error');
        return;
      }
      // For Microsoft OAuth, also require smtp_from (shared mailbox address)
      if (method === 'microsoft' && !oauthConfig.smtp_from) {
        showMessage('Validation Error', 'For Microsoft 365 OAuth, SMTP From (shared mailbox address) is required.', 'error');
        return;
      }
    } else if (method === 'relay') {
      const relayConfig = config as typeof emailConfigs.relay;
      if (!relayConfig.smtp_from) {
        showMessage('Validation Error', 'For Relay Service, SMTP From (email address) is required.', 'error');
        return;
      }
    }

    try {
      const payload = {
        company_id: selectedClient,
        smtp_host: config.smtp_host,
        smtp_port: +config.smtp_port,
        smtp_user: method === 'basic' ? (config as typeof emailConfigs.basic).smtp_user : '',
        smtp_pass: method === 'basic' ? (config as typeof emailConfigs.basic).smtp_pass : '',
        smtp_from: method === 'basic' 
          ? (config as typeof emailConfigs.basic).smtp_from 
          : method === 'microsoft' 
            ? (config as typeof emailConfigs.microsoft).smtp_from 
            : method === 'relay'
              ? (config as typeof emailConfigs.relay).smtp_from
              : '',
        auth_type: method === 'microsoft' ? 'ms365' : method
      };

      const res = await fetch(`${BASE_URL}/api/smtp-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to save configuration');
      }

      const savedConfig = await res.json();
      
      // Update local state - save but don't auto-activate
      emailConfigs[method].isConfigured = true;
      emailConfigs[method].configId = savedConfig.id;
      
      // Check if this is the active configuration from the server
      emailConfigs[method].isActive = savedConfig.is_active || false;

      showMessage('Success', `${method === 'microsoft' ? 'Microsoft 365' : method === 'google' ? 'Gmail' : method === 'relay' ? 'Relay Service' : 'Basic Authentication'} configuration saved successfully. ${emailConfigs[method].isActive ? 'It is currently active.' : 'Click "Activate" to make it active' + (method === 'microsoft' || method === 'google' ? ', then "Connect OAuth" to authorize.' : '.')}`);
      
      // Save OAuth configuration if applicable
      if (method === 'microsoft' || method === 'google') {
        await saveOAuthConfiguration(method);
      }
      
      // Reload settings to reflect changes
      await loadEmailSettings(selectedClient);
          } catch (error: any) {
      console.error('Failed to save configuration:', error);
      showMessage('Error', error.message || 'Failed to save configuration. Please try again.', 'error');
    }
  }

  // Save OAuth configuration
  async function saveOAuthConfiguration(method: 'microsoft' | 'google') {
    if (!selectedClient) return;
    
    const config = emailConfigs[method] as typeof emailConfigs.microsoft;
    const provider = method === 'microsoft' ? 'microsoft' : 'google';
    
    try {
      const payload = {
            company_id: selectedClient,
        provider: provider,
        oauth_client_id: config.oauth_client_id,
        oauth_client_secret: config.oauth_client_secret,
        redirect_uri: config.redirect_uri
      };

      const res = await fetch(`${BASE_URL}/api/oauth/app`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errorData = await res.json();
        console.error(`Failed to save ${provider} OAuth config:`, errorData);
        }
      } catch (error) {
        console.error('Failed to save OAuth configuration:', error);
    }
  }

  // Activate a specific configuration
  async function activateConfiguration(method: 'basic' | 'microsoft' | 'google') {
    const config = emailConfigs[method];
    
    if (!config.isConfigured || !config.configId) {
      showMessage('Error', `${method === 'microsoft' ? 'Microsoft 365' : method === 'google' ? 'Gmail' : 'Basic Authentication'} configuration is not saved yet. Please save it first.`, 'error');
      return;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/smtp-settings/${config.configId}/activate?company_id=${selectedClient}`, {
        method: 'POST',
        credentials: 'include'
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to activate configuration');
      }

      // Update local state - deactivate others when activating one
      if (method === 'basic') {
        emailConfigs.basic.isActive = true;
        emailConfigs.microsoft.isActive = false;
        emailConfigs.google.isActive = false;
        emailConfigs.relay.isActive = false;
      } else if (method === 'microsoft') {
        emailConfigs.basic.isActive = false;
        emailConfigs.microsoft.isActive = true;
        emailConfigs.google.isActive = false;
        emailConfigs.relay.isActive = false;
      } else if (method === 'google') {
        emailConfigs.basic.isActive = false;
        emailConfigs.microsoft.isActive = false;
        emailConfigs.google.isActive = true;
        emailConfigs.relay.isActive = false;
      } else if (method === 'relay') {
        emailConfigs.basic.isActive = false;
        emailConfigs.microsoft.isActive = false;
        emailConfigs.google.isActive = false;
        emailConfigs.relay.isActive = true;
      }

      showMessage('Success', `${method === 'microsoft' ? 'Microsoft 365' : method === 'google' ? 'Gmail' : method === 'relay' ? 'Relay Service' : 'Basic Authentication'} configuration activated successfully. ${method === 'microsoft' || method === 'google' ? 'You can now click "Connect OAuth" to authorize.' : ''}`);
      
      // Reload settings to reflect the change
      await loadEmailSettings(selectedClient);
    } catch (error: any) {
      console.error('Failed to activate configuration:', error);
      showMessage('Error', error.message || 'Failed to activate configuration', 'error');
    }
  }




  /* ------------------- OAuth connect ----------------------------------- */
  async function connectOAuth(config: { auth_type: string; company_id: number }) {
    console.log('🔵 [connectOAuth] Starting OAuth connection flow', {
      auth_type: config.auth_type,
      company_id: config.company_id,
      selectedClient,
      BASE_URL
    });
    
    const method = config.auth_type === 'ms365' ? 'microsoft' : 'google';
    const oauthConfig = emailConfigs[method];
    
    console.log('🔵 [connectOAuth] OAuth config state:', {
      method,
      isConfigured: oauthConfig.isConfigured,
      isActive: oauthConfig.isActive,
      configId: oauthConfig.configId,
      hasOAuthTokens: oauthConfig.hasOAuthTokens
    });
    
    // Check if configuration is saved
    if (!oauthConfig.isConfigured || !oauthConfig.configId) {
      console.error('❌ [connectOAuth] Configuration not saved', {
        isConfigured: oauthConfig.isConfigured,
        configId: oauthConfig.configId
      });
      showMessage('Error', `${method === 'microsoft' ? 'Microsoft 365' : 'Gmail'} configuration must be saved before connecting OAuth. Please save the configuration first.`, 'error');
      return;
    }
    
    // Require activation before connecting OAuth
    if (!oauthConfig.isActive) {
      console.error('❌ [connectOAuth] Configuration not active');
      showMessage('Error', `${method === 'microsoft' ? 'Microsoft 365' : 'Gmail'} configuration must be activated before connecting OAuth. Please click "Activate" first.`, 'error');
      return;
    }
    
    console.log('✅ [connectOAuth] Configuration is active, proceeding with OAuth flow');
    
    // Now initiate OAuth flow
    const route = config.auth_type === 'ms365'
      ? `${BASE_URL}/api/oauth/ms365/initiate` : `${BASE_URL}/api/oauth/google/initiate`;

    console.log('🔵 [connectOAuth] Opening OAuth initiate URL:', route);
    const oauthWindow = window.open(route, '_blank', 'width=600,height=700');
    
    if (!oauthWindow) {
      console.error('❌ [connectOAuth] Failed to open OAuth window - popup blocked?');
      showMessage('Error', 'Failed to open OAuth window. Please check if popups are blocked.', 'error');
      return;
    }
    
    console.log('🔵 [connectOAuth] OAuth window opened, starting status polling...');
    let pollCount = 0;
    const maxPolls = 150; // 5 minutes max (150 * 2000ms)
    
    const timer = setInterval(async () => {
      pollCount++;
      // Only log every 10th attempt to reduce verbosity, or on first/last attempt
      const shouldLog = pollCount === 1 || pollCount % 10 === 0 || pollCount >= maxPolls;
      
      if (shouldLog) {
        console.log(`🔵 [connectOAuth] Polling OAuth status (attempt ${pollCount}/${maxPolls})...`);
      }
      
      try {
        const statusUrl = `${BASE_URL}/api/oauth/status?company_id=${config.company_id}`;
        
        const res = await fetch(statusUrl, { credentials: 'include' });
        
        if (!res.ok) {
          if (shouldLog) {
            console.error('❌ [connectOAuth] Status check failed:', res.status, res.statusText);
          }
          if (pollCount >= maxPolls) {
            clearInterval(timer);
            showMessage('Error', 'OAuth authorization timed out. Please try again.', 'error');
          }
          return;
        }
        
        const statusData = await res.json();
        
        if (statusData.connected) {
          console.log('✅ [connectOAuth] OAuth connection successful!');
          clearInterval(timer);
          
          // Reload the email settings to show updated OAuth status
          console.log('🔵 [connectOAuth] Reloading email settings...');
          await loadEmailSettings(selectedClient);
          
          showMessage('Success', 'OAuth authorization completed successfully! The configuration is now active and ready to use.');
        } else if (pollCount >= maxPolls) {
          console.error('❌ [connectOAuth] OAuth polling timeout');
          clearInterval(timer);
          showMessage('Error', 'OAuth authorization timed out. Please try again.', 'error');
        } else if (shouldLog) {
          // Only log status response occasionally
          console.log('🔵 [connectOAuth] Status response:', statusData);
        }
      } catch (error) {
        if (shouldLog) {
          console.error('❌ [connectOAuth] Error during status polling:', error);
        }
        if (pollCount >= maxPolls) {
          clearInterval(timer);
          showMessage('Error', 'OAuth authorization check failed. Please try again.', 'error');
        }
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

    // Testing existing configuration - just send company_id, backend will use saved settings
      if (!testTargetClientId || testTargetClientId === null) {
        showMessage('Validation Error', 'Invalid company ID for testing. Please ensure you have a valid company association.', 'error');
        return;
    }
    
    const body = { to, company_id: testTargetClientId };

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

  function handleAdminClick() {
    window.location.href = '/admin';
  }

     // Force component update when company name changes
   $: if (data.userClientName) {
     console.log('Company name changed to:', data.userClientName);
  }
</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={handleAdminClick}>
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
    <h2 class="typo-subtitle pb-5">Email Settings</h2>

      <!-- New Unified Email Settings View -->
    <div class="email-config-container">
      <!-- Company Selector - Only for Platform Admins -->
      {#if data.userCategory === 'admin' && data.companyCategory === 'platform' && data.isAdmin}
        <div class="company-selector-section">
          <h3>Available Companies</h3>
      <div class="company-list">
        {#each clients as c}
              <button 
                class="company-item" 
                class:selected={selectedClient === c.id} 
                on:click={() => {
            loadEmailSettings(c.id);
                }}
              >
            {c.company_name} ({c.category || 'unknown'})
              </button>
        {/each}
      </div>
      <p class="typo-body" style="color: #666; margin-bottom: 2rem;">
        Configure email settings for <strong>{clients.find(c => c.id === selectedClient)?.company_name || 'selected company'}</strong>. These settings will be used for all system emails sent on behalf of this company.
      </p>
                  </div>
                      {:else}
        <!-- For non-platform admins, show company info without selector -->
        <div class="company-info-section">
          <h3>Email Configuration</h3>
          <p class="typo-body" style="color: #666; margin-bottom: 2rem;">
            Configure email settings for <strong>{data.userClientName}</strong>. These settings will be used for all system emails sent on behalf of your company.
          </p>
                    </div>
                  {/if}
      
      {#if selectedClient}
        <!-- Email Configuration Forms - Always Show All Three -->
        <div class="email-forms-container">
          
          <!-- Basic Authentication Form -->
          <div class="email-form-section">
            <div class="form-header">
              <h4>Basic Authentication</h4>
              <div class="status-indicators">
                {#if emailConfigs.basic.isConfigured}
                  <span class="status-badge configured">Configured</span>
                    {/if}
                {#if emailConfigs.basic.isActive}
                  <span class="status-badge active">ACTIVE</span>
                    {/if}
        </div>
      </div>

        <div class="form-grid">
          <div class="form-group">
                <label class="input-label" for="basic-smtp-host">SMTP Host *</label>
            <input 
                  id="basic-smtp-host"
              class="input-base" 
                  bind:value={emailConfigs.basic.smtp_host} 
              placeholder="e.g., smtp.gmail.com" 
            />
          </div>
          <div class="form-group">
                <label class="input-label">SMTP Port *</label>
            <input 
              class="input-base" 
                  bind:value={emailConfigs.basic.smtp_port} 
              placeholder="e.g., 587" 
              type="number"
            />
          </div>
            <div class="form-group">
                <label class="input-label">SMTP User *</label>
              <input
                class="input-base"
                  bind:value={emailConfigs.basic.smtp_user}
                placeholder="Email address"
              />
            </div>
            <div class="form-group">
                <label class="input-label">SMTP Password *</label>
              <input
                class="input-base"
                  bind:value={emailConfigs.basic.smtp_pass}
                placeholder="Password"
                type="password"
              />
            </div>
            <div class="form-group">
                <label class="input-label">SMTP From *</label>
              <input
                class="input-base"
                  bind:value={emailConfigs.basic.smtp_from}
                placeholder="From email address"
              />
            </div>
          </div>
            
            <div class="form-actions">
              <button class="button" on:click={() => saveConfiguration('basic')}>
                Save Configuration
              </button>
              {#if emailConfigs.basic.isConfigured && !emailConfigs.basic.isActive}
                <button class="button secondary" on:click={() => activateConfiguration('basic')}>
                  Activate
                </button>
              {/if}
        </div>
          </div>

          <!-- Microsoft 365 OAuth Form -->
          <div class="email-form-section">
            <div class="form-header">
              <h4>Microsoft 365 OAuth</h4>
              <div class="status-indicators">
                {#if emailConfigs.microsoft.isConfigured}
                  <span class="status-badge configured">Configured</span>
      {/if}
                {#if emailConfigs.microsoft.isActive}
                  <span class="status-badge active">ACTIVE</span>
                {/if}
                {#if emailConfigs.microsoft.hasOAuthTokens}
                  <span class="status-badge tokens">OAuth Connected</span>
                {/if}
              </div>
            </div>
            
              <div class="form-grid">
                <div class="form-group">
                <label class="input-label">SMTP Host *</label>
                  <input
                    class="input-base"
                  bind:value={emailConfigs.microsoft.smtp_host} 
                  placeholder="e.g., smtp.office365.com" 
                  />
                </div>
                <div class="form-group">
                <label class="input-label">SMTP Port *</label>
                  <input
                    class="input-base"
                  bind:value={emailConfigs.microsoft.smtp_port} 
                  placeholder="e.g., 587" 
                  type="number"
                  />
                </div>
                <div class="form-group">
                <label class="input-label">Client ID *</label>
                  <input
                    class="input-base"
                  bind:value={emailConfigs.microsoft.oauth_client_id}
                  placeholder="Microsoft OAuth Client ID"
                  />
                </div>
                <div class="form-group">
                <label class="input-label">Client Secret *</label>
                  <input
                    class="input-base"
                  bind:value={emailConfigs.microsoft.oauth_client_secret}
                  placeholder="Microsoft OAuth Client Secret"
                    type="password"
                  />
                </div>
                <div class="form-group">
                <label class="input-label">Redirect URI *</label>
                  <input
                    class="input-base"
                  bind:value={emailConfigs.microsoft.redirect_uri}
                  placeholder="Microsoft OAuth Redirect URI"
                  />
                </div>
                <div class="form-group">
                <label class="input-label">SMTP From (Shared Mailbox) *</label>
                  <input
                    class="input-base"
                  bind:value={emailConfigs.microsoft.smtp_from}
                  placeholder="e.g., medicals@resile.com.au"
                  />
                  <p style="font-size: 0.85rem; color: #666; margin-top: 0.25rem;">
                    Enter the shared mailbox email address. You'll authorize OAuth with your personal account, but emails will send from this address.
                  </p>
                </div>
              </div>
      
               <div class="form-actions">
              <button class="button" on:click={() => saveConfiguration('microsoft')}>
                Save Configuration
      </button>
              {#if emailConfigs.microsoft.isConfigured && !emailConfigs.microsoft.isActive}
                <button class="button secondary" on:click={() => activateConfiguration('microsoft')}>
                  Activate
                </button>
              {/if}
              {#if emailConfigs.microsoft.isConfigured && emailConfigs.microsoft.isActive && selectedClient}
                <button class="button oauth" on:click={() => selectedClient && connectOAuth({ auth_type: 'ms365', company_id: selectedClient })}>
                  Connect OAuth
                </button>
              {/if}
      </div>
    </div>

          <!-- Gmail OAuth Form -->
          <div class="email-form-section">
            <div class="form-header">
              <h4>Gmail OAuth</h4>
              <div class="status-indicators">
                {#if emailConfigs.google.isConfigured}
                  <span class="status-badge configured">Configured</span>
                {/if}
                {#if emailConfigs.google.isActive}
                  <span class="status-badge active">ACTIVE</span>
                {/if}
                {#if emailConfigs.google.hasOAuthTokens}
                  <span class="status-badge tokens">OAuth Connected</span>
                {/if}
      </div>
    </div>
            
            <div class="form-grid">
      <div class="form-group">
                <label class="input-label">SMTP Host *</label>
        <input
          class="input-base"
                  bind:value={emailConfigs.google.smtp_host} 
                  placeholder="e.g., smtp.gmail.com" 
        />
      </div>
      <div class="form-group">
                <label class="input-label">SMTP Port *</label>
        <input
          class="input-base"
                  bind:value={emailConfigs.google.smtp_port} 
                  placeholder="e.g., 587" 
                  type="number"
        />
      </div>
      <div class="form-group">
                <label class="input-label">Client ID *</label>
        <input
          class="input-base"
                  bind:value={emailConfigs.google.oauth_client_id}
                  placeholder="Google OAuth Client ID"
        />
      </div>
      <div class="form-group">
                <label class="input-label">Client Secret *</label>
        <input
          class="input-base"
                  bind:value={emailConfigs.google.oauth_client_secret}
                  placeholder="Google OAuth Client Secret"
                  type="password"
        />
      </div>
      <div class="form-group">
                <label class="input-label">Redirect URI *</label>
        <input
          class="input-base"
                  bind:value={emailConfigs.google.redirect_uri}
                  placeholder="Google OAuth Redirect URI"
        />
      </div>
      <div class="form-group">
                <label class="input-label">SMTP From (Shared Mailbox) *</label>
        <input
          class="input-base"
                  bind:value={emailConfigs.google.smtp_from}
                  placeholder="e.g., medicals@resile.com.au"
        />
        <p style="font-size: 0.85rem; color: #666; margin-top: 0.25rem;">
          Enter the shared mailbox email address. You'll authorize OAuth with your personal account, but emails will send from this address.
        </p>
      </div>
      </div>

            <div class="form-actions">
              <button class="button" on:click={() => saveConfiguration('google')}>
                Save Configuration
              </button>
              {#if emailConfigs.google.isConfigured && !emailConfigs.google.isActive}
                <button class="button secondary" on:click={() => activateConfiguration('google')}>
                  Activate
                </button>
              {/if}
              {#if emailConfigs.google.isConfigured && emailConfigs.google.isActive && selectedClient}
                <button class="button oauth" on:click={() => selectedClient && connectOAuth({ auth_type: 'gmail', company_id: selectedClient })}>
                  Connect OAuth
                </button>
              {/if}
            </div>
      </div>

          <!-- Relay Service Form -->
          <div class="email-form-section">
            <div class="form-header">
              <h4>Relay Service (SendGrid)</h4>
              <div class="status-indicators">
                {#if emailConfigs.relay.isConfigured}
                  <span class="status-badge configured">Configured</span>
                {/if}
                {#if emailConfigs.relay.isActive}
                  <span class="status-badge active">ACTIVE</span>
                {/if}
              </div>
            </div>

            <div class="form-grid">
              <div class="form-group">
                <label class="input-label">SMTP From (Email Address) *</label>
                <input
                  class="input-base"
                  bind:value={emailConfigs.relay.smtp_from}
                  placeholder="e.g., medicals@resile.com.au"
                />
                <p style="font-size: 0.85rem; color: #666; margin-top: 0.25rem;">
                  Enter the email address to send from. This must be verified in SendGrid.
                </p>
              </div>
            </div>

            <div class="form-actions">
              <button class="button" on:click={() => saveConfiguration('relay')}>
                Save Configuration
              </button>
              {#if emailConfigs.relay.isConfigured && !emailConfigs.relay.isActive}
                <button class="button secondary" on:click={() => activateConfiguration('relay')}>
                  Activate
                </button>
              {/if}
            </div>
          </div>

          <!-- Test Email Section -->
          <div class="test-email-section">
            <h4>Test Email Configuration</h4>
            <p class="typo-body" style="color: #666; margin: 0.5rem 0;">
              Test your email configuration by sending a test email to verify everything is working correctly.
            </p>
            <button class="button test-email" on:click={() => openTestEmailModal(selectedClient || 'new')}>
              Send Test Email
            </button>
      </div>

        </div>
      {/if}
      </div>

  </div>
      </div>

<!-- MODALS -->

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


<style>
  /* Main container */
  .email-config-container {
    max-width: 1200px;
    margin: 0 auto;
  }

  /* Company selector section */
  .company-selector-section {
    margin-bottom: 2rem;
    padding: 1.5rem;
    background: white;
    border-radius: 6px;
    border: 1px solid #e9ecef;
  }

  /* Company info section for non-platform admins */
  .company-info-section {
     margin-bottom: 2rem;
    padding: 1.5rem;
    background: white;
    border-radius: 6px;
    border: 1px solid #e9ecef;
  }

  .company-info-section h3 {
    margin: 0 0 1rem 0;
    color: #333;
    font-size: 1.1rem;
    font-weight: 600;
  }

  .company-selector-section h3 {
    margin: 0 0 1rem 0;
    color: #333;
    font-size: 1.1rem;
    font-weight: 600;
  }

  .company-list {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-bottom: 1rem;
  }

  .company-item {
    padding: 0.5rem 1rem;
    border: 1px solid #333 !important;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.2s;
    background: white !important;
    color: #333 !important;
    text-align: center;
    font-family: inherit;
    font-size: 0.9rem;
    font-weight: 500;
    min-width: fit-content;
    text-transform: none;
    box-shadow: none !important;
    outline: none !important;
  }

  .company-item:focus {
    background: white !important;
    color: #333 !important;
    border: 1px solid #333 !important;
    box-shadow: none !important;
    outline: none !important;
  }

  .company-item:active {
    background: white !important;
    color: #333 !important;
    border: 1px solid #333 !important;
    box-shadow: none !important;
    outline: none !important;
  }

  .company-item:hover {
    background: #f5f5f5 !important;
    border-color: #000 !important;
  }

  .company-item.selected {
    background: #333 !important;
    border-color: #333 !important;
    color: white !important;
    font-weight: 600;
  }

  /* Email forms container */
  .email-forms-container {
    display: grid;
    grid-template-columns: 1fr;
    gap: 2rem;
  }

  /* Individual email form sections */
  .email-form-section {
    padding: 2rem;
    border: 1px solid #e9ecef;
    border-radius: 8px;
    background: white;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  }

  .form-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1.5rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid #e9ecef;
  }

  .form-header h4 {
    margin: 0;
    color: #333;
    font-size: 1.2rem;
  }

  .status-indicators {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .status-badge {
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    font-size: 0.75rem;
    font-weight: 600;
  }

  .status-badge.configured {
    background: #e3f2fd;
    color: #1976d2;
  }

  .status-badge.active {
    background: #28a745;
    color: white;
  }

  .status-badge.tokens {
    background: #fff3cd;
    color: #856404;
  }

  /* Form grid */
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 1.5rem;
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

  .input-base {
    width: 100%;
    padding: 0.75rem;
    border: 1px solid #ddd;
    border-radius: 4px;
      font-size: 1rem;
    transition: border-color 0.2s;
  }

  .input-base:focus {
    outline: none;
    border-color: #007bff;
    box-shadow: 0 0 0 2px rgba(0,123,255,0.25);
  }

  .input-base:disabled {
    background-color: #f8f9fa;
    color: #6c757d;
    cursor: not-allowed;
  }

  /* Form actions */
  .form-actions {
      display: flex;
    gap: 1rem;
    justify-content: flex-start;
    align-items: center;
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid #e9ecef;
  }

  /* Button styling */
  .button {
    padding: 0.75rem 1.5rem;
    border: none;
      border-radius: 4px;
    font-size: 1rem;
    font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
    text-decoration: none;
    display: inline-block;
  }

  .button {
    background-color: #007bff;
    color: white;
  }

  .button:hover {
    background-color: #0056b3;
  }

  .button.secondary {
    background-color: #6c757d;
    color: white;
  }

  .button.secondary:hover {
    background-color: #545b62;
  }

  .button.oauth {
    background-color: #28a745;
    color: white;
  }

  .button.oauth:hover {
    background-color: #1e7e34;
  }

  .button.test-email {
    background-color: #17a2b8;
    color: white;
  }

  .button.test-email:hover {
    background-color: #138496;
  }


  .button.small {
    padding: 0.5rem 1rem;
    font-size: 0.875rem;
  }

  /* Test email section */
  .test-email-section {
    padding: 2rem;
    border: 1px solid #e9ecef;
      border-radius: 8px;
    background: #f8f9fa;
    text-align: center;
  }

  .test-email-section h4 {
      margin: 0 0 1rem 0;
      color: #333;
    font-size: 1.2rem;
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

  /* Responsive design */
  @media (max-width: 768px) {
    .email-config-container {
      padding: 0 1rem;
    }
    
    .email-form-section {
      padding: 1rem;
    }
    
    .form-grid {
      grid-template-columns: 1fr;
    }
    
    .form-header {
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    
    .status-indicators {
      align-self: flex-start;
    }
    }
  </style>

