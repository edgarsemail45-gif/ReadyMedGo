<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';


  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
  let accessCode = '';

  // For fallback company access login:
  let first_name = '';
  let last_name = '';
  let email = '';
  let role = '';
  let site = '';
  let site_search = '';
  let site_suggestions: string[] = [];
  let company_id: number | null = null;
  let date_of_birth = '';
  let showFallbackFields = false;
  let shake = false;
  let showErrorDialog = false;
  let errorMessage = '';
  let isFormSubmitting = false;
  let hasBeenRedirected = false;
  let accessCodeProcessed = false;


  function triggerShake() {
    shake = true;
    setTimeout(() => (shake = false), 600); // match 0.6s animation
  }

  // Site field functions for dependent dropdown
  async function fetchSiteSuggestions() {
    console.log('🔍 fetchSiteSuggestions called with company_id:', company_id);
    if (!company_id) {
      console.log('❌ No company_id, returning early');
      return;
    }

    const raw = site_search?.trim() || '';
    if (raw.length < 1) {
      site_suggestions = [];
      return;
    }

    try {
      // Get sites for this company
      console.log('🔍 Fetching sites for company_id:', company_id);
      const sitesRes = await fetch(`${BASE_URL}/api/sites?company_id=${company_id}`);
      const sitesData = await sitesRes.json();
      console.log('🔍 Sites API response:', sitesData);

      const matches = sitesData
        .filter((s: any) => s.name.toLowerCase().includes(raw.toLowerCase()))
        .map((s: any) => s.name);
      
      console.log('🔍 Filtered matches:', matches);
      site_suggestions = matches;
    } catch (err) {
      console.error('Site lookup failed:', err);
      site_suggestions = [];
    }
  }

  function selectSite(name: string) {
    console.log('🔍 selectSite called with:', name);
    site = name;
    site_search = name;
    site_suggestions = [];
    console.log('🔍 After selection - site:', site, 'site_search:', site_search);
  } 




  async function loginWithFallback() {
    // Prevent multiple submissions or if already redirected
    if (isFormSubmitting || hasBeenRedirected) {
      console.log('⚠️ Form submission already in progress or redirected, ignoring duplicate call');
      return;
    }

    // Validate required fields (site and role are optional)
    if (!first_name.trim() || !last_name.trim() || !email.trim() || !date_of_birth) {
      errorMessage = 'Please fill in all required fields (First Name, Last Name, Email, and Date of Birth)';
      showErrorDialog = true;
      return;
    }

    // Set flag immediately to prevent race conditions
    isFormSubmitting = true;

    try {
      const response = await fetch(`${BASE_URL}/api/accessCodeLogin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessCode,
          first_name,
          last_name,
          email,
          role,
          site,
          date_of_birth
        })
      });

      const data = await response.json();
      if (!response.ok) {
        errorMessage = data.error || 'Access code invalid';
        showErrorDialog = true;
        return;
      }

              // Store the token and company info for after consent, then redirect to consent
      sessionStorage.setItem('pendingWorkerToken', data.token);
      if (data.company_id) {
        sessionStorage.setItem('pendingCompanyId', data.company_id);
        sessionStorage.setItem('pendingCompanyName', data.company_name);
      }
      hasBeenRedirected = true;
      window.location.href = '/consent';
    } catch (err) {
      console.error('Access code login failed', err);
      errorMessage = 'An unexpected error occurred. Please try again.';
      showErrorDialog = true;
    } finally {
      isFormSubmitting = false;
    }
  }

  async function loginWithAccessCode() {
    if (!accessCode.trim()) {
      errorMessage = 'Please enter an access code';
      showErrorDialog = true;
      return;
    }

    // Prevent processing the same access code multiple times
    if (accessCodeProcessed) {
      console.log('⚠️ Access code already processed, ignoring duplicate call');
      return;
    }

    // Set flag immediately to prevent race conditions
    accessCodeProcessed = true;
    showFallbackFields = false; // Reset each time

    // Step 1: Try reusable client access code first (company-wide codes)
    try {
      const clientCheck = await fetch(`${BASE_URL}/api/checkClientCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: accessCode.trim() })
      });

      if (clientCheck.ok) {
        // Get company data to set company_id for site field
        const clientData = await clientCheck.json();
        company_id = clientData.company_id;
        console.log('🔍 Company ID set to:', company_id);
        console.log('🔍 Client data:', clientData);

        // For company access codes, show the form fields for user details
        // Don't try to create worker yet - wait for user to fill out details
        console.log('✅ Company access code valid - showing form fields');
        accessCodeProcessed = true;
        showFallbackFields = true;
        return;
      }
    } catch (err) {
      console.error('Client code validation failed', err);
    }

    // Step 2: Try worker access code (single-use codes) if not a company code
    try {
      console.log('🔍 Attempting worker login with code:', accessCode.trim());
      const response = await fetch(`${BASE_URL}/api/workerLoginByCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: accessCode.trim() })
      });

      console.log('📡 Worker login response status:', response.status);
      console.log('📡 Worker login response ok:', response.ok);

      if (response.ok) {
        const worker = await response.json();
        console.log('✅ Worker login successful:', worker);
        console.log('💾 Storing pendingWorkerToken:', worker.token);
        // Store the worker token for after consent, then redirect to consent
        sessionStorage.setItem('pendingWorkerToken', worker.token);
        console.log('🚀 Redirecting to consent page');
        window.location.href = '/consent';
        return;
      } else {
        const errorData = await response.json().catch(() => ({}));
        console.log('❌ Worker login failed:', errorData);
      }
    } catch (err) {
      console.error('Worker login failed', err);
    }

    // If we get here, neither company code nor worker code worked
    triggerShake();
    errorMessage = 'Invalid access code. Please try again.';
    showErrorDialog = true;
  }


  function loginAsPortal() {
    window.location.href = '/login';
  }

  function goToWhoAreWe() {
    window.location.href = '/who-are-we';
  }

  function goToContactUs() {
    window.location.href = '/contact-us';
  }

  function goToTool() {
    window.location.href = '/consent';
  }

  onMount(() => {
    // Reset the flags when page loads
    hasBeenRedirected = false;
    accessCodeProcessed = false;
    isFormSubmitting = false;
    
    // Also reset if user navigates back to this page
    window.addEventListener('pageshow', () => {
      hasBeenRedirected = false;
      accessCodeProcessed = false;
      isFormSubmitting = false;
    });
  });
</script>

<!-- Top Bar -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={goToWhoAreWe}>Who Are We?</button>
  </div>

  <div class="logo">
    <img src="/logo.svg" alt="ReadyMedGo" class="logo-image" />
  </div>

  <div class="top-bar-right">
    <button class="button" on:click={goToContactUs}>Contact Us</button>
  </div>
</div>


  <!-- Login and Access Code -->
  <div class="container">
  <div class="card-wrapper">
    <div class="card login-card {shake ? 'shake' : ''}">
      {#if !showFallbackFields}
      <button class="button" on:click={loginAsPortal}>
        Portal Login
      </button>
      <hr class="divider" />

      <input
        class="input-base access-input typo-body"
        type="text"
        bind:value={accessCode}
        placeholder="Enter Access Code"
      />

      <button class="button" on:click={loginWithAccessCode} disabled={accessCodeProcessed}>
        {accessCodeProcessed ? 'Processing...' : 'Submit Access Code'}
      </button>
      {/if}
      
  {#if showFallbackFields && !hasBeenRedirected}
    <form class="fallback-fields" transition:fade on:submit|preventDefault={loginWithFallback}>
      <h2 class="typo-subtitle">Enter Details</h2>
      
      <div class="form-grid">
        <div class="form-column">
          <label for="first-name-input" class="input-label">First Name</label>
          <input
            id="first-name-input"
            class="input-base access-input typo-body"
            bind:value={first_name}
            required
          />
          
          <label for="last-name-input" class="input-label">Last Name</label>
          <input
            id="last-name-input"
            class="input-base access-input typo-body"
            bind:value={last_name}
            required
          />
          
          <label for="email-input" class="input-label">Email</label>
          <input
            id="email-input"
            class="input-base access-input typo-body"
            bind:value={email}
            type="email"
            required
          />
          
          <label for="role-input" class="input-label">Role</label>
          <input
            id="role-input"
            class="input-base access-input typo-body"
            bind:value={role}
            placeholder="Optional"
          />
        </div>
        
        <div class="form-column">
          <label for="site-input" class="input-label site-optional">Site</label>
          <div class="site-edit-container">
            <input
              id="site-input"
              class="input-base access-input typo-body"
              placeholder="Type to search sites (optional)"
              bind:value={site_search}
              on:input={(e) => {
                const target = e.target as HTMLInputElement;
                console.log('🔍 Site input changed to:', target.value);
                site = e.target.value; // Update site value as user types
                fetchSiteSuggestions();
              }}
              on:focus={fetchSiteSuggestions}
            />
            {#if site_suggestions.length > 0}
              <div class="suggestions">
                {#each site_suggestions as suggestion}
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
          </div>

          <label for="dob-input" class="input-label">Date of Birth</label>
          <input
            id="dob-input"
            class="input-base access-input typo-body"
            type="date"
            bind:value={date_of_birth}
            required
          />
        </div>
      </div>

      <div class="form-buttons">
        <button type="submit" class="button" disabled={isFormSubmitting}>
          {isFormSubmitting ? 'Processing...' : 'Access Tool'}
        </button>

        <button type="button" class="button cancel-button" on:click={() => {
          showFallbackFields = false;
          accessCodeProcessed = false; // Reset processing state
          // Reset form fields when closing
          first_name = '';
          last_name = '';
          email = '';
          role = '';
          site = '';
          site_search = '';
          site_suggestions = [];
          date_of_birth = '';
        }}>
          Cancel
        </button>
      </div>
    </form>
  {:else if showFallbackFields && hasBeenRedirected}
    <div class="fallback-fields" transition:fade>
      <div class="redirecting-message">
        <h2 class="typo-subtitle">Redirecting...</h2>
        <p class="typo-body">Please wait while we redirect you to the consent page.</p>
      </div>
    </div>
  {/if}



  </div>
</div>
</div>

<!-- Error Dialog -->
{#if showErrorDialog}
  <div class="modal-backdrop" on:click={() => showErrorDialog = false} in:fade out:fade>
    <div class="modal-window error-modal" on:click|stopPropagation in:fly={{ y: -50, duration: 200 }} out:fly={{ y: -50, duration: 200 }}>
      <div class="modal-content">
        <p class="typo-body">{errorMessage}</p>
      </div>
      <div class="modal-buttons error-buttons">
        <button class="button" on:click={() => showErrorDialog = false}>OK</button>
      </div>
    </div>
  </div>
{/if}




<style>
  /* Site dropdown styling */
  .site-edit-container {
    position: relative;
  }

  .suggestions {
    background: white;
    border: 1px solid #ccc;
    margin-top: 4px;
    max-height: 150px;
    overflow-y: auto;
    padding: 0;
    list-style: none;
    width: 100%;
    box-sizing: border-box;
    position: absolute;
    top: 100%;
    left: 0;
    z-index: 1000;
    border-radius: 4px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .suggestion-item {
    background: none;
    border: none;
    padding: 8px;
    cursor: pointer;
    width: 100%;
    text-align: left;
    font-family: inherit;
    font-size: 0.9rem;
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

  .redirecting-message {
    text-align: center;
    padding: 2rem;
  }

  .redirecting-message h2 {
    color: #007bff;
    margin-bottom: 1rem;
  }

  /* Mobile Responsiveness */
  @media (max-width: 768px) {
    .top-bar {
      padding: 0.5rem 0.75rem;
      flex-direction: column;
      gap: 0.75rem;
      height: auto;
      min-height: 80px;
    }

    .top-bar-left,
    .top-bar-right {
      width: 100%;
      justify-content: center;
      gap: 0.5rem;
    }

    .top-bar .button {
      font-size: 0.9rem;
      padding: 0.5rem 1rem;
      min-width: auto;
      flex: 1;
      max-width: 200px;
    }

    .logo {
      font-size: 1.5rem;
      order: -1;
      margin-bottom: 0.5rem;
    }

    .container {
      padding: 0.75rem;
      min-height: calc(100vh - 180px);
      padding-bottom: 8rem;
      overflow-y: auto;
    }

    .card-wrapper {
      height: auto;
      min-height: auto;
      padding: 0.75rem 0;
    }

    .login-card {
      padding: 1.5rem;
      width: 100%;
      max-width: 100%;
      margin: 0;
      max-height: calc(100vh - 250px);
      overflow-y: auto;
    }

    .login-card .button {
      width: 100%;
      max-width: 300px;
      padding: 1rem 1.5rem;
      font-size: 1.1rem;
      margin: 1rem auto;
      display: block;
      min-height: 50px;
    }

    .divider {
      margin: 2rem auto;
      width: 80%;
    }

    .access-input {
      width: 100%;
      max-width: 300px;
      font-size: 16px;
      padding: 0.875rem;
      margin: 1.25rem auto;
      display: block;
    }

      .fallback-fields {
    width: 100%;
    padding: 0;
  }

  /* Form grid for two-column layout */
  .form-grid {
    display: flex;
    gap: 1.5rem;
    margin-bottom: 1.5rem;
  }
  
  .form-column {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2rem;
  }

  .form-buttons {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: center;
    margin-top: 1rem;
  }

    .fallback-fields h2 {
      font-size: 1.1rem;
      margin-bottom: 1rem;
      text-align: center;
    }

    .fallback-fields .input-label {
      display: block;
      text-align: left;
      margin-bottom: 0.25rem;
      font-weight: 500;
      font-size: 0.85rem;
    }

    .fallback-fields {
      padding: 1rem 0.5rem;
    }

    .fallback-fields input,
    .fallback-fields select {
      width: 100%;
      max-width: 100%;
      margin-bottom: 0;
      font-size: 16px;
      padding: 0.5rem;
      border-radius: 6px;
    }

    /* Mobile: Stack columns vertically */
    .form-grid {
      flex-direction: column;
      gap: 0.25rem;
    }
    
    .form-column {
      gap: 0.5rem;
    }

    .site-edit-container {
      width: 100%;
    }

    .suggestions {
      max-height: 120px;
      border-radius: 6px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }

    .suggestion-item {
      padding: 0.75rem;
      font-size: 0.95rem;
      min-height: 44px;
      display: flex;
      align-items: center;
    }

    .fallback-fields .button {
      width: 100%;
      max-width: 100%;
      padding: 1.25rem 1.5rem;
      font-size: 1.15rem;
      margin: 0.75rem 0;
      border-radius: 8px;
      min-height: 60px;
      font-weight: 600;
    }

    .cancel-button {
      background: var(--color-secondary, #6c757d);
      margin-top: 0.5rem;
    }

    .redirecting-message {
      padding: 1.5rem;
    }

    .redirecting-message h2 {
      font-size: 1.25rem;
      margin-bottom: 1rem;
    }

    .modal-window {
      margin: 1rem;
      width: calc(100% - 2rem);
      max-width: none;
      padding: 1.5rem;
    }

    .modal-buttons .button {
      width: 100%;
      max-width: none;
      padding: 0.75rem 1rem;
      font-size: 1rem;
    }
  }

  @media (max-width: 480px) {
    .top-bar {
      padding: 0.5rem 0.5rem;
      gap: 0.5rem;
    }

    .top-bar .button {
      font-size: 0.85rem;
      padding: 0.5rem 0.75rem;
      max-width: 150px;
    }

    .logo {
      font-size: 1.25rem;
      margin-bottom: 0.25rem;
    }

    .container {
      padding: 0.5rem;
      padding-bottom: 8rem;
      overflow-y: auto;
    }

    .card-wrapper {
      padding: 0.5rem 0;
    }

    .login-card {
      padding: 1rem;
      max-height: calc(100vh - 250px);
      overflow-y: auto;
    }

    .login-card .button {
      padding: 1rem 1.25rem;
      font-size: 1.05rem;
      max-width: 280px;
      min-height: 50px;
      margin: 1rem auto;
    }

    .access-input {
      padding: 0.875rem;
      max-width: 280px;
      margin: 1.25rem auto;
    }
    
    .divider {
      margin: 2rem auto;
    }

    .fallback-fields h2 {
      font-size: 1rem;
      margin-bottom: 0.75rem;
    }

    .fallback-fields .input-label {
      font-size: 0.8rem;
      margin-bottom: 0.2rem;
    }

    .fallback-fields input,
    .fallback-fields select {
      padding: 0.5rem;
      font-size: 16px;
      margin-bottom: 0;
    }

    .suggestion-item {
      padding: 0.75rem;
      font-size: 0.9rem;
    }

    .fallback-fields .button {
      padding: 1.25rem 1.5rem;
      font-size: 1.1rem;
      margin: 0.75rem 0;
      min-height: 58px;
      font-weight: 600;
    }
    
    .form-column {
      gap: 0.4rem;
    }
    
    .form-grid {
      gap: 0.2rem;
    }

    .redirecting-message {
      padding: 1rem;
    }

    .redirecting-message h2 {
      font-size: 1.1rem;
    }

    .modal-window {
      margin: 0.5rem;
      width: calc(100% - 1rem);
      padding: 1rem;
    }
  }
</style>



