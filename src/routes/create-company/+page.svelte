<script lang="ts">
  import BottomBar from '$lib/components/BottomBar.svelte';
  import { page } from '$app/stores';
  import { fade, fly } from 'svelte/transition';
  import { onMount } from 'svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let companyName = '';
  $: preset = $page.url.searchParams.get('name');
  $: from = $page.url.searchParams.get('from') ?? '/create-user';
  if (preset && !companyName) companyName = preset;

  // Modal state
  let showConfirmModal = false;
  let duplicateInfo: any = null;
  let showSuccessModal = false;
  let successMessage = '';
  
  // Parent company state
  let parentCompanyId: number | null = null;
  let parentCompanySearch = '';
  let parentCompanySuggestions: string[] = [];

  // Category and user state
  let selectedCategory = 'client';
  let isProviderAdmin = false;
  let isPlatformAdmin = false;
  
  // Company settings state
  let approvalRequiredForRetest = false;
  let approvalRequiredForConsult = false;
  let sendReportToWorker = false;

  onMount(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/me`, { credentials: 'include' });
      if (!res.ok) throw new Error('Not logged in');
      const user = await res.json();
      
      isProviderAdmin = user.category === 'provider' && user.is_admin;
      isPlatformAdmin = user.category === 'admin' && user.is_admin && user.company_category === 'platform';
      
      // Set default category based on user type
      if (isProviderAdmin) {
        selectedCategory = 'client';
      }
    } catch (err) {
      console.error('Auth error', err);
      alert('You must be logged in');
      window.location.href = '/login';
    }
  });

  async function checkDuplicates() {
    if (!companyName.trim()) return alert('Enter a name');
    
    try {
      const res = await fetch(`${BASE_URL}/api/checkCompanyDuplicates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ companyName: companyName.trim() })
      });
      
      const data = await res.json();
      
      if (res.ok && data.hasDuplicates) {
        duplicateInfo = data;
        showConfirmModal = true;
      } else {
        // No duplicates, proceed with creation
        await createCompany();
      }
    } catch (err) {
      console.error('Error checking duplicates:', err);
      alert('Error checking for duplicates');
    }
  }

  async function createCompany() {
    if (!companyName.trim()) return alert('Enter a name');
    
    // Validate category selection
    if (!selectedCategory) {
      alert('Please select a category');
      return;
    }
    
    // Validate parent company for providers and platform companies
    if ((selectedCategory === 'provider' || selectedCategory === 'platform') && parentCompanyId) {
      alert('Platform and provider companies cannot have parent companies');
      return;
    }
    
    const res = await fetch(`${BASE_URL}/api/createCompany`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ 
        companyName,
        parentCompanyId: selectedCategory === 'provider' ? null : parentCompanyId,
        category: selectedCategory,
        approvalRequiredForRetest,
        approvalRequiredForConsult,
        sendReportToWorker
      })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Error');
    successMessage = 'Company created successfully!';
    showSuccessModal = true;
    // Redirect after a short delay to show the success message
    setTimeout(() => {
      window.location.href = from;
    }, 1500);
  }

  function confirmCreate() {
    showConfirmModal = false;
    createCompany();
  }

  function cancelCreate() {
    showConfirmModal = false;
    duplicateInfo = null;
  }

  // Parent company search functions
  async function fetchParentCompanySuggestions() {
    const raw = parentCompanySearch.trim();
    if (raw.length < 1) {
      parentCompanySuggestions = [];
      return;
    }

    try {
      const query = encodeURIComponent(raw);
      const res = await fetch(`${BASE_URL}/api/clients?query=${query}`, { credentials: 'include' });
      const data = await res.json();

      // Filter to only show client companies (not provider or platform companies)
      const clientCompanies = Array.isArray(data) 
        ? data.filter((c: any) => c.category === 'client')
        : [];

      const matches = clientCompanies.map((c: { company_name: string; id: number }) => ({ name: c.company_name, id: c.id }));

      // Always include the "+ Create Company" option, even when no companies match
      const createOption = `+ Create Company`;
      parentCompanySuggestions = [...matches.map(m => `${m.name} (ID: ${m.id})`), createOption];
    } catch (err) {
      console.error('Parent company lookup failed:', err);
      // Even on error, show the create option
      parentCompanySuggestions = ['+ Create Company'];
    }
  }

  function selectParentCompany(option: string) {
    if (option === '+ Create Company') {
      // Handle create company option - clear the parent company selection
      parentCompanyId = null;
      parentCompanySearch = '';
      parentCompanySuggestions = [];
      return;
    }
    
    if (option.includes('(ID:')) {
      // Extract company name and ID from "Company Name (ID: 123)" format
      const match = option.match(/^(.+?) \(ID: (\d+)\)$/);
      if (match) {
        const companyName = match[1];
        const companyId = parseInt(match[2]);
        
        // Validate that the selected company is a client company
        // We need to check this against the suggestions data
        const selectedCompany = parentCompanySuggestions.find(s => s.includes(`(ID: ${companyId})`));
        if (selectedCompany && !selectedCompany.includes('+ Create Company')) {
          // This should already be filtered to only client companies, but double-check
          parentCompanyId = companyId;
          parentCompanySearch = companyName;
          parentCompanySuggestions = [];
        } else {
          alert('Only client companies can be set as parent companies');
        }
      }
    }
  }
</script>

