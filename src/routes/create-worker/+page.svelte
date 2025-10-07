<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  // Click outside action to close dropdowns
  function clickOutside(node: HTMLElement, callback: () => void) {
    const handleClick = (event: MouseEvent) => {
      if (!node.contains(event.target as Node)) {
        callback();
      }
    };

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        callback();
      }
    };

    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeydown, true);

    return {
      destroy() {
        document.removeEventListener('click', handleClick, true);
        document.removeEventListener('keydown', handleKeydown, true);
      }
    };
  }

  let firstName = '';
  let lastName = '';
  let email = '';
  let role = '';
  let site = '';
  let siteSearch = '';
  let siteSuggestions: string[] = [];
  let selectedSiteId: number | null = null;
  let siteWasChosenFromSuggestions = false;
  let dateOfBirth = '';
  let emailWorker = true;
  let smsWorker = false;
  let communicationMethod = 'email';
  let phoneNumber = '';

  let isAdmin = false;
  let clientName = '';
  let clientSearch = '';
  let clientSuggestions: string[] = [];
  let userCompany = '';
  let userCategory = '';
  
  // Referrer selection variables
  let selectedReferrerId = '';
  let selectedReferrerName = '';
  let referrerOptions: any[] = [];
  let showReferrerField = false;
  
  // Company access code flow variables
  let companyAccessCodeMode = false;
  let companyAccessCodeCompanyId: string | null = null;
  let companyAccessCodeCompanyName: string | null = null;

  // Modal state
  let showAlertModal = false;
  let showConfirmModal = false;
  let alertMessage = '';
  let confirmMessage = '';
  let confirmCallback: (() => void) | null = null;
  
  // Loading state
  let isCreatingWorker = false;

  // Dummy fallback if not imported elsewhere
  function getDashboardLink(): string {
    return '/dashboard';
  }

  // Show alert modal
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  // Show confirm modal
  function showConfirm(message: string, callback: () => void) {
    confirmMessage = message;
    confirmCallback = callback;
    showConfirmModal = true;
  }

  // Fetch current user info
    onMount(async () => {
      try {
        // Check if we're in company access code mode
        const companyId = sessionStorage.getItem('companyId');
        const companyName = sessionStorage.getItem('companyName');
        
        if (companyId && companyName) {
          // We're in company access code mode
          companyAccessCodeMode = true;
          companyAccessCodeCompanyId = companyId;
          companyAccessCodeCompanyName = companyName;
          clientName = companyName;
          userCompany = companyName;
          
          // Clear the session storage
          sessionStorage.removeItem('companyId');
          sessionStorage.removeItem('companyName');
          
          // Pre-populate site suggestions for this company
          await fetchCompanySites();
          
          return; // Skip normal user lookup
        }
        
        const res = await fetch(`${BASE_URL}/api/me`, { credentials: 'include' });
        if (!res.ok) {
          showAlert('Failed to fetch user info. Please refresh the page.');
          return;
        }
        const data = await res.json();

        isAdmin = data?.is_admin ?? false;
        userCompany = data?.company ?? '';
        userCategory = data?.category ?? '';
        
        // Always show referrer field, but pre-select for referrers
        showReferrerField = !companyAccessCodeMode;
        
        // Load referrer options if needed
        if (showReferrerField) {
          await loadReferrerOptions();
          
          // Pre-select referrer for referrer users
          if (userCategory === 'referrer' && data?.id) {
            selectedReferrerId = data.id.toString();
            selectedReferrerName = `${data.first_name} ${data.last_name}`;
          }
        }

        if (!isAdmin) {
          // For non-admin users, set clientName from company field or company_id lookup
          if (userCompany) {
            clientName = userCompany;
          } else if (data?.company_id) {
            // Try to get company name from company_id
            try {
              const companyRes = await fetch(`${BASE_URL}/api/companies?query=${encodeURIComponent(data.company_id)}`, { credentials: 'include' });
              if (companyRes.ok) {
                const companyData = await companyRes.json();
                if (companyData && companyData.length > 0) {
                  clientName = companyData[0].company_name;
                }
              }
            } catch (err) {
              console.error('Error fetching company name from company_id:', err);
            }
          }
          
          if (!clientName) {
            // No company found for non-admin user
            console.error('No company found for non-admin user:', data);
          } else {
            // Load sites for the user's company
            await loadSitesForCompany();
          }
        }
      } catch (err) {
        console.error('Error fetching current user', err);
      }
    });

  // Fetch sites for company access code mode
  async function fetchCompanySites() {
    if (!companyAccessCodeCompanyId) return;
    
    try {
      const sitesRes = await fetch(`${BASE_URL}/api/sites?company_id=${companyAccessCodeCompanyId}`, { credentials: 'include' });
      const sitesData = await sitesRes.json();
      
      // Pre-populate site suggestions with all sites for this company
      siteSuggestions = sitesData.map((s: any) => s.name);
    } catch (err) {
      console.error('Error fetching company sites:', err);
      showAlert('Failed to load company sites. Please refresh the page.');
    }
  }

  // Load referrer options for non-client users
  async function loadReferrerOptions(companyName?: string) {
    try {
      let url = `${BASE_URL}/api/referrers`;
      if (companyName) {
        url += `?company=${encodeURIComponent(companyName)}`;
      }
      
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        console.error('Failed to fetch referrers');
        return;
      }
      const data = await res.json();
      referrerOptions = data;
    } catch (err) {
      console.error('Error fetching referrers:', err);
    }
  }

  // Client lookup
  async function fetchClientSuggestions() {
    if (clientSearch.length < 2) {
      clientSuggestions = [];
      return;
    }

    try {
      // Filter to only show client companies (not provider or platform companies)
      const res = await fetch(`${BASE_URL}/api/clients?category=client&query=${encodeURIComponent(clientSearch)}`, {
        credentials: 'include'
      });
      if (!res.ok) {
        showAlert('Client search failed. Please try again.');
        return;
      }
      const data = await res.json();
      const matches = Array.isArray(data)
        ? data.map((c: { company_name: string }) => c.company_name)
        : [];
      
      const createOption = `+ Create Company`;
      clientSuggestions = [...matches, createOption];
    } catch (err) {
      console.error('Client lookup failed:', err);
      clientSuggestions = [`+ Create Company`];
    }
  }

  async function selectClient(name: string) {
    if (name === '+ Create Company') {
      const raw = clientSearch.trim();
      window.location.href = `/create-company?name=${encodeURIComponent(raw)}&from=${encodeURIComponent(window.location.pathname)}`;
    } else {
      clientName = name;
      clientSearch = name; // Populate the input box
      clientSuggestions = [];
      // Clear site when company changes
      site = '';
      siteSearch = '';
      selectedSiteId = null;
      // Clear referrer selection when company changes
      selectedReferrerId = '';
      // Load sites and referrers for the selected company
      await loadSitesForCompany();
      await loadReferrerOptions(name);
    }
  }

  async function loadSitesForCompany() {
    if (!clientName) {
      siteSuggestions = [];
      return;
    }

    try {
      let companyId = null;
      
      if (companyAccessCodeMode && companyAccessCodeCompanyId) {
        // Company access code mode - use the stored company ID
        companyId = companyAccessCodeCompanyId;
      } else if (clientName && isAdmin) {
        // Admin user with company selected - get company ID from name
        const companyRes = await fetch(`${BASE_URL}/api/clients?category=client&query=${encodeURIComponent(clientName)}`, { credentials: 'include' });
        const companyData = await companyRes.json();
        companyId = companyData.find((c: any) => c.company_name === clientName)?.id;
      } else if (!isAdmin) {
        // Non-admin user - skip company ID lookup, API will filter by user's company_id
        companyId = null; // API will handle filtering
      }

      // For non-admin users or company access code users, always go to the simple path (API handles filtering)
      if (!isAdmin || companyAccessCodeMode) {
        const sitesRes = await fetch(`${BASE_URL}/api/sites`, { credentials: 'include' });
        const sitesData = await sitesRes.json();

        const siteNames = sitesData.map((s: any) => s.name);
        siteSuggestions = siteNames;
        return;
      }

      if (!companyId && isAdmin && userCompany) {
        // For provider admins, get sites for their linked companies
        const sitesRes = await fetch(`${BASE_URL}/api/sites`, { credentials: 'include' });
        const sitesData = await sitesRes.json();

        const siteNames = sitesData.map((s: any) => s.name);
        siteSuggestions = siteNames;
        return;
      }

      if (companyId) {
        // Get sites for specific company
        const sitesRes = await fetch(`${BASE_URL}/api/sites?company_id=${companyId}`, { credentials: 'include' });
        const sitesData = await sitesRes.json();

        const siteNames = sitesData.map((s: any) => s.name);
        siteSuggestions = siteNames;
      } else {
        siteSuggestions = [];
      }
    } catch (err) {
      console.error('Site lookup failed:', err);
      siteSuggestions = [];
    }
  }

  async function fetchSiteSuggestions() {
    // This function is no longer needed for the select dropdown
    // but keeping it for backward compatibility
    await loadSitesForCompany();
  }

  function selectSite(name: string) {
    if (name === '+ Create Site') {
      const raw = siteSearch.trim();
      // Redirect to admin page to create site (user can select company there)
      window.location.href = `/admin?createSite=${encodeURIComponent(raw)}&company=${encodeURIComponent(clientName)}`;
    } else {
      site = name;
      siteSearch = name; // Populate the input box
      siteSuggestions = [];
      siteWasChosenFromSuggestions = true;
    }
  }

  function updateCommunicationMethod() {
    if (emailWorker && smsWorker) {
      communicationMethod = 'both';
    } else if (emailWorker) {
      communicationMethod = 'email';
    } else if (smsWorker) {
      communicationMethod = 'sms';
    } else {
      communicationMethod = 'email'; // Default fallback
    }
  }

  function validatePhoneNumber(phone: string): boolean {
    if (!phone) return false;
    // Basic E.164 validation
    const e164Regex = /^\+[1-9]\d{1,14}$/;
    return e164Regex.test(phone);
  }

  function formatPhoneNumber(phone: string): string {
    if (!phone) return '';
    
    // Remove all non-digit characters
    const digits = phone.replace(/\D/g, '');
    
    // If it already starts with +, return as is if valid
    if (phone.startsWith('+')) {
      return validatePhoneNumber(phone) ? phone : '';
    }
    
    // Add US country code for 10-digit numbers
    if (digits.length === 10) {
      return `+1${digits}`;
    } else if (digits.length === 11 && digits.startsWith('1')) {
      return `+${digits}`;
    } else if (digits.length >= 10) {
      return `+${digits}`;
    }
    
    return '';
  }

  async function createWorker() {
    if (!email) {
      showConfirm('Validation Error', 'Please enter an email.', 'OK');
      return;
    }

    // Validate referrer if required
    if (showReferrerField && !selectedReferrerId) {
      showConfirm('Validation Error', 'Please select a referrer.', 'OK');
      return;
    }

    // Validate phone number if SMS is selected
    if (smsWorker || communicationMethod === 'sms' || communicationMethod === 'both') {
      if (!phoneNumber) {
        showConfirm('Validation Error', 'Please enter a phone number for SMS.', 'OK');
        return;
      }
      
      const formattedPhone = formatPhoneNumber(phoneNumber);
      if (!formattedPhone || !validatePhoneNumber(formattedPhone)) {
        showConfirm('Validation Error', 'Please enter a valid phone number (e.g., +1234567890).', 'OK');
        return;
      }
    }

    // Update communication method based on checkboxes
    updateCommunicationMethod();

    // Site field is now optional - no validation required

    // Set loading state
    isCreatingWorker = true;

    const payload: Record<string, any> = {
      firstName,
      lastName,
      email,
      phoneNumber: smsWorker || communicationMethod === 'sms' || communicationMethod === 'both' ? formatPhoneNumber(phoneNumber) : null,
      role,
      site,
      dateOfBirth,
      emailWorker: emailWorker,
      smsWorker: smsWorker,
      communicationMethod
    };

    if (isAdmin) {
      payload.clientName = clientName || clientSearch;
    }

    // Add referrer selection for non-client users
    if (showReferrerField && selectedReferrerId) {
      payload.referrerId = selectedReferrerId;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/createWorker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      const resData = await res.json();

      if (!res.ok) {
        // Handle duplicate worker check
        if (resData?.error === 'DUPLICATE_WORKER_FOUND') {
          const duplicateNames = resData.duplicates.map(d => `${d.name} (${d.email})`).join(', ');
          showConfirm(
            'Duplicate Worker Found',
            `A worker with the same name and date of birth already exists:\n\n${duplicateNames}\n\nAre you sure you want to create another worker with the same details?`,
            () => {
              // User confirmed, create worker anyway
              createWorkerIgnoreDuplicate();
            }
          );
          return;
        }
        
        showAlert(resData?.error ?? 'Error creating worker');
        return;
      }

      // Show appropriate success message based on communication method
      let successMessage = 'Worker created';
      if (resData.emailSent && resData.smsSent) {
        successMessage = 'Worker created and sent via email and SMS';
      } else if (resData.emailSent) {
        successMessage = 'Worker created and sent via email';
      } else if (resData.smsSent) {
        successMessage = 'Worker created and sent via SMS';
      } else if (emailWorker || smsWorker) {
        successMessage = 'Worker created (communication not sent - check configuration)';
      } else {
        successMessage = 'Worker created (no communication sent)';
      }
      showAlert(successMessage);
      window.location.href = getDashboardLink();
    } catch (err) {
      console.error('Error creating worker:', err);
      showAlert('A server error occurred while creating worker.');
    } finally {
    // Reset loading state
    isCreatingWorker = false;
  }
}

  async function createWorkerIgnoreDuplicate() {
    // Set loading state
    isCreatingWorker = true;

    const payload: Record<string, any> = {
      firstName,
      lastName,
      email,
      phoneNumber: smsWorker || communicationMethod === 'sms' || communicationMethod === 'both' ? formatPhoneNumber(phoneNumber) : null,
      role,
      site,
      dateOfBirth,
      emailWorker: emailWorker,
      smsWorker: smsWorker,
      communicationMethod,
      ignoreDuplicate: true // Flag to bypass duplicate check
    };

    if (isAdmin) {
      payload.clientName = clientName || clientSearch;
    }

    // Add referrer selection for non-client users
    if (showReferrerField && selectedReferrerId) {
      payload.referrerId = selectedReferrerId;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/createWorker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      const resData = await res.json();

      if (!res.ok) {
        showAlert(resData?.error ?? 'Error creating worker');
        return;
      }

      // Show appropriate success message based on communication method
      let successMessage = 'Worker created';
      if (resData.emailSent && resData.smsSent) {
        successMessage = 'Worker created and sent via email and SMS';
      } else if (resData.emailSent) {
        successMessage = 'Worker created and sent via email';
      } else if (resData.smsSent) {
        successMessage = 'Worker created and sent via SMS';
      } else if (emailWorker || smsWorker) {
        successMessage = 'Worker created (communication not sent - check configuration)';
      } else {
        successMessage = 'Worker created (no communication sent)';
      }
      showAlert(successMessage);
      window.location.href = getDashboardLink();
    } catch (err) {
      console.error('Error creating worker:', err);
      showAlert('A server error occurred while creating worker.');
    } finally {
      // Reset loading state
      isCreatingWorker = false;
    }
  }

