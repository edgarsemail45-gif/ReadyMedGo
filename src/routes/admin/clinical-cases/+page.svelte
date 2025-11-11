<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';
  import { page } from '$app/stores';

  export let data: { 
    userCategory: string; 
    isAdmin: boolean;
    branding: any;
    brandingCss: string | null;
    logoUrl: string | null;
  };

  const userCategory = data.userCategory;
  const isAdmin = data.isAdmin;

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  // Clinical case data
  interface ClinicalCase {
    id: number;
    referral_name: string;
    company: string;
    timestamp: string;
    status: string; // From status column in assessments table
    stage: string;  // From stage column in assessments table
    referral_id: number;
    selected_drugs: any[];
    is_complete: boolean;
  }

  let clinicalCases: ClinicalCase[] = [];
  let filteredCases: ClinicalCase[] = [];
  let isLoading = false;

  // Filter state
  let showFilterModal = false;
  let filterCriteria = {
    referral_name: '',
    company: '',
    status: '',
    stage: ''
  };

  // Drugs modal state
  let showDrugsModal = false;
  let selectedDrugsData: any[] = [];

  // Alert modal state
  let showAlertModal = false;
  let alertMessage = '';

  // Sorting
  let sortColumn: string | null = null;
  let sortAscending = true;

  // Search
  let searchTerm = '';

  // Fetch current user info
  let currentUser: any = null;

  onMount(async () => {
    try {
      // Get current user info for debugging
      const userRes = await fetch(`${BASE_URL}/api/me`, { credentials: 'include' });
      if (userRes.ok) {
        currentUser = await userRes.json();
        console.log('Current user info:', currentUser);
      }
    } catch (err) {
      console.error('Error fetching user info:', err);
    }
    
    // Now fetch clinical cases after user info is loaded
    await fetchClinicalCases();
  });

  async function fetchClinicalCases() {
    isLoading = true;
    try {
      const res = await fetch(`${BASE_URL}/api/assessments`, { 
        credentials: 'include' 
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to load clinical cases');
        return;
      }

      const data = await res.json();
      console.log('Raw assessment data received:', data);
      console.log('Current user context:', currentUser);
      
      // Filter to show clinical cases
      // 1) Must be one of the clinical report types (1, 4, 7, 10, 13)
      // 2) Must be approved or already completed (stage 'consult-approved' or 'consult-complete')
      // 3) Exclude rejected (e.g., 'retest-rejected')
      const filteredData = data.filter((record: any) => {
        const reportType = record.extra_json?.reportType;
        const isClinicalReportType = reportType === 1 || reportType === 4 || reportType === 7 || reportType === 10 || reportType === 13;
        const stage = (record.stage || '').toLowerCase();
        const isApprovedOrComplete = stage === 'consult-approved' || stage === 'consult-complete';
        return isClinicalReportType && isApprovedOrComplete;
      });
      
      console.log('Filtered clinical cases:', filteredData);
      
      // Transform the data to match the expected interface
      clinicalCases = filteredData.map((record: any) => {
        
        // Parse selected_drugs if it's a JSON string
        let selectedDrugs = [];
        if (record.selected_drugs) {
          try {
            if (typeof record.selected_drugs === 'string') {
              selectedDrugs = JSON.parse(record.selected_drugs);
            } else if (Array.isArray(record.selected_drugs)) {
              selectedDrugs = record.selected_drugs;
            }
          } catch (e) {
            console.error('Error parsing selected_drugs:', e);
            selectedDrugs = [];
          }
        }
        
        // Use status directly (Fit for Duty, Unfit for Duty, etc.)
        const statusLabel = record.status || 'Unknown';
        
        return {
          id: record.id,
          referral_name: record.referral_name || `${record.first_name || 'Unknown'} ${record.last_name || ''}`.trim() || 'Unknown',
          company: record.company || 'Unknown',
          timestamp: record.timestamp,
          status: statusLabel, // Using status column from assessments table
          stage: record.stage, // Using stage column from assessments table
          referral_id: record.referral_id,
          selected_drugs: selectedDrugs,
          is_complete: record.stage === 'assessment-complete'
        };
      });
      
      filteredCases = [...clinicalCases];
      
    } catch (err) {
      console.error('Error fetching clinical cases:', err);
      showAlert('Server error fetching clinical cases');
    } finally {
      isLoading = false;
    }
  }

  function applyFilters() {
    filteredCases = clinicalCases.filter(record => {
      return (
        (!filterCriteria.referral_name || record.referral_name?.toLowerCase().includes(filterCriteria.referral_name.toLowerCase())) &&
        (!filterCriteria.company || record.company?.toLowerCase().includes(filterCriteria.company.toLowerCase())) &&
        (!filterCriteria.status || record.status?.toLowerCase().includes(filterCriteria.status.toLowerCase())) &&
        (!filterCriteria.stage || record.stage?.toLowerCase().includes(filterCriteria.stage.toLowerCase()))
      );
    });
  }

  function clearFilters() {
    filterCriteria = {
      referral_name: '',
      company: '',
      status: '',
      stage: ''
    };
    filteredCases = [...clinicalCases];
  }

  function sortBy(column: string) {
    if (sortColumn === column) {
      sortAscending = !sortAscending;
    } else {
      sortColumn = column;
      sortAscending = true;
    }

    filteredCases.sort((a, b) => {
      let aVal = a[column as keyof ClinicalCase];
      let bVal = b[column as keyof ClinicalCase];

      if (aVal === null || aVal === undefined) aVal = '';
      if (bVal === null || bVal === undefined) bVal = '';

      if (typeof aVal === 'string' && typeof bVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }

      if (aVal < bVal) return sortAscending ? -1 : 1;
      if (aVal > bVal) return sortAscending ? 1 : -1;
      return 0;
    });
  }

  function filterCases() {
    if (!searchTerm.trim()) {
      filteredCases = [...clinicalCases];
    } else {
      const term = searchTerm.toLowerCase();
      filteredCases = clinicalCases.filter(record => 
        record.referral_name?.toLowerCase().includes(term) ||
        record.company?.toLowerCase().includes(term) ||
        record.stage?.toLowerCase().includes(term)
      );
    }
  }

  function formatDate(dateString: string) {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function formatDateTime(dateString: string) {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getStatusClass(status: string | undefined) {
    if (!status) return '';
    switch (status.toLowerCase()) {
      case 'fit for duty': return 'status-fit';
      case 'unfit for duty': return 'status-unfit';
      case 'requires further assessment': return 'status-pending';
      default: return '';
    }
  }

  function getStageClass(stage: string | undefined) {
    if (!stage) return '';
    switch (stage.toLowerCase()) {
      case 'awaiting-submission': return 'case-status-awaiting';
      case 'report-sent': return 'case-status-completed';
      case 'awaiting-employer-ok': return 'case-status-pending';
      default: return '';
    }
  }


  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  function goToDashboard() {
    window.location.href = '/dashboard';
  }

  function viewDrugs(drugs: any[]) {
    selectedDrugsData = drugs;
    showDrugsModal = true;
  }

  async function markCaseComplete(caseId: number) {
    try {
      const res = await fetch(`${BASE_URL}/api/assessments/${caseId}/stage`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ stage: 'consult-complete' })
      });

      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to update assessment stage');
        return;
      }

      // Update local state only after successful API call
      const caseIndex = clinicalCases.findIndex(c => c.id === caseId);
      if (caseIndex !== -1) {
        clinicalCases[caseIndex].is_complete = true;
        clinicalCases[caseIndex].stage = 'consult-complete';
        filteredCases = [...clinicalCases];
      }
    } catch (err) {
      console.error('Error updating assessment stage:', err);
      showAlert('Failed to update assessment stage');
    }
  }

  async function markCaseIncomplete(caseId: number) {
    try {
      const res = await fetch(`${BASE_URL}/api/assessments/${caseId}/stage`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ stage: 'consult-approved' })
      });

      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to update assessment stage');
        return;
      }

      // Update local state only after successful API call
      const caseIndex = clinicalCases.findIndex(c => c.id === caseId);
      if (caseIndex !== -1) {
        clinicalCases[caseIndex].is_complete = false;
        clinicalCases[caseIndex].stage = 'consult-approved';
        filteredCases = [...clinicalCases];
      }
    } catch (err) {
      console.error('Error updating assessment stage:', err);
      showAlert('Failed to update assessment stage');
    }
  }

  // Apply branding CSS if available
  if (typeof window !== 'undefined' && data.brandingCss) {
    setTimeout(() => {
      const style = document.createElement('style');
      style.textContent = data.brandingCss;
      style.setAttribute('data-branding-forced', 'true');
      document.head.appendChild(style);
    }, 100);
  }
