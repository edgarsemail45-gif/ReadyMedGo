<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';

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
  let emailReferral = false;

  let isAdmin = false;
  let clientName = '';
  let clientSearch = '';
  let clientSuggestions: string[] = [];
  let userCompany = '';
  let userCategory = '';
  
  // Referrer selection variables
  let selectedReferrerId = '';
  let referrerOptions: any[] = [];
  let showReferrerField = false;
  
  // Company access code flow variables
  let companyAccessCodeMode = false;
  let companyAccessCodeCompanyId: string | null = null;
  let companyAccessCodeCompanyName: string | null = null;

  // Modal state
  let showAlertModal = false;
  let alertMessage = '';
  
  // Loading state
  let isCreatingReferral = false;

  // Dummy fallback if not imported elsewhere
  function getDashboardLink(): string {
    return '/dashboard';
  }

  // Show alert modal
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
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
        
        // Determine if referrer field should be shown
        showReferrerField = (userCategory === 'admin' || userCategory === 'provider') && !companyAccessCodeMode;
        
        // Load referrer options if needed
        if (showReferrerField) {
          await loadReferrerOptions();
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
  async function loadReferrerOptions() {
    try {
      const res = await fetch(`${BASE_URL}/api/referrers`, { credentials: 'include' });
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

  function selectClient(name: string) {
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
    }
  }

  async function fetchSiteSuggestions() {
    siteWasChosenFromSuggestions = false;
    const raw = siteSearch.trim();
    if (raw.length < 1) {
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

          const matches = sitesData
            .filter((s: any) => s.name.toLowerCase().includes(raw.toLowerCase()))
            .map((s: any) => s.name);

          // Non-admin users and company access code users can only select from existing sites
          siteSuggestions = [...matches];
          
          return;
        }

      if (!companyId && isAdmin && userCompany) {
        // For provider admins, get sites for their linked companies

        const sitesRes = await fetch(`${BASE_URL}/api/sites`, { credentials: 'include' });
        const sitesData = await sitesRes.json();


        const matches = sitesData
          .filter((s: any) => s.name.toLowerCase().includes(raw.toLowerCase()))
          .map((s: any) => s.name);


        
        // Provider admins can create sites
        const createOption = `+ Create Site`;
        siteSuggestions = [...matches, createOption];

        return;
      }

      if (companyId) {
        // Get sites for specific company
        const sitesRes = await fetch(`${BASE_URL}/api/sites?company_id=${companyId}`, { credentials: 'include' });
        const sitesData = await sitesRes.json();

        const matches = sitesData
          .filter((s: any) => s.name.toLowerCase().includes(raw.toLowerCase()))
          .map((s: any) => s.name);

        // Only show "Create Site" option for admins
        if (isAdmin) {
          const createOption = `+ Create Site`;
          siteSuggestions = [...matches, createOption];
        } else {
          siteSuggestions = [...matches];
        }
      } else {
        siteSuggestions = [];
      }
    } catch (err) {
      console.error('Site lookup failed:', err);
      // Only show "Create Site" option for admins
      if (isAdmin) {
        siteSuggestions = [`+ Create Site`];
      } else {
        siteSuggestions = [];
      }
    }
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

  async function createReferral() {
    if (!email) {
      showAlert('Please enter an email.');
      return;
    }

    // Site field is now optional - no validation required

    // Set loading state
    isCreatingReferral = true;

    const payload: Record<string, any> = {
      firstName,
      lastName,
      email,
      role,
      site,
      dateOfBirth,
      emailReferral
    };

    if (isAdmin) {
      payload.clientName = clientName || clientSearch;
    }

    // Add referrer selection for non-client users
    if (showReferrerField && selectedReferrerId) {
      payload.referrerId = selectedReferrerId;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/createReferral`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      const resData = await res.json();

      if (!res.ok) {
        showAlert(resData?.error ?? 'Error creating referral');
        return;
      }

      showAlert(emailReferral ? 'Referral created and email sent.' : 'Referral created (no email sent).');
      window.location.href = getDashboardLink();
    } catch (err) {
      console.error('Error creating referral:', err);
      showAlert('A server error occurred while creating referral.');
    } finally {
      // Reset loading state
      isCreatingReferral = false;
    }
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

<div class="form-screen referral-screen">
  <!-- Top Bar -->
<div class="top-bar">
  <!-- Left: Access Code -->
  <div class="top-bar-left">
      <button class="button" on:click={() => (window.location.href = getDashboardLink())}>
        ← Dashboard
      </button>
  </div>

  <!-- Center: Logo -->
  <div class="logo"><span>Ready</span>Med<span>Go</span></div>

  <!-- Right: Logout -->
  <div class="top-bar-right">
    <button class="button " on:click={handleLogout}>Log Out</button>
  </div>
</div>

  <div class="card form-card">
    <h2 class="typo-subtitle">Generate Referral</h2>

    <form on:submit|preventDefault={createReferral}>
      <div class="form-grid">
        <div class="form-column">
          <div class="form-group">
            <label class="typo-body input-label" for="firstName">First Name</label>
            <input id="firstName" class="input-base typo-body" bind:value={firstName} required />
          </div>

          <div class="form-group">
            <label class="typo-body input-label" for="role">Role</label>
            <input id="role" class="input-base typo-body" bind:value={role} />
          </div>

          <div class="form-group">
            <label class="typo-body input-label" for="email">Email</label>
            <input id="email" class="input-base typo-body" type="email" bind:value={email} required />
          </div>

          <div class="form-group">
            <label class="typo-body input-label" for="dateOfBirth">Date of Birth</label>
            <input id="dateOfBirth" class="input-base typo-body" type="date" bind:value={dateOfBirth} required />
          </div>
        </div>

        <div class="form-column">
          <div class="form-group">
            <label class="typo-body input-label" for="lastName">Last Name</label>
            <input id="lastName" class="input-base typo-body" bind:value={lastName} required />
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
              <input id="company" class="input-base typo-body" value={userCompany} readonly required />
            {/if}
          </div>

          {#if showReferrerField}
            <div class="form-group">
              <label class="typo-body input-label optional" for="referrer">Referrer</label>
              <select id="referrer" class="input-base typo-body" bind:value={selectedReferrerId}>
                <option value="">Select a referrer</option>
                {#each referrerOptions as referrer}
                  <option value={referrer.id}>
                    {referrer.first_name} {referrer.last_name} - {referrer.company_name}
                  </option>
                {/each}
              </select>
            </div>
          {/if}

          <div class="form-group">
            <label class="typo-body input-label optional" for="site">Site</label>
            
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
              <!-- Normal mode: Show searchable input -->
              <div class="site-input-wrapper">
                <input 
                  id="site"
                  class="input-base typo-body"
                  placeholder={isAdmin && !companyAccessCodeMode ? "Type to search or create site" : "Type to search existing sites"}
                  bind:value={siteSearch}
                  on:input={fetchSiteSuggestions}
                  on:focus={fetchSiteSuggestions}
                  disabled={!!site}
                />
                {#if site}
                  <button 
                    type="button"
                    class="remove-site-btn" 
                    on:click={() => { site = ''; siteSearch = ''; selectedSiteId = null; siteWasChosenFromSuggestions = false; }}
                    title="Remove selected site"
                    aria-label="Remove selected site"
                  >
                    ×
                  </button>
                {/if}
              </div>
              
              {#if siteSuggestions.length > 0}
                <div class="suggestions" use:clickOutside={() => siteSuggestions = []}>
                  {#each siteSuggestions as suggestion}
                    <div 
                      class="suggestion-item typo-body" 
                      on:click={() => selectSite(suggestion)}
                      on:keydown={(e) => e.key === 'Enter' && selectSite(suggestion)}
                      tabindex="0"
                      role="button"
                    >
                      {suggestion}
                    </div>
                  {/each}
                </div>
              {/if}
            {/if}
          </div>
        </div>
      </div>

      <div class="form-group">
        <div class="checkbox-field">
          <label class="checkbox-label" for="emailReferral">
            <input id="emailReferral" type="checkbox" bind:checked={emailReferral} />
            <span class="checkbox-text">Email tool to referral</span>
          </label>
        </div>
      </div>


      <button 
        class="button small typo-button center-button" 
        type="submit" 
        disabled={isCreatingReferral}
        class:loading={isCreatingReferral}
      >
        {#if isCreatingReferral}
          Creating Referral...
        {:else}
          Create Referral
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

<style>
  .company-input-wrapper {
    position: relative;
  }



  .remove-company-btn,
  .remove-site-btn {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    background: none;
    border: none;
    cursor: pointer;
    font-size: 16px;
    color: #666;
    z-index: 1;
    padding: 0;
    margin: 0;
    width: 20px;
    height: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .remove-company-btn:hover,
  .remove-site-btn:hover {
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

  .form-card input {
    padding: 0.4rem 0.55rem;
    font-size: 0.8rem;
  }

  .typo-body {
    font-size: 0.8rem;
  }

  .form-group {
    margin-bottom: 5px;
  }

  /* Two-column layout for referral form */
  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.5rem;
    margin-bottom: 1.5rem;
  }

  .form-column {
    display: flex;
    flex-direction: column;
  }

  .form-column .form-group {
    margin-bottom: 1rem;
  }

  .form-column .form-group:last-child {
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
  margin-top: 0.5rem;
  display: flex;
  justify-content: center;
}

.checkbox-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.9rem;
  line-height: 1.4;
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
  font-size: 0.75rem;
  line-height: 1.4;
  text-align: center;
  max-width: 100%;
}

  /* Center the form between the fixed top bar and bottom bar */
  .form-screen.referral-screen {
    /* default top offset = 100px top bar */
    --top-offset: 100px;
    margin-top: var(--top-offset);
    min-height: calc(100vh - var(--top-offset) - 50px); /* 50px = bottom bar */
    display: grid;
    place-items: center;
    padding: 0 1rem; /* horizontal breathing room only */
    background: var(--color-white);
    box-sizing: border-box;
  }

  /* When the login user status bar is present, the top bar sits 21px lower */
  :global(body.has-status-bar) .form-screen.referral-screen {
    --top-offset: 121px; /* 100px top bar + 21px status bar */
  }

  /* Remove extra top margin so centering is precise */
  .form-screen.referral-screen .form-card {
    margin-top: 0;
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

</style>

