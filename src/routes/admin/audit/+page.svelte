<script lang="ts">
  import { onMount } from 'svelte';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';
  export let data: { userCategory: string; isAdmin: boolean };

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let logs: any[] = [];
  let loading = true;
  let error = '';
  let searchTerm = '';

  // Date range state
  let startDate = '';
  let endDate = '';
  let useDateRange = false;

  let sortField = 'timestamp';
  let sortAsc = false;

  onMount(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/auditTrail`, {
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to load audit logs');
      logs = await res.json();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Unknown error';
    } finally {
      loading = false;
    }
  });

  function downloadCSV() {
  const headers = [
    'Timestamp',
    'Username',
    'User Company',
    'User Category',
    'Action',
    'Target',
    'Metadata'
  ];

  const rows = filteredLogs.map(log => [
    new Date(log.timestamp).toLocaleString(),
    log.username ?? '(worker)',
    log.user_company ?? '-',
    log.user_category ?? '-',
    log.action,
    `${log.target_table} #${log.target_id}`,
    JSON.stringify(log.metadata)
  ]);

  const csvContent =
    [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `audit_logs_${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

  function toggleSort(field: string) {
    if (field === sortField) {
      sortAsc = !sortAsc;
    } else {
      sortField = field;
      sortAsc = true;
    }
  }

  // Sort and filter logic
  $: filteredLogs = logs
    .filter(log => {
      const lowerSearch = searchTerm.toLowerCase();
      const isMatch = Object.values(log).some(val =>
        typeof val === 'string'
          ? val.toLowerCase().includes(lowerSearch)
          : typeof val === 'object'
          ? JSON.stringify(val).toLowerCase().includes(lowerSearch)
          : false
      );

      // Date range filtering
      let dateInRange = true;
      if (useDateRange && (startDate || endDate)) {
        const logDate = new Date(log.timestamp);
        
        if (startDate) {
          const start = new Date(startDate);
          dateInRange = dateInRange && logDate >= start;
        }
        
        if (endDate) {
          const end = new Date(endDate + 'T23:59:59'); // Include the entire end date
          dateInRange = dateInRange && logDate <= end;
        }
      }

      return isMatch && dateInRange;
    })
    .sort((a, b) => {
      const valA = a[sortField];
      const valB = b[sortField];

      if (valA == null) return sortAsc ? -1 : 1;
      if (valB == null) return sortAsc ? 1 : -1;

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortAsc ? valA - valB : valB - valA;
      }

      return 0;
    });

  function getAdminLink(): string {
    return '/admin';
  }

  function applyDateRange() {
    useDateRange = true;
  }

  function clearDateRange() {
    useDateRange = false;
    startDate = '';
    endDate = '';
  }

</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => (window.location.href = getAdminLink())}>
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
    <div class="card">
      <h2 class="typo-subtitle pb-5">Audit Trail</h2>
      <div class="table-section">
      <div class="table-header-bar">
        <input
          type="text"
          class="input-base search-input typo-body"
          placeholder="Search audit logs..."
          bind:value={searchTerm}
        />

        <div class="button-group">
          <div class="date-range-controls">
            <input
              type="date"
              class="input-base date-input typo-body"
              bind:value={startDate}
              placeholder="Start Date"
            />
            <span class="date-separator">to</span>
            <input
              type="date"
              class="input-base date-input typo-body"
              bind:value={endDate}
              placeholder="End Date"
            />
            <button class="button small wide-button" on:click={applyDateRange}>
              Apply Filter
            </button>
            {#if useDateRange}
              <button class="button small danger" on:click={clearDateRange}>
                Clear
              </button>
            {/if}
          </div>
          <button class="button small" on:click={downloadCSV}>
            Export Logs
          </button>
        </div>
      </div>

      <div class="table-container">
        {#if loading}
          <p class="typo-body">Loading audit logs...</p>
        {:else if error}
          <p class="typo-body" style="color: red">Error: {error}</p>
        {:else if filteredLogs.length === 0}
          <p class="typo-body">No audit entries found.</p>
        {:else}
          <table class="employer-table">
            <thead>
              <tr>
                <th on:click={() => toggleSort('timestamp')} class="sortable typo-body">
                  Time (AEST) {#if sortField === 'timestamp'}{sortAsc ? ' ▲' : ' ▼'}{/if}
                </th>
                <th on:click={() => toggleSort('username')} class="sortable typo-body">
                  User {#if sortField === 'username'}{sortAsc ? ' ▲' : ' ▼'}{/if}
                </th>
                <th on:click={() => toggleSort('user_company')} class="sortable typo-body">
                  User Company {#if sortField === 'user_company'}{sortAsc ? ' ▲' : ' ▼'}{/if}
                </th>
                <th on:click={() => toggleSort('user_category')} class="sortable typo-body">
                  User Category {#if sortField === 'user_category'}{sortAsc ? ' ▲' : ' ▼'}{/if}
                </th>
                <th on:click={() => toggleSort('action')} class="sortable typo-body">
                  Action {#if sortField === 'action'}{sortAsc ? ' ▲' : ' ▼'}{/if}
                </th>
                <th on:click={() => toggleSort('target_table')} class="sortable typo-body">
                  Target {#if sortField === 'target_table'}{sortAsc ? ' ▲' : ' ▼'}{/if}
                </th>
                <th class="typo-body">Details</th>
              </tr>
            </thead>
            <tbody>
              {#each filteredLogs as log}
                <tr>
                  <td class="typo-body">{new Date(log.timestamp).toLocaleString()}</td>
                  <td class="typo-body">{log.username ?? '(worker)'}</td>
                  <td class="typo-body">{log.user_company ?? '-'}</td>
                  <td class="typo-body">{log.user_category ?? '-'}</td>
                  <td class="typo-body font-semibold">{log.action}</td>
                  <td class="typo-body">{log.target_table} #{log.target_id}</td>
                  <td class="typo-body text-xs break-all">
                    <pre class="whitespace-pre-wrap">{JSON.stringify(log.metadata, null, 2)}</pre>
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

<style>
  .content-container {
    padding: 8rem 20px 100px 20px !important; /* Top: 8rem for top bar, Right: 20px, Bottom: 100px, Left: 20px */
    max-width: 1200px;
    margin: 0 auto;
  }

  /* Force top spacing with more specific selector */
  div.content-container {
    padding-top: 8rem !important;
    margin-top: 0 !important;
  }

  .employer-panel {
    background: white;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
    padding: 30px;
  }

  .card {
    background: #f8f9fa;
    border: 1px solid #e9ecef;
    border-radius: 8px;
    padding: 25px;
    margin-bottom: 25px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  /* Table container with fixed height and scrollbar */
  .table-section {
    max-height: 70vh;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .table-container {
    max-height: 60vh;
    overflow-y: auto;
    overflow-x: auto;
    border: 1px solid #ddd;
    border-radius: 8px;
  }

  /* Custom scrollbar styling */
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

  .date-range-controls {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-right: 1rem;
    flex-wrap: nowrap;
  }

  .date-input {
    max-width: 140px;
    font-size: 0.85rem;
  }

  .date-separator {
    font-size: 0.85rem;
    color: #666;
    font-weight: 500;
  }

  .button-group {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .sortable {
    cursor: pointer;
    user-select: none;
  }

  .sortable:hover {
    background-color: #f5f5f5;
  }

  /* Make the time field wider to accommodate date time values */
  .employer-table th:first-child,
  .employer-table td:first-child {
    min-width: 180px;
    width: 180px;
  }

  /* Wide button for Apply Filter */
  .wide-button {
    min-width: 120px;
    white-space: nowrap;
  }

  /* Ensure table has minimum width for horizontal scroll */
  .employer-table {
    min-width: 1200px;
  }
</style>
