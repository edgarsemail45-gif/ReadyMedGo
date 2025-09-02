<script lang="ts">
  import BottomBar from '$lib/components/BottomBar.svelte';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { fade, fly } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let username = '';
  let password = '';
  let confirmPassword = '';
  let showPassword = false;

  let company = '';
  let companySearch = '';
  let companySuggestions: string[] = [];

  let role = '';
  let site = '';
  let siteSearch = '';
  let siteSuggestions: string[] = [];
  let selectedSiteId: number | null = null;
  let email = '';
  let dateOfBirth = '';
  let firstName = '';
  let lastName = '';
  let category = '';
  let categoryOptions: string[] = [];
  let selectedCompanyCategory = '';

  let twoFactorEnabled = false;
  let loginNotifications = false;
  let sendWelcomeEmail = false;
  let timezone = 'UTC';
  let isApprover = false;
  let notifyOfApprovals = false;

  let isProviderAdmin = false;
  let providerId = 0;

  // Alert modal state
  let showAlertModal = false;
  let alertMessage = '';

  onMount(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/me`, { credentials: 'include' });
      if (!res.ok) throw new Error('Not logged in');
      const user = await res.json();
      isProviderAdmin = user.category === 'provider' && user.is_admin;
              providerId = user.company_id;

      // Category options will be set based on company selection
      categoryOptions = [];
    } catch (err) {
      console.error('Auth error', err);
      showAlert('You must be logged in');
      window.location.href = '/login';
    }

    // Add click outside listener for dropdowns
    document.addEventListener('click', handleClickOutside);
  });

  function handleClickOutside(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.company-input-wrapper') && !target.closest('.site-input-wrapper')) {
      companySuggestions = [];
      siteSuggestions = [];
    }
  }

  async function fetchClientSuggestions() {
    const raw = companySearch.trim();
    console.log('fetchClientSuggestions called with:', raw);
    
    if (raw.length < 1) {
      companySuggestions = [];
      return;
    }

    try {
      const query = encodeURIComponent(raw);
      // Use the appropriate endpoint based on user permissions
      const url = isProviderAdmin
        ? `${BASE_URL}/api/clients?query=${query}&category=client`
        : `${BASE_URL}/api/clients?query=${query}`;

      const res = await fetch(url, { credentials: 'include' });
      const data = await res.json();
      console.log('Company API response:', data);

      const matches = Array.isArray(data)
        ? data.map((c: { company_name: string }) => c.company_name)
        : [];

      const createOption = `+ Create Company`;
      companySuggestions = [...matches, createOption];
      console.log('Final company suggestions:', companySuggestions);
    } catch (err) {
      console.error('Company lookup failed:', err);
      companySuggestions = [`+ Create Company`];
    }
  }

  async function fetchSiteSuggestions() {
    // Only allow site suggestions if a company is selected
    if (!company) {
      siteSuggestions = [];
      return;
    }

    const raw = siteSearch.trim();
    console.log('fetchSiteSuggestions called with:', raw);
    
    if (raw.length < 1) {
      siteSuggestions = [];
      return;
    }

    try {
      console.log('Getting sites for company:', company);
      const companyRes = await fetch(`${BASE_URL}/api/clients?query=${encodeURIComponent(company)}`, { credentials: 'include' });
      const companyData = await companyRes.json();
      const companyId = companyData.find((c: any) => c.company_name === company)?.id;

      if (!companyId) {
        console.log('Company ID not found');
        siteSuggestions = [];
        return;
      }

      const sitesRes = await fetch(`${BASE_URL}/api/sites?company_id=${companyId}`, { credentials: 'include' });
      const sitesData = await sitesRes.json();

      const matches = sitesData
        .filter((s: any) => s.name.toLowerCase().includes(raw.toLowerCase()))
        .map((s: any) => s.name);

      const createOption = `+ Create Site`;
      siteSuggestions = [...matches, createOption];
      console.log('Final site suggestions:', siteSuggestions);
    } catch (err) {
      console.error('Site lookup failed:', err);
      siteSuggestions = [`+ Create Site`];
    }
  }

  function selectSite(name: string) {
    if (name.startsWith('+ Create Site')) {
      const raw = siteSearch.trim();
      // Redirect to admin page to create site (user can select company there)
      window.location.href = `/admin?createSite=${encodeURIComponent(raw)}&company=${encodeURIComponent(company)}`;
    } else {
      site = name;
      siteSearch = name; // Populate the input box
      siteSuggestions = [];
    }
  }

  function selectCompany(name: string) {
    if (name.startsWith('+ Create Company')) {
      const raw = companySearch.trim();
      window.location.href = `/create-company?name=${encodeURIComponent(raw)}&from=${encodeURIComponent(window.location.pathname)}`;
    } else {
      company = name;
      companySearch = name; // Populate the input box
      companySuggestions = [];
      
      // Clear site-related data when company changes
      site = '';
      siteSearch = '';
      siteSuggestions = [];
      selectedSiteId = null;
      
      // Update category options based on company selection
      updateCategoryOptions(name);
    }
  }

  async function updateCategoryOptions(companyName: string) {
    try {
      // For now, let's use a simple mapping based on known companies
      // This is a temporary workaround until the server is restarted with the updated /api/clients endpoint
      // TODO: Once server is restarted, replace this with the proper API call to get company category
      const companyCategoryMap: { [key: string]: string } = {
        'Thiess': 'client',
        'ReadyMedGo': 'platform',
        'Resile': 'provider'
      };
      
      const companyCategory = companyCategoryMap[companyName];
      console.log('Company category for', companyName, ':', companyCategory);
      
      if (companyCategory) {
        selectedCompanyCategory = companyCategory;
        
        // Set category options based on company category
        switch (companyCategory) {
          case 'client':
            categoryOptions = ['referrer'];
            break;
          case 'provider':
            categoryOptions = ['admin', 'provider'];
            break;
          case 'platform':
            categoryOptions = ['admin'];
            break;
          default:
            categoryOptions = [];
        }
        
        // Reset category if current selection is not valid for this company
        if (category && !categoryOptions.includes(category)) {
          category = '';
        }
      } else {
        selectedCompanyCategory = '';
        categoryOptions = [];
        category = '';
      }
    } catch (err) {
      console.error('Error fetching company category:', err);
      selectedCompanyCategory = '';
      categoryOptions = [];
      category = '';
    }
  }

  async function createAccount() {
    // Validate required fields
    if (!firstName?.trim()) {
      showAlert('First name is required');
      return;
    }
    if (!lastName?.trim()) {
      showAlert('Last name is required');
      return;
    }
    if (!category?.trim()) {
      showAlert('Category is required');
      return;
    }
    if (!company?.trim()) {
      showAlert('Company is required');
      return;
    }
    if (!email?.trim()) {
      showAlert('Email is required');
      return;
    }
    if (!dateOfBirth) {
      showAlert('Date of birth is required');
      return;
    }
    if (!username?.trim()) {
      showAlert('Username is required');
      return;
    }
    if (!password?.trim()) {
      showAlert('Password is required');
      return;
    }
    if (!confirmPassword?.trim()) {
      showAlert('Confirm password is required');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      showAlert('Please enter a valid email address');
      return;
    }

    if (password !== confirmPassword) {
      showAlert('Passwords do not match.');
      return;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username,
          password,
          company,
          role,
          site,
          email,
          dateOfBirth,
          firstName,
          lastName,
          category,
          twoFactorEnabled,
          loginNotifications,
          sendWelcomeEmail,
          timezone,
          is_approver: isApprover,
          notify_of_approvals: notifyOfApprovals
        })
      });

      const data = await res.json();

      if (!res.ok) {
        showAlert(data.error || 'Error creating account');
        return;
      }

      showAlert('Account created successfully.');

      window.location.href = '/admin';
 

    } catch (err) {
      console.error('Error creating account:', err);
      alert('Server error creating account');
    }
  }

  function togglePasswordVisibility() {
    showPassword = !showPassword;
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

  function getAdminLink(): string {
    return '/admin';
  }

  // Alert function for consistent error messages
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

</script>


<div class="form-screen">
  <!-- Top Bar -->
  <div class="top-bar">
    <div class="top-bar-left">
      <button class="button small" on:click={() => (window.location.href = getAdminLink())}>
        ← Admin
      </button>
    </div>

    <div class="logo"><span>Ready</span>Med<span>Go</span></div>

    <div class="top-bar-right">
      <button class="button small" on:click={handleLogout}>Log Out</button>
    </div>
  </div>

  <!-- Spacer to ensure proper separation from top bar -->
  <div style="height: 4rem; background: transparent;"></div>

  <div class="card form-card compact-form" style="margin-top: 3rem !important;">
    <h2 class="typo-subtitle" style="margin-bottom: 1rem;">Create New User</h2>

    <form on:submit|preventDefault={createAccount}>
      <div class="form-row">
        <div class="form-group half-width">
          <label class="input-label">First Name</label>
          <input class="input-base typo-body" bind:value={firstName} required />
        </div>

        <div class="form-group half-width">
          <label class="input-label">Last Name</label>
          <input class="input-base typo-body" bind:value={lastName} required />
        </div>
      </div>

      <div class="form-group">
        <label class="input-label">Company</label>
        <div class="company-input-wrapper">
          <input 
            class="input-base typo-body"
            placeholder="Type to search or create"
            bind:value={companySearch}
            on:input={() => setTimeout(fetchClientSuggestions, 100)}
            on:focus={fetchClientSuggestions}
            required
          />
                      {#if company}
              <span 
                class="remove-company-btn" 
                on:click={() => { 
                  company = ''; 
                  companySearch = ''; 
                  // Clear site-related data when company is removed
                  site = '';
                  siteSearch = '';
                  siteSuggestions = [];
                  selectedSiteId = null;
                }}
                title="Remove selected company"
              >
                ×
              </span>
            {/if}

          {#if companySuggestions.length > 0}
            <div class="suggestions">
              {#each companySuggestions as suggestion}
                <div 
                  class="suggestion-item typo-body" 
                  on:click={() => selectCompany(suggestion)}
                  on:keydown={(e) => e.key === 'Enter' && selectCompany(suggestion)}
                  tabindex="0"
                  role="button"
                >
                  {suggestion}
                </div>
              {/each}
            </div>
          {/if}
        </div>
        <!-- Debug: {companySuggestions.length} suggestions -->
      </div>

      <div class="form-row">
        <div class="form-group half-width">
          <label class="input-label">Role</label>
          <input class="input-base typo-body" bind:value={role} />
        </div>

        <div class="form-group half-width">
          <label class="input-label">Category {#if !company}{/if}</label>
          <select class="input-base typo-body" bind:value={category} required disabled={!company}>
            <option value="" disabled selected>
              {#if !company}
                Select a company first
              {:else if categoryOptions.length === 0}
                No categories available
              {:else}
                Select a category
              {/if}
            </option>
            {#each categoryOptions as option}
              <option value={option}>{option}</option>
            {/each}
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="input-label site-optional">Site {#if !company}(requires company selection){/if}</label>
        <div class="site-input-wrapper">
          <input 
            class="input-base typo-body"
            placeholder={company ? "Type to search or create site" : "Select a company first"}
            bind:value={siteSearch}
            on:input={() => setTimeout(fetchSiteSuggestions, 100)}
            on:focus={company ? fetchSiteSuggestions : undefined}
            disabled={!company}
          />
          {#if site}
            <span 
              class="remove-site-btn" 
              on:click={() => { site = ''; siteSearch = ''; selectedSiteId = null; }}
              title="Remove selected site"
            >
              ×
            </span>
          {/if}

          {#if siteSuggestions.length > 0}
            <div class="suggestions">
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
        </div>
        <!-- Debug: {siteSuggestions.length} suggestions -->
      </div>

      <div class="form-row">
        <div class="form-group half-width">
          <label class="input-label">Email</label>
          <input class="input-base typo-body" type="email" bind:value={email} required />
        </div>

        <div class="form-group half-width">
          <label class="input-label">Date of Birth</label>
          <input class="input-base typo-body" type="date" bind:value={dateOfBirth} required />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group half-width">
          <label class="input-label">Timezone</label>
          <select class="input-base typo-body" bind:value={timezone} required>
            <option value="America/Los_Angeles">UTC -8 (Los Angeles)</option>
            <option value="America/Denver">UTC -7 (Denver)</option>
            <option value="America/Chicago">UTC -6 (Chicago)</option>
            <option value="America/New_York">UTC -5 (New York)</option>
            <option value="UTC">UTC +0 (UTC)</option>
            <option value="Europe/London">UTC +0 (London)</option>
            <option value="Europe/Paris">UTC +1 (Paris)</option>
            <option value="Europe/Berlin">UTC +1 (Berlin)</option>
            <option value="Asia/Shanghai">UTC +8 (Shanghai)</option>
            <option value="Australia/Perth">UTC +8 (Perth)</option>
            <option value="Asia/Tokyo">UTC +9 (Tokyo)</option>
            <option value="Australia/Sydney">UTC +10 (Sydney)</option>
            <option value="Pacific/Auckland">UTC +12 (Auckland)</option>
          </select>
        </div>

        <div class="form-group half-width">
          <label class="input-label">Username</label>
          <input class="input-base typo-body" bind:value={username} required />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group half-width">
          <label class="input-label">Approver</label>
          <div class="checkbox-field">
            <label class="checkbox-label">
              <input type="checkbox" bind:checked={isApprover} />
              <span class="checkbox-text">Designate as approver</span>
            </label>
          </div>
        </div>

        <div class="form-group half-width">
          <label class="input-label">Notifications</label>
          <div class="checkbox-field">
            <label class="checkbox-label">
              <input type="checkbox" bind:checked={notifyOfApprovals} disabled={!isApprover} />
              <span class="checkbox-text">Notify of approvals</span>
            </label>
          </div>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group half-width">
          <label class="input-label">Password</label>
          <div class="password-wrapper">
            <input
              class="input-base typo-body"
              type={showPassword ? 'text' : 'password'}
              bind:value={password}
              required
            />
            <button type="button" class="button small" on:click={togglePasswordVisibility}>
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>
      </div>

      <div class="form-group">
        <label class="input-label">Confirm Password</label>
        <input
          class="input-base typo-body"
          type={showPassword ? 'text' : 'password'}
          bind:value={confirmPassword}
          required
        />
      </div>

      <div class="form-group">
        <label class="input-label">Two-Factor Authentication</label>
        <div class="checkbox-field">
          <label class="checkbox-label">
            <input type="checkbox" bind:checked={twoFactorEnabled} />
            <span class="checkbox-text">Enable Two-Factor Authentication (2FA)</span>
          </label>
        </div>
      </div>

      <div class="form-group">
        <label class="input-label">Email Notifications</label>
        <div class="checkbox-field">
          <label class="checkbox-label">
            <input type="checkbox" bind:checked={loginNotifications} />
            <span class="checkbox-text">Send login code and reset password link by email</span>
          </label>
        </div>
      </div>

      <div class="form-group">
        <label class="input-label">Welcome Email</label>
        <div class="checkbox-field">
          <label class="checkbox-label">
            <input type="checkbox" bind:checked={sendWelcomeEmail} />
            <span class="checkbox-text">Send welcome email to new user</span>
          </label>
        </div>
      </div>

      <button class="button small typo-button center-button" type="submit">
        Create Account
      </button>
    </form>
  </div>
</div>

<!-- ALERT MODAL -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Notification</h3>
      <p>{alertMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={() => showAlertModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<BottomBar />

<style>
  .compact-form {
    max-width: 600px;
    margin: 1rem auto 2rem auto;
    padding: 1.5rem;
  }

  .form-row {
    display: flex;
    gap: 1rem;
    margin-bottom: 0.75rem;
  }

  .half-width {
    flex: 1;
  }

  .password-wrapper {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
  }

  .password-wrapper input {
    width: 100%;
    padding-right: 40px;
  }

  .password-wrapper button {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    background: transparent !important;
    border: none !important;
    cursor: pointer;
    padding: 4px 8px;
    color: #666666 !important;
    min-width: 40px;
    text-align: center;
    font-size: 0.8rem;
    outline: none;
    font-family: inherit;
    font-weight: normal;
    box-shadow: none !important;
    -webkit-appearance: none !important;
    -moz-appearance: none !important;
    appearance: none !important;
    border-radius: 0 !important;
    margin: 0 !important;
    text-decoration: underline;
    text-decoration-color: #cccccc;
  }

  .password-wrapper button:hover {
    background: #343a40;
    border-color: #212529;
    color: #ffffff;
  }

  .password-wrapper button:active {
    background: #212529;
    transform: translateY(-50%) scale(0.98);
  }

  .company-input-wrapper {
    position: relative;
    width: 100%;
  }

  .site-input-wrapper {
    position: relative;
    width: 100%;
  }

  .remove-company-btn {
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
  }

  .remove-company-btn:hover {
    color: #333;
  }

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
  }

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
    position: absolute;
    z-index: 1000;
    width: 100%;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    top: 100%;
    left: 0;
    border-radius: 4px;
  }

  .suggestion-item {
    background: none;
    border: none;
    padding: 8px;
    cursor: pointer;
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

  input[disabled] {
    background-color: #f6f6f6;
    color: #555;
    cursor: not-allowed;
  }

  .form-group {
    margin-bottom: 0.75rem;
  }

  .input-label {
    margin-bottom: 0.25rem;
    font-size: 0.9rem;
  }

  .input-base {
    padding: 0.5rem;
    font-size: 0.9rem;
  }

  .checkbox-align {
    align-items: flex-start;
  }

  .no-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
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

  .center-button {
    margin-top: 1rem;
    width: auto;
    min-width: 150px;
  }

  /* Modal styles */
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
    padding: 1.5rem;
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  }

  .modal-buttons {
    display: flex;
    justify-content: center;
    gap: 1rem;
    margin-top: 1.5rem;
  }
</style>