</script>

<div class="form-screen worker-screen">
  <!-- Top Bar -->
<div class="top-bar">
  <!-- Left: Access Code -->
  <div class="top-bar-left">
      <button class="button" on:click={() => (window.location.href = getDashboardLink())}>
        ← Dashboard
      </button>
  </div>

  <!-- Center: Logo -->
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>

  <!-- Right: Profile -->
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

  <div class="card form-card">
    <h2 class="typo-subtitle">Create Worker</h2>

    <form on:submit|preventDefault={createWorker}>
      <div class="form-grid">
        <!-- Row 1: First Name, Last Name -->
        <div class="form-group">
          <label class="typo-body input-label" for="firstName">First Name</label>
          <input id="firstName" class="input-base typo-body" bind:value={firstName} required />
        </div>
        <div class="form-group">
          <label class="typo-body input-label" for="lastName">Last Name</label>
          <input id="lastName" class="input-base typo-body" bind:value={lastName} required />
        </div>

        <!-- Row 2: Role, Company -->
        <div class="form-group">
          <label class="typo-body input-label" for="role">Role</label>
          <input id="role" class="input-base typo-body" bind:value={role} />
        </div>
        <div class="form-group">
          <label class="typo-body input-label" for="company">Company</label>

          {#if isAdmin && !companyAccessCodeMode}
            <div class="company-input-wrapper">
              <input
                id="company"
                class="input-base typo-body"
                placeholder="Type to search or enter new"
                bind:value={clientSearch}
                on:input={fetchClientSuggestions}
                required
                disabled={!!clientName}
              />
              {#if clientName}
                          <button 
                type="button"
                class="remove-company-btn" 
                on:click={() => { clientName = ''; clientSearch = ''; }}
                title="Remove selected company"
                aria-label="Remove selected company"
              >
                ×
              </button>
              {/if}
            </div>
            
            {#if clientSuggestions.length > 0}
              <div class="suggestions" use:clickOutside={() => clientSuggestions = []}>
                {#each clientSuggestions as suggestion}
                  <div 
                    class="suggestion-item typo-body" 
                    on:click={() => selectClient(suggestion)}
                    on:keydown={(e) => e.key === 'Enter' && selectClient(suggestion)}
                    tabindex="0"
                    role="button"
                  >
                    {suggestion}
                  </div>
                {/each}
              </div>
            {/if}
          {:else}
            <div class="company-input-wrapper">
              <input id="company" class="input-base typo-body" value={userCompany} readonly required />
            </div>
          {/if}
        </div>

        <!-- Row 3: Email, Phone Number -->
        <div class="form-group">
          <label class="typo-body input-label" for="email">Email</label>
          <input id="email" class="input-base typo-body" type="email" bind:value={email} required />
        </div>
        <div class="form-group">
          <label class="typo-body input-label optional" for="phoneNumber">Phone Number</label>
          <input 
            id="phoneNumber" 
            class="input-base typo-body" 
            type="tel" 
            bind:value={phoneNumber} 
            placeholder="+1234567890"
            on:input={() => {
              // Auto-format phone number as user types
              const formatted = formatPhoneNumber(phoneNumber);
              if (formatted && formatted !== phoneNumber) {
                phoneNumber = formatted;
              }
            }}
          />
        </div>
        {#if showReferrerField}
          <div class="form-group">
            <label class="typo-body input-label" for="referrer">Referrer</label>
            {#if userCategory === 'referrer'}
              <input 
                id="referrer" 
                class="input-base typo-body" 
                type="text"
                bind:value={selectedReferrerName}
                readonly
                required
              />
            {:else}
              <select 
                id="referrer" 
                class="input-base typo-body" 
                bind:value={selectedReferrerId} 
                required
              >
                <option value="">Select a referrer</option>
                {#each referrerOptions as referrer}
                  <option value={referrer.id}>
                    {referrer.first_name} {referrer.last_name}
                  </option>
                {/each}
              </select>
            {/if}
          </div>
        {:else}
          <!-- Empty div to maintain grid layout when referrer field is not shown -->
          <div class="form-group"></div>
        {/if}

        <!-- Row 4: Date of Birth, Site -->
        <div class="form-group">
          <label class="typo-body input-label" for="dateOfBirth">Date of Birth</label>
          <input id="dateOfBirth" class="input-base typo-body" type="date" bind:value={dateOfBirth} required />
        </div>
        <div class="form-group">
          <label class="typo-body input-label optional" for="site">Site</label>
          <div class="site-field-container">
         
            
            {#if companyAccessCodeMode && siteSuggestions.length > 0}
              <!-- Company access code mode: Show dropdown of available sites -->
              <select 
                id="site"
                class="input-base typo-body"
                bind:value={site}
                on:change={() => (siteWasChosenFromSuggestions = true)}
              >
                <option value="">Select a site</option>
                {#each siteSuggestions as suggestion}
                  <option value={suggestion}>{suggestion}</option>
                {/each}
              </select>
            {:else}
              <!-- Normal mode: Show select dropdown -->
              <select 
                id="site"
                class="input-base typo-body site-select"
                bind:value={site}
                disabled={!clientName}
              >
                <option value="">Select a site</option>
                {#each siteSuggestions as suggestion}
                  <option value={suggestion}>{suggestion}</option>
                {/each}
              </select>
            {/if}
          </div>
        </div>
      </div>

      <div class="form-group">
        <div class="checkbox-field">
          <label class="checkbox-label" for="emailWorker">
            <input 
              id="emailWorker" 
              type="checkbox" 
              bind:checked={emailWorker}
              on:change={updateCommunicationMethod}
            />
            <span class="checkbox-text">Email tool to worker</span>
          </label>
        </div>
        <div class="checkbox-field">
          <label class="checkbox-label" for="smsWorker" style="opacity: 0.5; pointer-events: none;">
            <input 
              id="smsWorker" 
              type="checkbox" 
              bind:checked={smsWorker}
              on:change={updateCommunicationMethod}
              disabled
            />
            <span class="checkbox-text">SMS tool to worker</span>
          </label>
        </div>
      </div>


      <button 
        class="button small typo-button center-button" 
        type="submit" 
        disabled={isCreatingWorker}
        class:loading={isCreatingWorker}
      >
        {#if isCreatingWorker}
          Creating Worker...
        {:else}
          Create Worker
        {/if}
      </button>
    </form>
  </div>
</div>

<!-- Alert Modal -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="modal-header">
        <h3>Notification</h3>
      </div>
      <div class="modal-content">
        <p>{alertMessage}</p>
      </div>
      <div class="modal-footer">
        <button class="button small" on:click={() => showAlertModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<!-- Confirm Modal -->
{#if showConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="modal-header">
        <h3>Confirm Action</h3>
      </div>
      <div class="modal-content">
        <p>{confirmMessage}</p>
      </div>
      <div class="modal-footer">
        <button class="button small danger" on:click={() => { confirmCallback?.(); showConfirmModal = false; }}>Yes</button>
        <button class="button small" on:click={() => showConfirmModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .company-input-wrapper {
    position: relative;
    min-height: 40px; /* Ensure consistent height */
  }

  .site-field-container {
    position: relative;
    min-height: 40px; /* Reserve space for consistent layout */
  }

  .site-hint {
    position: absolute;
    top: 100%;
    left: 0;
    color: #666;
    margin-top: 0.25rem;
    font-size: 0.75rem;
    z-index: 1;
  }

  .site-select:disabled {
    background-color: #f5f5f5 !important;
    color: #666 !important;
  }



  .remove-company-btn {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-80%);
    background: none !important;
    border: none !important;
    cursor: pointer;
    font-size: 14px;
    color: #999;
    z-index: 1;
    padding: 0 !important;
    margin: 0 !important;
    width: auto;
    height: auto;
    line-height: 1;
    box-shadow: none !important;
    border-radius: 0 !important;
    font-family: inherit;
    font-weight: normal;
    text-decoration: none;
    display: inline;
  }

  .remove-company-btn:hover {
    color: #333;
  }

  .suggestions {
    background: white;
    border: 1px solid #ccc;
    margin-top: 4px;
    max-height: 150px;
    overflow-y: auto;
    padding: 0;
    list-style: none;
    z-index: 10;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  }

  .suggestion-item {
    padding: 8px;
    cursor: pointer;
    background: none;
    border: none;
    width: 100%;
    text-align: left;
    font-family: inherit;
    font-size: inherit;
    color: inherit;
    display: block;
  }

  .suggestion-item:hover {
    background: #eee;
  }

  .suggestion-item:focus {
    background: #eee;
    outline: 2px solid #007bff;
    outline-offset: -2px;
  }

  input[readonly] {
  background-color: #f6f6f6;
  color: #555;
}

  select[readonly] {
  background-color: #f6f6f6;
  color: #555;
}

  .form-card input {
    padding: 0.25rem 0.4rem;
    font-size: 0.75rem;
    height: 28px; /* Further reduced height for more compact form */
    box-sizing: border-box;
  }

  .form-card select {
    padding: 0.25rem 0.4rem;
    font-size: 0.75rem;
    height: 28px; /* Match input height */
    box-sizing: border-box;
  }

  .typo-body {
    font-size: 0.8rem;
  }

  .form-group {
    margin-bottom: 5px;
    min-height: 30px; /* Further reduced height for more compact form */
  }

  /* Two-column layout for worker form */
  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }

  .form-group {
    margin-bottom: 0.5rem;
  }

  .form-group:last-child {
    margin-bottom: 0;
  }

  /* Responsive: stack columns on smaller screens */
  @media (max-width: 768px) {
    .form-grid {
      grid-template-columns: 1fr;
      gap: 1rem;
    }
  }

  /* Ensure optional fields show as optional */
  .input-label.optional::after {
    content: " (optional)";
    color: #666;
    font-weight: normal;
  }



/* Checkbox field styling */
.checkbox-field {
  margin-top: 0.1rem;
  display: flex;
  justify-content: center;
}

.checkbox-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
  cursor: pointer;
  font-size: 0.8rem;
  line-height: 1.2;
  text-align: center;
  width: 100%;
}

.checkbox-label input[type="checkbox"] {
  margin: 0;
  margin-top: 0.125rem;
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  cursor: pointer;
  accent-color: #007bff;
}

.checkbox-text {
  color: #666;
  font-size: 0.65rem;
  line-height: 1.1;
  text-align: center;
  max-width: 100%;
}

  /* Center the form between the fixed top bar and bottom bar */
  .form-screen.worker-screen {
    /* default top offset = 100px top bar */
    --top-offset: 100px;
    margin-top: var(--top-offset);
    min-height: calc(100vh - var(--top-offset) - 120px); /* 120px = bottom bar + extra padding */
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 1rem 1rem 2rem 1rem; /* Extra bottom padding */
    background: var(--color-white);
    box-sizing: border-box;
    overflow-y: auto; /* Allow scrolling if needed */
  }

  /* When the login user status bar is present, the top bar sits 21px lower */
  :global(body.has-status-bar) .form-screen.worker-screen {
    --top-offset: 121px; /* 100px top bar + 21px status bar */
  }

  /* Remove extra top margin so centering is precise */
  .form-screen.worker-screen .form-card {
    margin-top: 0;
    padding: 1rem; /* Further reduced padding for more compact form */
    max-width: 550px; /* Slightly smaller max width */
    margin-bottom: 1rem; /* Add bottom margin for extra space */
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
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-window {
    max-width: 500px;
    width: 90%;
    max-height: 80vh;
    overflow-y: auto;
  }

  .modal-header {
    border-bottom: 1px solid #ddd;
    padding: 1rem;
    margin: -1rem -1rem 1rem -1rem;
  }

  .modal-header h3 {
    margin: 0;
    color: #333;
  }

  .modal-content {
    margin-bottom: 1rem;
  }

  .modal-content p {
    margin: 0;
    line-height: 1.5;
  }

  .modal-footer {
    border-top: 1px solid #ddd;
    padding: 1rem;
    margin: 1rem -1rem -1rem -1rem;
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  /* Loading button styles */
  .button.loading {
    background-color: #6c757d;
    cursor: not-allowed;
    opacity: 0.8;
  }

  .button.loading:hover {
    background-color: #6c757d;
  }

  .button:disabled {
    background-color: #6c757d;
    cursor: not-allowed;
    opacity: 0.8;
  }

  /* Compact button styling */
  .button.small {
    padding: 0.4rem 0.8rem;
    font-size: 0.75rem;
  }

</style>

