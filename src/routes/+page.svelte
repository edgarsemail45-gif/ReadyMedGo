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

    // Validate required fields
    if (!first_name.trim() || !last_name.trim() || !email.trim() || !role.trim() || !site.trim() || !date_of_birth) {
      errorMessage = 'Please fill in all required fields (First Name, Last Name, Email, Role, Site, and Date of Birth)';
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
      sessionStorage.setItem('pendingReferralToken', data.token);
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
        // Don't try to create referral yet - wait for user to fill out details
        console.log('✅ Company access code valid - showing form fields');
        accessCodeProcessed = true;
        showFallbackFields = true;
        return;
      }
    } catch (err) {
      console.error('Client code validation failed', err);
    }

    // Step 2: Try referral access code (single-use codes) if not a company code
    try {
      console.log('🔍 Attempting referral login with code:', accessCode.trim());
      const response = await fetch(`${BASE_URL}/api/referralLoginByCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: accessCode.trim() })
      });

      console.log('📡 Referral login response status:', response.status);
      console.log('📡 Referral login response ok:', response.ok);

      if (response.ok) {
        const referral = await response.json();
        console.log('✅ Referral login successful:', referral);
        console.log('💾 Storing pendingReferralToken:', referral.token);
        // Store the referral token for after consent, then redirect to consent
        sessionStorage.setItem('pendingReferralToken', referral.token);
        console.log('🚀 Redirecting to consent page');
        window.location.href = '/consent';
        return;
      } else {
        const errorData = await response.json().catch(() => ({}));
        console.log('❌ Referral login failed:', errorData);
      }
    } catch (err) {
      console.error('Referral login failed', err);
    }

    // If we get here, neither company code nor referral code worked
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
    <span>Ready</span>Med<span>Go</span>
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
        required
      />

      <label for="site-input" class="input-label">Site</label>
      <div class="site-edit-container">
        <input
          id="site-input"
          class="input-base access-input typo-body"
          placeholder="Type to search sites"
          bind:value={site_search}
          on:input={(e) => {
            const target = e.target as HTMLInputElement;
            console.log('🔍 Site input changed to:', target.value);
            fetchSiteSuggestions();
          }}
          on:focus={fetchSiteSuggestions}
          required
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

      <label for="dob-input" class="input-label">Date of Birth *</label>
      <input
        id="dob-input"
        class="input-base access-input typo-body"
        type="date"
        bind:value={date_of_birth}
        required
      />

      <button type="submit" class="button" disabled={isFormSubmitting}>
        {isFormSubmitting ? 'Processing...' : 'Access Tool'}
      </button>

      <button type="button" class="button cancel-button" on:click={() => {
        showFallbackFields = false;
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
</style>



