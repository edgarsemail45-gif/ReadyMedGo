<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  export let data: { userCategory: string; isAdmin: boolean };

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  interface Enquiry {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    role: string;
    company: string;
    reason: string;
    message: string;
    submitted_at: string;
    completed: boolean;
  }

  let enquiries: Enquiry[] = [];
  let loading = true;
  let selectedRecords = new Set<number>();
  let showSuccessDialog = false;
  let successMessage = '';

  // Sorting state
  let sortColumn = '';
  let sortAscending = true;

  // Sorting function
  function sortBy(column: string) {
    if (sortColumn === column) {
      sortAscending = !sortAscending;
    } else {
      sortColumn = column;
      sortAscending = true;
    }
    
    // Apply sorting logic
    if (column === 'id') {
      enquiries = [...enquiries].sort((a, b) => {
        return sortAscending ? a.id - b.id : b.id - a.id;
      });
    } else if (column === 'name') {
      enquiries = [...enquiries].sort((a, b) => {
        const aName = `${a.first_name} ${a.last_name}`.toLowerCase();
        const bName = `${b.first_name} ${b.last_name}`.toLowerCase();
        return sortAscending ? aName.localeCompare(bName) : bName.localeCompare(aName);
      });
    } else if (column === 'email') {
      enquiries = [...enquiries].sort((a, b) => {
        const aVal = a.email.toLowerCase();
        const bVal = b.email.toLowerCase();
        return sortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });
    } else if (column === 'role') {
      enquiries = [...enquiries].sort((a, b) => {
        const aVal = a.role.toLowerCase();
        const bVal = b.role.toLowerCase();
        return sortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });
    } else if (column === 'company') {
      enquiries = [...enquiries].sort((a, b) => {
        const aVal = a.company.toLowerCase();
        const bVal = b.company.toLowerCase();
        return sortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });
    } else if (column === 'reason') {
      enquiries = [...enquiries].sort((a, b) => {
        const aVal = a.reason.toLowerCase();
        const bVal = b.reason.toLowerCase();
        return sortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });
    } else if (column === 'message') {
      enquiries = [...enquiries].sort((a, b) => {
        const aVal = a.message.toLowerCase();
        const bVal = b.message.toLowerCase();
        return sortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });
    } else if (column === 'submitted_at') {
      enquiries = [...enquiries].sort((a, b) => {
        const aDate = new Date(a.submitted_at).getTime();
        const bDate = new Date(b.submitted_at).getTime();
        return sortAscending ? aDate - bDate : bDate - aDate;
      });
    } else if (column === 'status') {
      enquiries = [...enquiries].sort((a, b) => {
        const aVal = a.completed ? 1 : 0;
        const bVal = b.completed ? 1 : 0;
        return sortAscending ? aVal - bVal : bVal - aVal;
      });
    }
  }

  onMount(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/enquiries/all`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch enquiries');
      enquiries = await res.json();
    } catch (error) {
      console.error('Error fetching enquiries:', error);
    } finally {
      loading = false;
    }
  });

  function returnToDashboard() {
    window.location.href = '/dashboard-admin';
  }

  function getAdminLink(): string {
    return '/admin';
  }

  function toggleRecordSelection(recordId: number) {
    if (selectedRecords.has(recordId)) {
      selectedRecords.delete(recordId);
    } else {
      selectedRecords.add(recordId);
    }
    selectedRecords = selectedRecords; // Trigger reactivity
  }

  function selectAllRecords() {
    if (selectedRecords.size === enquiries.length) {
      selectedRecords.clear();
    } else {
      enquiries.forEach(enquiry => selectedRecords.add(enquiry.id));
    }
    selectedRecords = selectedRecords; // Trigger reactivity
  }

  function getSelectedCount(): number {
    return selectedRecords.size;
  }

  function closeSuccessDialog() {
    showSuccessDialog = false;
    successMessage = '';
  }

  async function markSelectedAsCompleted(completed: boolean) {
    if (selectedRecords.size === 0) return;

    try {
      const res = await fetch(`${BASE_URL}/api/updateEnquiriesStatus`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          recordIds: Array.from(selectedRecords),
          completed: completed
        })
      });

      if (res.ok) {
        const result = await res.json();
        // Update the local records to reflect the changes
        enquiries = enquiries.map(enquiry => {
          if (selectedRecords.has(enquiry.id)) {
            return { ...enquiry, completed: completed };
          }
          return enquiry;
        });
        
        // Clear selection after successful update
        selectedRecords.clear();
        selectedRecords = selectedRecords; // Trigger reactivity
        
        // Show success message
        successMessage = result.message;
        showSuccessDialog = true;
      } else {
        const errorMsg = await res.text();
        successMessage = `Failed to update records: ${errorMsg}`;
        showSuccessDialog = true;
      }
    } catch (error) {
      console.error('Error updating records:', error);
      successMessage = 'Error updating records';
      showSuccessDialog = true;
    }
  }

</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => (window.location.href = getAdminLink())}>
      ← {data.userCategory === 'provider' ? 'Dashboard' : 'Admin'}
    </button>
  </div>
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">
      {data.userCategory === 'provider' ? 'Client Enquiries' : 'Submitted Enquiries'}
    </h2>
    
    {#if !loading && enquiries.length > 0}
      <div class="selection-controls">
        <div class="selection-info">
          <span class="typo-body">
            {getSelectedCount()} of {enquiries.length} records selected
          </span>
        </div>
        <div class="selection-actions">
          <button class="button small" on:click={selectAllRecords}>
            {selectedRecords.size === enquiries.length ? 'Deselect All' : 'Select All'}
          </button>
          {#if selectedRecords.size > 0}
            <button class="button small success" on:click={() => markSelectedAsCompleted(true)}>
              Mark as Actioned
            </button>
            <button class="button small warning" on:click={() => markSelectedAsCompleted(false)}>
              Mark as Unactioned
            </button>
          {/if}
        </div>
      </div>
    {/if}
    
  {#if loading}
    <p>Loading...</p>
  {:else if enquiries.length === 0}
    <p>No enquiries submitted yet.</p>
  {:else}
    <div class="table-container">
      <table class="employer-table">
      <thead>
        <tr>
          <th class="typo-body checkbox-header">
            <input 
              type="checkbox" 
              checked={selectedRecords.size === enquiries.length && enquiries.length > 0}
              on:change={selectAllRecords}
            />
          </th>
          <th on:click={() => sortBy('id')} class="sortable typo-body" data-sort={sortColumn === 'id' ? (sortAscending ? 'asc' : 'desc') : ''}>
            ID
          </th>
          <th on:click={() => sortBy('name')} class="sortable typo-body" data-sort={sortColumn === 'name' ? (sortAscending ? 'asc' : 'desc') : ''}>
            Name
          </th>
          <th on:click={() => sortBy('email')} class="sortable typo-body" data-sort={sortColumn === 'email' ? (sortAscending ? 'asc' : 'desc') : ''}>
            Email
          </th>
          <th on:click={() => sortBy('role')} class="sortable typo-body" data-sort={sortColumn === 'role' ? (sortAscending ? 'asc' : 'desc') : ''}>
            Role
          </th>
          <th on:click={() => sortBy('company')} class="sortable typo-body" data-sort={sortColumn === 'company' ? (sortAscending ? 'asc' : 'desc') : ''}>
            Company
          </th>
          <th on:click={() => sortBy('reason')} class="sortable typo-body" data-sort={sortColumn === 'reason' ? (sortAscending ? 'asc' : 'desc') : ''}>
            Reason
          </th>
          <th on:click={() => sortBy('message')} class="sortable typo-body" data-sort={sortColumn === 'message' ? (sortAscending ? 'asc' : 'desc') : ''}>
            Message
          </th>
          <th on:click={() => sortBy('submitted_at')} class="sortable typo-body" data-sort={sortColumn === 'submitted_at' ? (sortAscending ? 'asc' : 'desc') : ''}>
            Submitted At
          </th>
          <th on:click={() => sortBy('status')} class="sortable typo-body" data-sort={sortColumn === 'status' ? (sortAscending ? 'asc' : 'desc') : ''}>
            Status
          </th>
        </tr>
      </thead>
      <tbody>
        {#each enquiries as e (e.id)}
          <tr>
            <td class="typo-body checkbox-cell">
              <input 
                type="checkbox" 
                checked={selectedRecords.has(e.id)}
                on:change={() => toggleRecordSelection(e.id)}
              />
            </td>
            <td class="typo-body">{e.id}</td>
            <td class="typo-body">{e.first_name} {e.last_name}</td>
            <td class="typo-body">{e.email}</td>
            <td class="typo-body">{e.role}</td>
            <td class="typo-body">{e.company}</td>
            <td class="typo-body">{e.reason}</td>
            <td class="typo-body">{e.message}</td>
            <td class="typo-body">{new Date(e.submitted_at).toLocaleString()}</td>
            <td class="typo-body">
              <span class="status-badge {e.completed ? 'completed' : 'pending'}">
                {e.completed ? 'Actioned' : 'Pending'}
              </span>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    </div>
  {/if}
  </div>
</div>

 <!-- Add bottom padding to prevent content from being cut off by bottom bar -->
 <div style="height: 100px;"></div>

 <!-- Success/Error Dialog -->
 {#if showSuccessDialog}
   <div class="modal-backdrop" on:click={closeSuccessDialog} in:fade out:fade>
     <div class="modal-window" on:click|stopPropagation in:fly={{ y: -50, duration: 200 }} out:fly={{ y: -50, duration: 200 }}>
       <div class="modal-content">
         <p class="typo-body">{successMessage}</p>
       </div>
       <div class="modal-buttons">
         <button class="button" on:click={closeSuccessDialog}>OK</button>
       </div>
     </div>
   </div>
 {/if}
<style>
  /* Match dashboard table styling */
  .table-container {
    max-height: 60vh;
    overflow-y: auto;
    overflow-x: auto;
    border: 1px solid #ddd;
    border-radius: 8px;
    width: 1200px;
    margin: 0 auto;
  }

  /* Set table to fixed width for proper column sizing - match dashboard */
  .employer-table {
    width: 1200px !important;
    table-layout: fixed !important;
    border-collapse: collapse !important;
    border-spacing: 0 !important;
    font-size: 0.75rem !important;
  }

  /* Override typo-body class for table body cells - match dashboard */
  .employer-table td.typo-body {
    font-size: 0.75rem !important;
  }

  /* Table header styling - match dashboard */
  .employer-table th {
    padding: 6px 4px !important;
    font-size: 0.7rem !important;
    font-weight: 600 !important;
    line-height: 1.1 !important;
    text-align: left;
    white-space: normal !important;
    word-wrap: break-word !important;
    hyphens: auto !important;
    overflow: visible !important;
    box-sizing: border-box !important;
  }

  /* Override typo-body class for table headers - match dashboard */
  .employer-table th.typo-body {
    font-size: 0.7rem !important;
  }

  /* Table body cell styling - match dashboard */
  .employer-table td {
    padding: 6px 6px !important;
    white-space: nowrap !important;
    text-align: left;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    box-sizing: border-box !important;
  }

  /* Row height constraints - match dashboard */
  .employer-table tbody tr {
    min-height: 50px !important;
    max-height: 50px !important;
    height: 50px !important;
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

  /* Column header highlighting */
  .sortable {
    cursor: pointer;
    user-select: none;
  }

  .sortable:hover {
    background-color: #f5f5f5;
  }

  /* Firefox scrollbar styling */
  .table-container {
    scrollbar-width: thin;
    scrollbar-color: #c1c1c1 #f1f1f1;
  }

  /* Selection controls styling */
  .selection-controls {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
    padding: 1rem;
    background-color: #f8f9fa;
    border-radius: 8px;
    border: 1px solid #e9ecef;
  }

  .selection-info {
    font-weight: 500;
  }

  .selection-actions {
    display: flex;
    gap: 0.5rem;
  }

  /* Checkbox styling */
  .checkbox-header,
  .checkbox-cell {
    width: 50px;
    text-align: center;
  }

  .checkbox-header input[type="checkbox"],
  .checkbox-cell input[type="checkbox"] {
    width: 20px;
    height: 20px;
    cursor: pointer;
    accent-color: #007bff;
  }

  .checkbox-header input[type="checkbox"]:checked {
    accent-color: #007bff;
  }

  .checkbox-cell input[type="checkbox"]:checked {
    accent-color: #007bff;
  }

  /* Button styling */
  .success {
    background-color: #28a745;
    color: white;
  }

  .success:hover {
    background-color: #218838;
  }

  .warning {
    background-color: #ffc107;
    color: white;
  }

  .warning:hover {
    background-color: #e0a800;
  }

  /* Column widths for enquiries table */
  .employer-table th:nth-child(1),
  .employer-table td:nth-child(1) {
    width: 50px;
    text-align: center;
  }

  .employer-table th:nth-child(2),
  .employer-table td:nth-child(2) {
    width: 60px;
  }

  .employer-table th:nth-child(3),
  .employer-table td:nth-child(3) {
    width: 120px;
  }

  .employer-table th:nth-child(4),
  .employer-table td:nth-child(4) {
    width: 150px;
  }

  .employer-table th:nth-child(5),
  .employer-table td:nth-child(5) {
    width: 100px;
  }

  .employer-table th:nth-child(6),
  .employer-table td:nth-child(6) {
    width: 120px;
  }

  .employer-table th:nth-child(7),
  .employer-table td:nth-child(7) {
    width: 100px;
  }

  .employer-table th:nth-child(8),
  .employer-table td:nth-child(8) {
    width: 250px;
  }

  .employer-table th:nth-child(9),
  .employer-table td:nth-child(9) {
    width: 150px;
  }

  .employer-table th:nth-child(10),
  .employer-table td:nth-child(10) {
    width: 100px;
    text-align: center;
  }

  /* Status badge styling */
  .status-badge {
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    font-size: 0.7rem;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .status-badge.completed {
    background-color: #d4edda;
    color: #155724;
    border: 1px solid #c3e6cb;
  }

  .status-badge.pending {
    background-color: #fff3cd;
    color: #856404;
    border: 1px solid #ffeaa7;
  }

  /* Modal styling */
  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0, 0, 0, 0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
  }

  .modal-window {
    background: white;
    border-radius: 8px;
    padding: 2rem;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
  }

  .modal-content {
    margin-bottom: 1.5rem;
    text-align: center;
  }

  .modal-buttons {
    display: flex;
    justify-content: center;
    gap: 1rem;
  }

  /* Responsive table adjustments - match dashboard */
  @media (max-width: 1300px) {
    .table-container {
      width: 95vw !important;
      max-width: 95vw !important;
    }
    
    .employer-table {
      width: 95vw !important;
      font-size: 0.7rem !important;
    }
    
    .employer-table th {
      font-size: 0.7rem !important;
    }
    
    .employer-table th.typo-body {
      font-size: 0.7rem !important;
    }
  }

  /* Mobile responsiveness */
  @media (max-width: 768px) {
    .selection-controls {
      flex-direction: column;
      gap: 1rem;
      align-items: stretch;
    }

    .selection-actions {
      flex-direction: column;
    }

    .selection-actions .button {
      width: 100%;
    }

    .table-container {
      font-size: 0.65rem;
    }

    .employer-table {
      font-size: 0.65rem !important;
    }

    .employer-table th,
    .employer-table td {
      padding: 4px 2px !important;
      font-size: 0.65rem !important;
    }
  }
</style>