</script>

<svelte:head>
  {#if data.logoUrl}
    <link rel="preload" as="image" href={data.logoUrl} fetchpriority="high" />
  {/if}
  {#if data.brandingCss}
    <style data-branding="true">{@html data.brandingCss}</style>
  {/if}
</svelte:head>

<!-- Top Bar -->
<div class="top-bar">
  <!-- Left: Back to Dashboard -->
  <div class="top-bar-left">
    <button class="button" on:click={goToDashboard}>
      ← Back to Dashboard
    </button>
  </div>

  <!-- Center: Logo -->
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>

  <!-- Right: Profile -->
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<div class="content-container">
  <div class="employer-panel">
         <h2 class="typo-subtitle">Clinical Assessments</h2>
    
    <div class="table-section">
      <div class="table-header-bar">
        <div class="search-filter-group">
          <input
            type="text"
            placeholder="Search clinical assessments..."
            class="input-base search-input typo-body"
            bind:value={searchTerm}
            on:input={filterCases}
          />
          <button
            class="button small"
            on:click={() => showFilterModal = true}
          >
            Filter
          </button>
        </div>
      </div>
    
      <div class="table-container">
        <div class="table-border">
        {#if isLoading}
          <div class="loading">Loading clinical assessments...</div>
        {:else if filteredCases.length === 0}
          <div class="no-records">
            <p>No clinical assessments found.</p>
            {#if searchTerm || Object.values(filterCriteria).some(v => v)}
              <button class="button small" on:click={clearFilters}>Clear Filters</button>
            {/if}
          </div>
        {:else}
          <table class="employer-table">
            <thead>
              <tr>
                <th on:click={() => sortBy('timestamp')} class="sortable typo-body" data-sort={sortColumn === 'timestamp' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Date Triggered
                </th>
                <th on:click={() => sortBy('referral_name')} class="sortable typo-body" data-sort={sortColumn === 'referral_name' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Worker Name
                </th>
                <th on:click={() => sortBy('company')} class="sortable typo-body" data-sort={sortColumn === 'company' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Company
                </th>
                <th on:click={() => sortBy('status')} class="sortable typo-body" data-sort={sortColumn === 'status' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Status
                </th>
                <th on:click={() => sortBy('stage')} class="sortable typo-body" data-sort={sortColumn === 'stage' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Stage
                </th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {#each filteredCases as record}
                <tr>
                  <td class="typo-body" title={formatDateTime(record.timestamp)}>
                    {formatDateTime(record.timestamp)}
                  </td>
                  <td class="typo-body" title={record.referral_name || '—'}>
                    {record.referral_name || '—'}
                  </td>
                  <td class="typo-body" title={record.company || '—'}>
                    {record.company || '—'}
                  </td>
                  <td class="typo-body">
                    {#if record.status}
                      <span class="status-pill {getStatusClass(record.status)}">
                        {record.status}
                      </span>
                    {:else}
                      —
                    {/if}
                  </td>
                  <td class="typo-body">
                    {record.stage || '—'}
                  </td>
                  <td class="typo-body">
                    <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                      <button class="button small" on:click={() => viewDrugs(record.selected_drugs)}>
                        View Drugs ({record.selected_drugs?.length || 0})
                      </button>
                      {#if record.stage === 'consult-complete'}
                        <button class="button small secondary" on:click={() => markCaseIncomplete(record.id)}>
                          Mark Incomplete
                        </button>
                      {:else if record.stage === 'consult-approved'}
                        <button class="button small" on:click={() => markCaseComplete(record.id)}>
                          Mark Complete
                        </button>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Filter Modal -->
{#if showFilterModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="modal-header">
        <h3>Filter Clinical Assessments</h3>
        <button class="close-button" on:click={() => showFilterModal = false}>×</button>
      </div>
      
      <div class="modal-content">
        <div class="form-group">
          <label for="filter-worker">Worker Name</label>
          <input
            id="filter-worker"
            type="text"
            class="input-base"
            bind:value={filterCriteria.referral_name}
            placeholder="Filter by worker name..."
          />
        </div>

        <div class="form-group">
          <label for="filter-company">Company</label>
          <input
            id="filter-company"
            type="text"
            class="input-base"
            bind:value={filterCriteria.company}
            placeholder="Filter by company..."
          />
        </div>

        <div class="form-group">
          <label for="filter-status">Status</label>
          <input
            id="filter-status"
            type="text"
            class="input-base"
            bind:value={filterCriteria.status}
            placeholder="Filter by status..."
          />
        </div>

        <div class="form-group">
          <label for="filter-stage">Stage</label>
          <input
            id="filter-stage"
            type="text"
            class="input-base"
            bind:value={filterCriteria.stage}
            placeholder="Filter by stage..."
          />
        </div>

                 <div class="form-actions">
           <button class="button" on:click={applyFilters}>Apply Filters</button>
           <button class="button secondary" on:click={clearFilters}>Clear All</button>
           <button class="button secondary" on:click={() => showFilterModal = false}>Cancel</button>
         </div>
      </div>
    </div>
  </div>
{/if}

<!-- Drugs Modal -->
{#if showDrugsModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="modal-header">
        <h3>Selected Drugs</h3>
        <button class="close-button" on:click={() => showDrugsModal = false}>×</button>
      </div>
      
      <div class="modal-content">
                         {#if selectedDrugsData && selectedDrugsData.length > 0}
          <div class="drugs-list">
            {#each selectedDrugsData as drug, index}
               <div class="drug-item">
                 <div class="drug-name">{drug.name || `Drug ${index + 1}`}</div>
                 <div class="drug-details">
                   <span class="drug-level">Level: {drug.level_value || 'Unknown'}</span>
                   {#if drug.recentUse !== undefined}
                     <span class="drug-recent">Recent Use: {drug.recentUse ? 'Yes' : 'No'}</span>
                   {/if}
                   {#if drug.appears_on_standard_panel !== undefined}
                     <span class="drug-panel">Standard Panel: {drug.appears_on_standard_panel ? 'Yes' : 'No'}</span>
                   {/if}
                 </div>
               </div>
             {/each}
           </div>
                 {:else}
          <p>No drugs selected for this case.</p>
        {/if}
        
        <div class="form-actions">
          <button class="button secondary" on:click={() => showDrugsModal = false}>Close</button>
        </div>
      </div>
    </div>
  </div>
{/if}

<!-- Alert Modal -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="modal-header">
        <h3>Notification</h3>
        <button class="close-button" on:click={() => showAlertModal = false}>×</button>
      </div>
      <div class="modal-content">
        <p>{alertMessage}</p>
        <div class="modal-buttons">
          <button class="button small" on:click={() => showAlertModal = false}>OK</button>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Use global styles from static/style.css */
  /* Content container styling to match dashboard */
  .content-container {
    max-width: 1250px !important; /* Reduced to accommodate 1200px table */
    padding-top: 8rem; /* Account for fixed top-bar */
  }

  .employer-panel {
    padding: 2rem 1rem 1rem 1rem;
  }

  .typo-subtitle {
    font-size: 1.5rem;
    font-weight: 600;
    margin-bottom: 2rem;
    color: var(--color-primary);
  }

  .table-section {
    margin-bottom: 2rem;
    display: flex;
    flex-direction: column;
    width: 100%;
    align-items: center;
  }

  .table-container {
    border: 1px solid #ddd;
    border-radius: 8px;
    max-height: 60vh;
    overflow-y: auto;
    overflow-x: hidden;
    width: 1200px; /* Reduced from 1620px to fit better in browser */
    margin: 0 auto;
  }

  /* Custom scrollbar styling to match dashboard */
  .table-container::-webkit-scrollbar {
    width: 12px;
  }

  .table-container::-webkit-scrollbar-track {
    background: #f1f1f1;
    border-radius: 6px;
  }

  .table-container::-webkit-scrollbar-thumb {
    background: #c1c1c1;
    border-radius: 6px;
    border: 2px solid #f1f1f1;
  }

  .table-container::-webkit-scrollbar-thumb:hover {
    background: #a8a8a8;
  }

  /* Firefox scrollbar styling */
  .table-container {
    scrollbar-width: thin;
    scrollbar-color: #c1c1c1 #f1f1f1;
  }

  /* Table header bar styling to match dashboard */
  .table-header-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    margin: 0 0 0.55rem 0;
    max-width: 1200px; /* Match table width */
    margin-left: auto;
    margin-right: auto;
  }

  /* Search filter group styling */
  .search-filter-group {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .search-filter-group .search-input {
    width: 300px;
  }

  /* Table styling to match dashboard */
  .employer-table {
    width: 1200px !important; /* Reduced from 1620px */
    table-layout: fixed !important;
    border-collapse: collapse !important;
    border-spacing: 0 !important;
    font-size: 0.85rem; /* Smaller font for compact layout */
  }

  /* Set specific column widths for better fit */
  .employer-table th:first-child,
  .employer-table td:first-child {
    width: 140px !important; /* Date Triggered - compact */
  }

  .employer-table th:nth-child(2),
  .employer-table td:nth-child(2) {
    width: 200px !important; /* Worker Name - more space for names */
  }

  .employer-table th:nth-child(3),
  .employer-table td:nth-child(3) {
    width: 180px !important; /* Company - compact */
  }

  .employer-table th:nth-child(4),
  .employer-table td:nth-child(4) {
    width: 100px !important; /* Severity - narrow as requested */
  }

  .employer-table th:nth-child(5),
  .employer-table td:nth-child(5) {
    width: 120px !important; /* Status - narrow as requested */
  }

  .employer-table th:last-child,
  .employer-table td:last-child {
    width: 200px !important; /* Combined buttons column - wider to accommodate both buttons */
  }

  .employer-table th,
  .employer-table td {
    padding: 0.5rem 0.4rem !important; /* More compact padding */
    font-weight: normal;
    text-align: left;
    transition: background-color .2s;
    border-bottom: 1px solid var(--color-border-divider, #ddd);
    color: var(--color-company-text, #333);
    white-space: nowrap !important; /* Prevent text wrapping */
    overflow: hidden !important;
    text-overflow: ellipsis !important;
  }

  .employer-table th {
    background: var(--color-border-medium, #e6e6e6);
    font-weight: 700;
    letter-spacing: .05em;
    font-size: 0.8rem; /* Smaller header font */
  }

  .employer-table tbody tr:hover {
    background-color: #e0e0e0;
  }

  /* Loading and no records styling */
  .loading, .no-records {
    text-align: center;
    padding: 2rem;
    color: #6c757d;
  }

  .no-records {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
  }

  /* Status Pills */
  .status-pill {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
  }

  .status-fit {
    background: #d4edda;
    color: #155724;
  }

  .status-unfit {
    background: #f8d7da;
    color: #721c24;
  }

  .status-pending {
    background: #fff3cd;
    color: #856404;
  }

  /* Case Status Pills */
  .case-status-pill {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
  }

  .case-status-awaiting {
    background: #e2e3e5;
    color: #383d41;
  }

  .case-status-completed {
    background: #d4edda;
    color: #155724;
  }

  .case-status-pending {
    background: #fff3cd;
    color: #856404;
  }

  /* Sortable columns */
  .sortable {
    cursor: pointer;
    user-select: none;
  }

  .sortable:hover {
    background: #e9ecef;
  }

  .sortable[data-sort="asc"]::after {
    content: " ▲";
    color: #007bff;
  }

  .sortable[data-sort="desc"]::after {
    content: " ▼";
    color: #007bff;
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
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    max-height: 80vh;
    overflow-y: auto;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1.5rem;
    border-bottom: 1px solid #e9ecef;
  }

  .modal-header h3 {
    margin: 0;
    color: var(--color-primary);
  }

  .close-button {
    background: none;
    border: none;
    font-size: 1.5rem;
    cursor: pointer;
    color: #6c757d;
  }

  .close-button:hover {
    color: #343a40;
  }

  .modal-content {
    padding: 1.5rem;
  }

  .modal-buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  .form-group {
    margin-bottom: 1rem;
  }

  .form-group label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: 500;
    color: #495057;
  }

  .form-actions {
    display: flex;
    gap: 1rem;
    margin-top: 1.5rem;
    justify-content: flex-end;
  }

  .input-base {
    width: 100%;
    padding: 0.5rem;
    border: 1px solid #ced4da;
    border-radius: 4px;
    font-size: 0.9rem;
  }

  .input-base:focus {
    outline: none;
    border-color: var(--color-primary);
    box-shadow: 0 0 0 2px rgba(0, 123, 255, 0.25);
  }

  /* Status Pills */
  .status-pill {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
  }

  .status-fit {
    background: #d4edda;
    color: #155724;
  }

  .status-unfit {
    background: #f8d7da;
    color: #721c24;
  }

  .status-pending {
    background: #fff3cd;
    color: #856404;
  }

  /* Case Status Pills */
  .case-status-pill {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
  }

  .case-status-awaiting {
    background: #e2e3e5;
    color: #383d41;
  }

  .case-status-completed {
    background: #d4edda;
    color: #155724;
  }

  .case-status-pending {
    background: #fff3cd;
    color: #856404;
  }

  /* Sortable columns */
  .sortable {
    cursor: pointer;
    user-select: none;
  }

  .sortable:hover {
    background: #e9ecef;
  }

  .sortable[data-sort="asc"]::after {
    content: " ▲";
    color: #007bff;
  }

  .sortable[data-sort="desc"]::after {
    content: " ▼";
    color: #007bff;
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
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    max-height: 80vh;
    overflow-y: auto;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1.5rem;
    border-bottom: 1px solid #e9ecef;
  }

  .modal-header h3 {
    margin: 0;
    color: var(--color-primary);
  }

  .close-button {
    background: none;
    border: none;
    font-size: 1.5rem;
    cursor: pointer;
    color: #6c757d;
  }

  .close-button:hover {
    color: #343a40;
  }

  .modal-content {
    padding: 1.5rem;
  }

  .modal-buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  .form-group {
    margin-bottom: 1rem;
  }

  .form-group label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: 500;
    color: #495057;
  }

  .form-actions {
    display: flex;
    gap: 1rem;
    margin-top: 1.5rem;
    justify-content: flex-end;
  }

  /* Remove custom button styles - use global styles from static/style.css */

  .input-base {
    width: 100%;
    padding: 0.5rem;
    border: 1px solid #ced4da;
    border-radius: 4px;
    font-size: 0.9rem;
  }

  .input-base:focus {
    outline: none;
    border-color: var(--color-primary);
    box-shadow: 0 0 0 2px rgba(0, 123, 255, 0.25);
  }

  /* Drugs modal styling */
  .drugs-list {
    max-height: 300px;
    overflow-y: auto;
  }

  .drug-item {
    border: 1px solid #e9ecef;
    border-radius: 6px;
    padding: 1rem;
    margin-bottom: 0.75rem;
    background: #f8f9fa;
  }

  .drug-name {
    font-weight: 600;
    font-size: 1.1rem;
    color: var(--color-primary);
    margin-bottom: 0.5rem;
  }

  .drug-details {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    font-size: 0.9rem;
  }

  .drug-level, .drug-recent, .drug-panel {
    background: white;
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    border: 1px solid #dee2e6;
  }

  .drug-level {
    color: #495057;
  }

  .drug-recent {
    color: #dc3545;
    font-weight: 500;
  }

  .drug-panel {
    color: #6c757d;
  }

  /* Responsive adjustments */
  @media (max-width: 1300px) {
    .table-container {
      width: 95vw !important;
      max-width: 95vw !important;
    }
    
    .employer-table {
      width: 95vw !important;
      font-size: 0.75rem !important;
    }
    
    .table-header-bar {
      max-width: 95vw !important;
    }
  }

</style>