<div class="form-screen">
  <div class="top-bar">
    <div class="top-bar-left"><button class="button small" on:click={() => history.back()}>← Back</button></div>
  </div>
  <div class="card form-card">
    <h2 class="typo-subtitle">Create Company</h2>
    <form on:submit|preventDefault={checkDuplicates}>
      <div class="form-group">
        <label class="typo-body">Company Name</label>
        <input class="input-base typo-body" bind:value={companyName} required />
      </div>
      
      <div class="form-group">
        <label class="typo-body">Category</label>
        <select 
          class="input-base typo-body category-select" 
          bind:value={selectedCategory}
          disabled={isProviderAdmin}
          required
        >
          <option value="client">Client</option>
          {#if isPlatformAdmin}
            <option value="provider">Provider</option>
            <option value="platform">Platform</option>
          {/if}
        </select>
      </div>
      
      <div class="form-group">
        <label class="typo-body">Parent Company (Optional)</label>
        <div class="company-edit-container">
          <input 
            class="input-base typo-body" 
            placeholder="Type to search or create company"
            bind:value={parentCompanySearch}
            on:input={fetchParentCompanySuggestions}
            on:focus={fetchParentCompanySuggestions}
            disabled={selectedCategory === 'provider' || selectedCategory === 'platform'}
          />
          {#if parentCompanySuggestions.length > 0}
            <div class="suggestions">
              {#each parentCompanySuggestions as suggestion}
                <div 
                  class="suggestion-item typo-body" 
                  on:click={() => selectParentCompany(suggestion)}
                  on:keydown={(e) => e.key === 'Enter' && selectParentCompany(suggestion)}
                  tabindex="0"
                  role="button"
                >
                  {suggestion}
                </div>
              {/each}
            </div>
          {/if}
        </div>
        {#if selectedCategory === 'provider' || selectedCategory === 'platform'}
          <div class="form-help">Platform and provider companies cannot have parent companies</div>
        {/if}
      </div>
      
      <div class="form-group">
        <div class="checkbox-field">
          <label class="checkbox-label">
            <input type="checkbox" bind:checked={approvalRequiredForRetest} />
            <span class="checkbox-text">Require employer approval before retest</span>
          </label>
        </div>
        <div class="checkbox-field">
          <label class="checkbox-label">
            <input type="checkbox" bind:checked={approvalRequiredForConsult} />
            <span class="checkbox-text">Require employer approval before consult</span>
          </label>
        </div>
        <div class="checkbox-field">
          <label class="checkbox-label">
            <input type="checkbox" bind:checked={sendReportToWorker} />
            <span class="checkbox-text">Send assessment report to the person who took the test</span>
          </label>
        </div>
      </div>
      
      <button class="button small typo-button center-button" type="submit">Save</button>
    </form>
  </div>
</div>

<!-- Confirmation Modal -->
{#if showConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Duplicate Company Found</h3>
      <p>A company with the name "<strong>{companyName}</strong>" already exists.</p>
      
      {#if duplicateInfo}
        <div class="duplicate-details">
          <p><strong>Existing companies:</strong></p>
          <ul>
            {#each duplicateInfo.duplicates as duplicate}
              <li>
                {duplicate.company_name} 
                {#if duplicate.is_provider}
                  <span class="provider-badge">Provider</span>
                {/if}
                {#if duplicate.created_by_company}
                  <span class="created-by">(Created by: {duplicate.created_by_company})</span>
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      {/if}
      
      <p>Are you sure you want to create another company with this name?</p>
      
      <div class="modal-buttons">
        <button class="button small danger" on:click={confirmCreate}>Yes, Create Anyway</button>
        <button class="button small" on:click={cancelCreate}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- Success Modal -->
{#if showSuccessModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Success!</h3>
      <p>{successMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={() => showSuccessModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<BottomBar />

<style>
  .duplicate-details {
    margin: 1rem 0;
    padding: 0.5rem;
    background: #f5f5f5;
    border-radius: 4px;
  }

  .duplicate-details ul {
    margin: 0.5rem 0;
    padding-left: 1rem;
  }

  .duplicate-details li {
    margin: 0.25rem 0;
  }

  .provider-badge {
    background: #007bff;
    color: white;
    padding: 0.1rem 0.3rem;
    border-radius: 3px;
    font-size: 0.7rem;
    margin-left: 0.5rem;
  }

  .created-by {
    color: #666;
    font-size: 0.8rem;
    margin-left: 0.5rem;
  }

  .modal-buttons {
    display: flex;
    gap: 0.5rem;
    margin-top: 1rem;
    justify-content: flex-end;
  }

  .company-edit-container {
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
    position: absolute;
    z-index: 1000;
    width: 100%;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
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

  .form-help {
    font-size: 0.75rem;
    color: #666;
    margin-top: 0.25rem;
    font-style: italic;
  }
  
  input[readonly],
  input[disabled],
  select[disabled],
  .input-base[disabled] {
    background-color: #f5f5f5 !important;
    color: #666 !important;
    cursor: not-allowed !important;
    opacity: 0.6 !important;
    border-color: #ddd !important;
  }
  
  /* Additional specificity for select elements */
  select.input-base[disabled],
  select.typo-body[disabled] {
    background-color: #f5f5f5 !important;
    color: #666 !important;
    -webkit-appearance: none !important;
    -moz-appearance: none !important;
    appearance: none !important;
    pointer-events: none !important;
  }
  
  /* Override any input-base focus styles for disabled fields */
  .input-base[disabled]:focus,
  select[disabled]:focus {
    border-color: #ddd !important;
    box-shadow: none !important;
  }
  
  .checkbox-field {
    margin: 0.5rem 0;
  }
  
  .checkbox-label {
    display: flex;
    align-items: center;
    cursor: pointer;
    font-size: 0.9rem;
  }
  
  .checkbox-label input[type="checkbox"] {
    margin-right: 0.5rem;
    width: auto;
  }
  
  .checkbox-text {
    line-height: 1.4;
  }
</style>
