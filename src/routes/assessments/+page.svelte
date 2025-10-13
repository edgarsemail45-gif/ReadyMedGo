<script lang="ts">
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { fade, fly } from 'svelte/transition';
  import { page } from '$app/stores';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';


  export let data: { userCategory: string; isAdmin: boolean };

  const userCategory = data.userCategory;
  const isAdmin = data.isAdmin;

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  // Assessment data
  interface AssessmentRecord {
    id: number;
    selected_drugs: string;
    timestamp: string;
    submitted_date?: string;
    severity?: string;
    user_id: number;
    stage?: string; // Renamed from case_status
    status?: string; // New fitness status field
    is_active?: boolean;
    previous_assessment_id?: number;
    referral_id?: number;
    referral_name?: string;
    company?: string;
    role?: string;
    site?: string;
    email?: string;
    date_of_birth?: string;
    case_type?: string;
    retest_date?: string;
    extra_json?: {
      reportType?: number;
      responses?: Record<string, string>;
      drug_test_snippet?: string;
    };
  }

  // Filter criteria interface
  interface FilterCriteria {
    severity: string;
    stage: string; // Renamed from case_status
    case_type: string;
    referral_name: string;
    company: string;
    role: string;
    site: string;
    email: string;
    is_active: string;
    date_from: string;
    date_to: string;
  }

  let assessmentRecords: AssessmentRecord[] = [];
  let filteredAssessmentRecords: AssessmentRecord[] = [];
  let isLoading = false;

  // Filter state
  let showFilterModal = false;
  let filterCriteria: FilterCriteria = {
    severity: '',
    stage: '',
    case_type: '',
    referral_name: '',
    company: '',
    role: '',
    site: '',
    email: '',
    is_active: '',
    date_from: '',
    date_to: ''
  };

  // Sorting - default to submitted_date descending
  let sortColumn: string | null = 'submitted_date';
  let sortAscending = false;

  // Search
  let searchTerm = '';

  // Pre-filter from URL params
  let preFilterWorkerId: string | null = null;

  onMount(async () => {
    // Check if we have a worker filter from URL
    const urlParams = new URLSearchParams(window.location.search);
    preFilterWorkerId = urlParams.get('worker');
    
    await fetchAssessmentRecords();
  });

  async function fetchAssessmentRecords() {
    isLoading = true;
    try {
      const res = await fetch(`${BASE_URL}/api/assessments`, { 
        credentials: 'include' 
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to load assessments');
        return;
      }

      const data = await res.json();
      
      // Sort by submitted_date: blank first, then newest to oldest
      assessmentRecords = data.sort((a: any, b: any) => {
        const aDate = a.submitted_date;
        const bDate = b.submitted_date;
        
        // Blank dates go to top
        if (!aDate && !bDate) return 0;
        if (!aDate) return -1;
        if (!bDate) return 1;
        
        // Otherwise, newest first (descending)
        return new Date(bDate).getTime() - new Date(aDate).getTime();
      });
      
      // Apply pre-filter if specified
      if (preFilterWorkerId) {
        filterCriteria.referral_name = preFilterWorkerId;
        applyFilters();
      } else {
        filteredAssessmentRecords = [...assessmentRecords];
      }
      
    } catch (err) {
      console.error('Error fetching assessments:', err);
      showAlert('Server error fetching assessments');
    } finally {
      isLoading = false;
    }
  }

  function applyFilters() {
    filteredAssessmentRecords = assessmentRecords.filter(record => {
      return (

        (!filterCriteria.severity || record.severity?.toLowerCase().includes(filterCriteria.severity.toLowerCase())) &&
        (!filterCriteria.stage || record.stage?.toLowerCase().includes(filterCriteria.stage.toLowerCase())) &&
        (!filterCriteria.case_type || record.case_type?.toLowerCase().includes(filterCriteria.case_type.toLowerCase())) &&
        (!filterCriteria.referral_name || record.referral_name?.toLowerCase().includes(filterCriteria.referral_name.toLowerCase())) &&
        (!filterCriteria.company || record.company?.toLowerCase().includes(filterCriteria.company.toLowerCase())) &&
        (!filterCriteria.role || record.role?.toLowerCase().includes(filterCriteria.role.toLowerCase())) &&
        (!filterCriteria.site || record.site?.toLowerCase().includes(filterCriteria.site.toLowerCase())) &&
        (!filterCriteria.email || record.email?.toLowerCase().includes(filterCriteria.email.toLowerCase())) &&
        (!filterCriteria.is_active || (filterCriteria.is_active === 'true' ? record.is_active === true : filterCriteria.is_active === 'false' ? record.is_active === false : true)) &&
        (!filterCriteria.date_from || new Date(record.timestamp) >= new Date(filterCriteria.date_from)) &&
        (!filterCriteria.date_to || new Date(record.timestamp) <= new Date(filterCriteria.date_to))
      );
    });
    showFilterModal = false; // Close modal after applying filters
  }

  function clearFilters() {
    filterCriteria = {
      severity: '',
      stage: '',
      case_type: '',
      referral_name: '',
      company: '',
      role: '',
      site: '',
      email: '',
      is_active: '',
      date_from: '',
      date_to: ''
    };
    filteredAssessmentRecords = [...assessmentRecords];
  }

  function sortBy(column: string) {
    if (sortColumn === column) {
      sortAscending = !sortAscending;
    } else {
      sortColumn = column;
      sortAscending = true;
    }

    // Create a new array to trigger Svelte reactivity
    filteredAssessmentRecords = [...filteredAssessmentRecords].sort((a, b) => {
      let aVal: any = (a as any)[column];
      let bVal: any = (b as any)[column];

      // Special handling for submitted_date: blank dates always come first
      if (column === 'submitted_date') {
        if (!aVal && !bVal) return 0;
        if (!aVal) return -1; // Blank dates always first
        if (!bVal) return 1;  // Blank dates always first
        
        // Both have dates - sort by date
        const aTime = new Date(aVal).getTime();
        const bTime = new Date(bVal).getTime();
        return sortAscending ? aTime - bTime : bTime - aTime;
      }

      // Handle boolean fields (like is_active)
      if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
        // Sort booleans: false comes before true
        if (aVal === bVal) return 0;
        if (aVal === false && bVal === true) return sortAscending ? -1 : 1;
        return sortAscending ? 1 : -1;
      }

      // Handle null/undefined values
      if (aVal === null || aVal === undefined) aVal = '';
      if (bVal === null || bVal === undefined) bVal = '';

      // Handle string fields
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }

      // Handle numeric fields
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        if (aVal < bVal) return sortAscending ? -1 : 1;
        if (aVal > bVal) return sortAscending ? 1 : -1;
        return 0;
      }

      // Handle string comparison
      if (aVal < bVal) return sortAscending ? -1 : 1;
      if (aVal > bVal) return sortAscending ? 1 : -1;
      return 0;
    });
  }

  function filterWorkers() {
    if (!searchTerm.trim()) {
      filteredAssessmentRecords = [...assessmentRecords];
    } else {
      const term = searchTerm.toLowerCase();
      filteredAssessmentRecords = assessmentRecords.filter(record => 
        record.referral_name?.toLowerCase().includes(term) ||
        record.company?.toLowerCase().includes(term) ||
        record.role?.toLowerCase().includes(term) ||
        record.site?.toLowerCase().includes(term) ||
        record.email?.toLowerCase().includes(term)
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
    // Backend returns UTC timestamps, frontend converts to user's timezone
    const date = new Date(dateString);
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getSeverityClass(severity: string | undefined) {
    if (!severity) return '';
    switch (severity.toLowerCase()) {
      case 'minor': return 'fit-for-duty';
      case 'moderate': return 'fit-with-precautions';
      case 'major': return 'unfit-for-duty';
      case 'none': return 'fit-for-duty';
      default: return 'fit-for-duty'; // Default to fit-for-duty for any unexpected values
    }
  }

  /**
   * CRITICAL: Status is determined by REPORT TYPE, not severity level
   * Reports 1, 4, 7, 10, 13 → "Unfit for Duty" (✕)
   * Reports 3, 6, 9, 11, 12 → "Fit with Precautions" (—)  
   * Reports 0, 2, 5, 8 → "Fit for Duty" (✓)
   */
  function getFFDStatus(record: AssessmentRecord): string {
    // First try to use the status field directly
    if (record.status) {
      switch (record.status) {
        case 'Unfit for Duty': return '✕';
        case 'Fit with Precautions': return '—';
        case 'Fit for Duty': return '✓';
        default: return '✓';
      }
    }
    
    // Fallback to report type calculation for backward compatibility
    const reportType = record.extra_json?.reportType;
    if (reportType !== undefined && reportType !== null) {
      // Use report type to determine status
      if ([1, 4, 7, 10, 13].includes(reportType)) {
        return '✕'; // Unfit for Duty
      } else if ([3, 6, 9, 11, 12].includes(reportType)) {
        return '—'; // Fit with Precautions
      } else if ([0, 2, 5, 8].includes(reportType)) {
        return '✓'; // Fit for Duty
      }
    }
    
    // Final fallback to severity-based logic
    if (!record.severity) return '—';
    switch (record.severity.toLowerCase()) {
      case 'minor': return '✓';
      case 'moderate': return '—';
      case 'major': return '✕';
      case 'none': return '✓';
      default: return '✓'; // Default to Fit for Duty for any unexpected values
    }
  }

  function getFFDStatusClass(record: AssessmentRecord): string {
    // First try to use the status field directly
    if (record.status) {
      switch (record.status) {
        case 'Unfit for Duty': return 'unfit-for-duty';
        case 'Fit with Precautions': return 'fit-with-precautions';
        case 'Fit for Duty': return 'fit-for-duty';
        default: return 'fit-for-duty';
      }
    }
    
    // Fallback to report type calculation for backward compatibility
    const reportType = record.extra_json?.reportType;
    if (reportType !== undefined && reportType !== null) {
      // Use report type to determine status
      if ([1, 4, 7, 10, 13].includes(reportType)) {
        return 'unfit-for-duty';
      } else if ([3, 6, 9, 11, 12].includes(reportType)) {
        return 'fit-with-precautions';
      } else if ([0, 2, 5, 8].includes(reportType)) {
        return 'fit-for-duty';
      }
    }
    
    // Fallback to severity-based logic for backward compatibility
    if (!record.severity) return '';
    switch (record.severity.toLowerCase()) {
      case 'minor': return 'fit-for-duty';
      case 'moderate': return 'fit-with-precautions';
      case 'major': return 'unfit-for-duty';
      case 'none': return 'fit-for-duty';
      default: return 'fit-for-duty';
    }
  }

  function getFFDStatusText(record: AssessmentRecord): string {
    // First try to use the status field directly
    if (record.status) {
      return record.status;
    }
    
    // Fallback to report type calculation for backward compatibility
    const reportType = record.extra_json?.reportType;
    if (reportType !== undefined && reportType !== null) {
      // Use report type to determine status
      if ([1, 4, 7, 10, 13].includes(reportType)) {
        return 'Unfit for Duty';
      } else if ([3, 6, 9, 11, 12].includes(reportType)) {
        return 'Fit with Precautions';
      } else if ([0, 2, 5, 8].includes(reportType)) {
        return 'Fit for Duty';
      }
    }
    
    // Final fallback to severity-based logic
    if (!record.severity) return 'No Status';
    switch (record.severity.toLowerCase()) {
      case 'minor': return 'Fit for Duty';
      case 'moderate': return 'Fit with Precautions';
      case 'major': return 'Unfit for Duty';
      case 'none': return 'Fit for Duty';
      default: return 'Fit for Duty';
    }
  }




  function showAlert(message: string) {
    alert(message);
  }

  function goToDashboard() {
    window.location.href = '/dashboard';
  }
</script>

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
    <h2 class="typo-subtitle">Assessments</h2>
    

    
          <div class="table-section">
        <div class="table-header-bar">
          <div class="search-filter-group">
            <input
              type="text"
              placeholder="Search assessment records..."
              class="input-base search-input typo-body"
              bind:value={searchTerm}
              on:input={filterWorkers}
            />
                    <button
          class="button small"
          class:active={Object.values(filterCriteria).some(v => v !== '' && v !== null && v !== undefined)}
          on:click={() => showFilterModal = true}
        >
          Filter {Object.values(filterCriteria).some(v => v !== '' && v !== null && v !== undefined) ? '●' : ''}
        </button>
          </div>

          <div class="button-group">
            {#if userCategory === 'provider' || (userCategory === 'admin' && isAdmin)}
              <button
                class="button small"
                on:click={() => (window.location.href = '/admin/clinical-cases')}
              >
                Clinical Assessments
              </button>
            {/if}
          </div>
        </div>
      
      <div class="table-container">
        {#if isLoading}
          <div class="loading">Loading assessment records...</div>
        {:else if filteredAssessmentRecords.length === 0}
          <div class="no-records">
            <p>No assessment records found.</p>
            {#if searchTerm || Object.values(filterCriteria).some(v => v)}
              <button class="button small" on:click={clearFilters}>Clear Filters</button>
            {/if}
          </div>
        {:else}
          <table class="employer-table">
            <thead>
              <tr>
                <th on:click={() => sortBy('timestamp')} class="sortable typo-body" data-sort={sortColumn === 'timestamp' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Created Date
                </th>
                <th on:click={() => sortBy('submitted_date')} class="sortable typo-body" data-sort={sortColumn === 'submitted_date' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Submitted Date
                </th>

                <th on:click={() => sortBy('referral_name')} class="sortable typo-body" data-sort={sortColumn === 'referral_name' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Worker Name
                </th>
                <th on:click={() => sortBy('company')} class="sortable typo-body" data-sort={sortColumn === 'company' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Company
                </th>
                <th on:click={() => sortBy('role')} class="sortable typo-body" data-sort={sortColumn === 'role' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Role
                </th>
                <th on:click={() => sortBy('site')} class="sortable typo-body" data-sort={sortColumn === 'site' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Site
                </th>
                        <th on:click={() => sortBy('severity')} class="sortable typo-body" data-sort={sortColumn === 'severity' ? (sortAscending ? 'asc' : 'desc') : ''} title="✓ Fit for Duty | — Fit with Precautions | ✕ Unfit for Duty">
          Status
        </th>
        <th on:click={() => sortBy('stage')} class="sortable typo-body" data-sort={sortColumn === 'stage' ? (sortAscending ? 'asc' : 'desc') : ''}>
          Stage
        </th>
        <th on:click={() => sortBy('case_type')} class="sortable typo-body type-column" data-sort={sortColumn === 'case_type' ? (sortAscending ? 'asc' : 'desc') : ''}>
          Type
        </th>
                        <th on:click={() => sortBy('retest_date')} class="sortable typo-body retest-date-column" data-sort={sortColumn === 'retest_date' ? (sortAscending ? 'asc' : 'desc') : ''}>
                  Retest Date
                </th>
        <th on:click={() => sortBy('is_active')} class="sortable typo-body active-column" data-sort={sortColumn === 'is_active' ? (sortAscending ? 'asc' : 'desc') : ''}>
        </th>

              </tr>
            </thead>
            <tbody>
              {#each filteredAssessmentRecords as record}
                <tr>
                  <td class="typo-body" title={formatDateTime(record.timestamp)}>
                    {formatDateTime(record.timestamp)}
                  </td>
                  <td class="typo-body" title={record.submitted_date ? formatDateTime(record.submitted_date) : '—'}>
                    {record.submitted_date ? formatDateTime(record.submitted_date) : '—'}
                  </td>

                  <td class="typo-body" title={record.referral_name || '—'}>
                    {#if record.referral_name && record.referral_id}
                      <a href="/worker?workerId={record.referral_id}" class="worker-link">
                        {record.referral_name}
                      </a>
                    {:else}
                      —
                    {/if}
                  </td>
                  <td class="typo-body" title={record.company || '—'}>
                    {record.company || '—'}
                  </td>
                  <td class="typo-body" title={record.role || '—'}>
                    {record.role || '—'}
                  </td>
                  <td class="typo-body" title={record.site || '—'}>
                    {record.site || '—'}
                  </td>
                  <td class="typo-body">
                    {#if record.severity || record.extra_json?.reportType !== undefined}
                      <div class="status-icon-container" title={getFFDStatusText(record)}>
                        <div class="status-icon-pill {getFFDStatusClass(record)}"></div>
                        <div class="status-icon {getFFDStatusClass(record)}">
                          {getFFDStatus(record)}
                        </div>
                      </div>
                    {:else}
                      <div class="status-icon-container" title="Assessment Not Submitted">
                        <div class="status-icon-pill unsubmitted"></div>
                        <div class="status-icon unsubmitted">
                          ?
                        </div>
                      </div>
                    {/if}
                  </td>
                  <td class="typo-body" title={record.stage || '—'}>
                    {record.stage || '—'}
                  </td>
                  <td class="typo-body type-column" title={record.case_type || '—'}>
                    {record.case_type || '—'}
                  </td>
                  <td class="typo-body retest-date-column" title={record.retest_date || '—'}>
                    {record.retest_date ? formatDate(record.retest_date) : '—'}
                  </td>
                  <td class="typo-body active-column">
                    <span class="active-status {record.is_active ? 'active' : 'inactive'}">
                      {record.is_active ? 'Active' : 'Inactive'}
                    </span>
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

<!-- Filter Modal -->
{#if showFilterModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body compact-filter-modal" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="modal-header compact">
        <h3>Filter Assessment Records</h3>
        <button class="close-button" on:click={() => showFilterModal = false}>×</button>
      </div>
      
      <div class="modal-content compact">
        <div class="filter-grid compact">
          <div class="filter-column">
            <div class="form-group compact">
              <label class="filter-label compact">Status</label>
              <input
                id="filter-severity"
                type="text"
                class="input-base compact"
                bind:value={filterCriteria.severity}
                placeholder="Status..."
              />
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Stage</label>
              <input
                id="filter-case-status"
                type="text"
                class="input-base compact"
                bind:value={filterCriteria.stage}
                placeholder="Stage..."
              />
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Type</label>
              <input
                id="filter-case-type"
                type="text"
                class="input-base compact"
                bind:value={filterCriteria.case_type}
                placeholder="Type..."
              />
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Worker Name</label>
              <input
                id="filter-worker"
                type="text"
                class="input-base compact"
                bind:value={filterCriteria.referral_name}
                placeholder="Worker name..."
              />
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Company</label>
              <input
                id="filter-company"
                type="text"
                class="input-base compact"
                bind:value={filterCriteria.company}
                placeholder="Company..."
              />
            </div>
          </div>

          <div class="filter-column">
            <div class="form-group compact">
              <label class="filter-label compact">Role</label>
              <input
                id="filter-role"
                type="text"
                class="input-base compact"
                bind:value={filterCriteria.role}
                placeholder="Role..."
              />
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Site</label>
              <input
                id="filter-site"
                type="text"
                class="input-base compact"
                bind:value={filterCriteria.site}
                placeholder="Site..."
              />
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Email</label>
              <input
                id="filter-email"
                type="text"
                class="input-base compact"
                bind:value={filterCriteria.email}
                placeholder="Email..."
              />
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Active Status</label>
              <select
                id="filter-active"
                class="input-base compact"
                bind:value={filterCriteria.is_active}
              >
                <option value="">All</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Date From</label>
              <input
                id="filter-date-from"
                type="date"
                class="input-base compact"
                bind:value={filterCriteria.date_from}
              />
            </div>

            <div class="form-group compact">
              <label class="filter-label compact">Date To</label>
              <input
                id="filter-date-to"
                type="date"
                class="input-base compact"
                bind:value={filterCriteria.date_to}
              />
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer compact">
        <button class="button small" on:click={clearFilters}>Clear All</button>
        <button class="button small" on:click={() => showFilterModal = false}>Cancel</button>
        <button class="button" on:click={() => { applyFilters(); showFilterModal = false; }}>Apply Filters</button>
      </div>
    </div>
  </div>
{/if}

<style>



  /* Content container styling */
  .content-container {
    max-width: 100% !important; /* Use full browser width */
  }

  /* Table section styling */
  .table-section {
    margin-bottom: 2rem;
    display: flex;
    flex-direction: column;
    width: 100%; /* Use full page container width */
    align-items: center;
  }

  /* Table header bar styling */
  .table-header-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    margin: 0 0 0.55rem 0;
    max-width: 100%; /* Use full width */
    margin-left: auto;
    margin-right: auto; /* Center the header bar */
  }

  /* Button group styling */
  .button-group {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  /* Search and filter group */
  .search-filter-group {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .search-filter-group .search-input {
    width: 300px;
  }

  /* Active filter button styling */
  .button.active {
    background-color: var(--color-primary-dark, #388e3c);
    box-shadow: 0 0 0 2px var(--color-primary-light, #e8f5e9);
  }

  /* Filter label styling - clean labels without (optional) indicators */
  .filter-label {
    display: block;
    margin-top: 0.1px;
    margin-bottom: 0.1px;
    font-weight: 600;
    color: #333;
    text-align: left;
  }

  /* Table container */
  .table-container {
    border: 1px solid #ddd;
    border-radius: 8px;
    max-height: 60vh;
    overflow-y: auto;
    overflow-x: auto; /* Allow horizontal scroll if needed */
    width: 100%; /* Use full width */
    margin: 0 auto; /* Center the table */
  }

  /* Custom scrollbar styling to match admin pages */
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

  /* Table styling */
  .employer-table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
  }

  /* Column headers - match dashboard page */
  .employer-table th {
    font-size: 0.7rem !important;
    font-weight: 600 !important;
    line-height: 1.1 !important;
  }

  /* Table body cells - vertical alignment only */
  .employer-table td {
    vertical-align: middle; /* Center content vertically */
  }

  /* Column width styling */
  .employer-table th,
  .employer-table td {
    padding: 4px 6px; /* Smaller padding */
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Date columns - narrow for date/time format like "03/09/2025, 20:05" */
  .employer-table th:nth-child(1),
  .employer-table td:nth-child(1),
  .employer-table th:nth-child(2),
  .employer-table td:nth-child(2) {
    width: 120px;
    min-width: 120px;
    max-width: 120px;
  }

  /* Type column - wider to show full header */
  .type-column {
    width: 80px;
    min-width: 80px;
    max-width: 80px;
  }

  /* Status column - wider for better visibility */
  .employer-table th:nth-child(7),
  .employer-table td:nth-child(7) {
    width: 80px;
    min-width: 80px;
    max-width: 80px;
  }

  /* Stage column - narrower than default */
  .employer-table th:nth-child(8),
  .employer-table td:nth-child(8) {
    width: 130px;
    min-width: 130px;
    max-width: 130px;
  }

  /* Retest Date column - wider to show full header */
  .retest-date-column {
    width: 100px;
    min-width: 100px;
    max-width: 100px;
  }

  /* Override typo-body class for table cells - more specific selector */
  .employer-table td.typo-body {
    font-size: 0.75rem !important;
    vertical-align: middle;
  }
  
  /* Keep table headers at 0.7rem to match dashboard */
  .employer-table th.typo-body {
    font-size: 0.7rem !important;
    vertical-align: middle;
  }

  /* Row height - minimum height to accommodate status circles */
  .employer-table tbody tr {
    min-height: 36px;
    height: 36px;
  }



  /* Active column - narrow for "Active"/"Inactive" */
  .active-column {
    width: 80px;
    min-width: 80px;
    max-width: 80px;
  }

  /* Loading and No Records */
  .loading,
  .no-records {
    text-align: center;
    padding: 2rem;
    color: #666;
  }

  .no-records {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
  }

  /* Severity Pills */
  .severity-pill {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
    text-transform: capitalize;
  }

  .severity-minor {
    background: #d4edda;
    color: #155724;
  }

  .severity-moderate {
    background: #fff3cd;
    color: #856404;
  }

  .severity-major {
    background: #f8d7da;
    color: #721c24;
  }

  /* FFD Status specific styling */
  .severity-pill.fit-for-duty {
    background: #d4edda;
    color: #155724;
  }

  .severity-pill.fit-with-precautions {
    background: #fff3cd;
    color: #856404;
  }

  .severity-pill.unfit-for-duty {
    background: #f8d7da;
    color: #721c24;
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

  /* Modal styling */
  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1.5rem 1.5rem 1rem 1.5rem;
    border-bottom: 1px solid #eee;
  }

  .modal-header h3 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 600;
  }

  .close-button {
    background: none;
    border: none;
    font-size: 1.5rem;
    cursor: pointer;
    color: #666;
    padding: 0;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
  }

  .close-button:hover {
    background: #f0f0f0;
    color: #333;
  }

  .modal-content {
    padding: 1.5rem;
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    padding: 1rem 1.5rem;
    border-top: 1px solid #eee;
    background: #f8f9fa;
  }

  .form-group {
    margin-bottom: 1rem;
  }

  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
  }

  /* Filter grid for modal */
  .filter-grid {
    display: flex;
    gap: 1.5rem;
    margin-bottom: 1rem;
  }
  
  .filter-column {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .form-group label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: 500;
    color: #333;
  }

  /* Compact filter modal styling */
  .compact-filter-modal {
    max-width: 800px;
    max-height: 80vh;
    overflow-y: auto;
  }

  .modal-header.compact {
    padding: 1rem 1.5rem 0.75rem 1.5rem;
  }

  .modal-header.compact h3 {
    font-size: 1.1rem;
  }

  .modal-content.compact {
    padding: 1rem 1.5rem;
  }

  .filter-grid.compact {
    gap: 1rem;
    margin-bottom: 0.5rem;
  }

  .filter-column {
    gap: 0.75rem;
  }

  .form-group.compact {
    margin-bottom: 0.75rem;
  }

  .filter-label.compact {
    margin-bottom: 0.25rem;
    font-size: 0.9rem;
  }

  .input-base.compact {
    padding: 0.5rem 0.75rem;
    font-size: 0.9rem;
    height: auto;
  }

  .modal-footer.compact {
    padding: 0.75rem 1.5rem;
  }

  /* Active Status Styling */
  .active-status {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.75rem;
    font-weight: 500;
    text-transform: capitalize;
  }

  .active-status.active {
    background: #d4edda;
    color: #155724;
  }

  .active-status.inactive {
    background: #f8d7da;
    color: #721c24;
  }

  /* Responsive Design */
  @media (max-width: 1200px) {
    .employer-table {
      font-size: 0.35rem; /* Even smaller font on smaller screens */
    }
    
    .employer-table th {
      font-size: 0.45rem; /* Readable headers on mobile */
    }
    
    .employer-table td,
    .employer-table td.typo-body,
    .employer-table th.typo-body {
      font-size: 0.35rem !important; /* Smaller body text on mobile */
    }
    
    .employer-table th,
    .employer-table td {
      padding: 2px 3px; /* Even smaller padding */
    }
  }

  @media (max-width: 768px) {
    .form-row {
      grid-template-columns: 1fr;
    }
    
    .content-container {
      padding: 1rem;
    }
    
    .employer-panel {
      padding: 1rem;
    }
  }

  /* Status Icon Styling */
  .status-icon-container {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
  }

  .status-icon-pill {
    position: absolute;
    width: 16px;
    height: 16px;
    border-radius: 16px;
    z-index: 1;
  }

  .status-icon-pill.fit-for-duty {
    background-color: #d4edda;
  }

  .status-icon-pill.fit-with-precautions {
    background-color: #fff3cd;
  }

  .status-icon-pill.unfit-for-duty {
    background-color: #f8d7da;
  }

  .status-icon-pill.unsubmitted {
    background-color: #e9ecef;
  }

  .status-icon {
    font-size: 0.8rem;
    font-weight: bold;
    z-index: 2;
    position: relative;
  }

  .status-icon.fit-for-duty {
    color: #28a745;
  }

  .status-icon.fit-with-precautions {
    color: #ffc107;
  }

  .status-icon.unfit-for-duty {
    color: #dc3545;
  }

  .status-icon.unsubmitted {
    color: #6c757d;
  }

  /* Worker link styling */
  .worker-link {
    color: var(--primary-color, #007bff);
    text-decoration: none;
    font-weight: 500;
    transition: color 0.2s ease;
  }

  .worker-link:hover {
    color: var(--primary-hover-color, #0056b3);
    text-decoration: underline;
  }
</style>