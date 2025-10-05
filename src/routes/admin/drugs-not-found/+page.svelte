<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  interface DrugNotFound {
    id: number;
    name: string;
    date_submitted: string;
    submitted_by: number | null;
    completed: boolean;
  }

  let records: DrugNotFound[] = [];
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
      records = [...records].sort((a, b) => {
        return sortAscending ? a.id - b.id : b.id - a.id;
      });
    } else if (column === 'name') {
      records = [...records].sort((a, b) => {
        const aVal = a.name.toLowerCase();
        const bVal = b.name.toLowerCase();
        return sortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });
    } else if (column === 'date_submitted') {
      records = [...records].sort((a, b) => {
        const aDate = new Date(a.date_submitted).getTime();
        const bDate = new Date(b.date_submitted).getTime();
        return sortAscending ? aDate - bDate : bDate - aDate;
      });
    } else if (column === 'submitted_by') {
      records = [...records].sort((a, b) => {
        const aVal = a.submitted_by ?? 0;
        const bVal = b.submitted_by ?? 0;
        return sortAscending ? aVal - bVal : bVal - aVal;
      });
    } else if (column === 'status') {
      records = [...records].sort((a, b) => {
        const aVal = a.completed ? 1 : 0;
        const bVal = b.completed ? 1 : 0;
        return sortAscending ? aVal - bVal : bVal - aVal;
      });
    }
  }

  onMount(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/drugsNotFound/all`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch records');
      records = await res.json();
    } catch (error) {
      console.error('Error fetching drugs not found:', error);
    } finally {
      loading = false;
    }
  });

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
    if (selectedRecords.size === records.length) {
      selectedRecords.clear();
    } else {
      records.forEach(record => selectedRecords.add(record.id));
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
      const res = await fetch(`${BASE_URL}/api/updateDrugsNotFoundStatus`, {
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
        records = records.map(record => {
          if (selectedRecords.has(record.id)) {
            return { ...record, completed: completed };
          }
          return record;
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
      ← Admin
    </button>
  </div>
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">Drugs Not Found</h2>
    
    {#if !loading && records.length > 0}
      <div class="selection-controls">
        <div class="selection-info">
          <span class="typo-body">
            {getSelectedCount()} of {records.length} records selected
          </span>
        </div>
                 <div class="selection-actions">
           <button class="button small" on:click={selectAllRecords}>
             {selectedRecords.size === records.length ? 'Deselect All' : 'Select All'}
           </button>
           {#if selectedRecords.size > 0}
             <button class="button small success" on:click={() => markSelectedAsCompleted(true)}>
               Mark as Completed
             </button>
             <button class="button small warning" on:click={() => markSelectedAsCompleted(false)}>
               Mark as Uncompleted
             </button>
           {/if}
         </div>
      </div>
    {/if}
    
  {#if loading}
    <p>Loading...</p>
  {:else if records.length === 0}
    <p>No records found.</p>
  {:else}
    <div class="table-container">
      <table class="employer-table">
  <thead>
    <tr>
      <th class="typo-body checkbox-header">
        <input 
          type="checkbox" 
          checked={selectedRecords.size === records.length && records.length > 0}
          on:change={selectAllRecords}
        />
      </th>
             <th on:click={() => sortBy('id')} class="sortable typo-body" data-sort={sortColumn === 'id' ? (sortAscending ? 'asc' : 'desc') : ''}>
                ID
              </th>
              <th on:click={() => sortBy('name')} class="sortable typo-body" data-sort={sortColumn === 'name' ? (sortAscending ? 'asc' : 'desc') : ''}>
                Name
              </th>
              <th on:click={() => sortBy('date_submitted')} class="sortable typo-body" data-sort={sortColumn === 'date_submitted' ? (sortAscending ? 'asc' : 'desc') : ''}>
                Date Submitted
              </th>
              <th on:click={() => sortBy('submitted_by')} class="sortable typo-body" data-sort={sortColumn === 'submitted_by' ? (sortAscending ? 'asc' : 'desc') : ''}>
                Submitted By
              </th>
              <th on:click={() => sortBy('status')} class="sortable typo-body" data-sort={sortColumn === 'status' ? (sortAscending ? 'asc' : 'desc') : ''}>
                Status
              </th>
    </tr>
  </thead>
  <tbody>
    {#each records as record (record.id)}
      <tr>
        <td class="typo-body checkbox-cell">
          <input 
            type="checkbox" 
            checked={selectedRecords.has(record.id)}
            on:change={() => toggleRecordSelection(record.id)}
          />
        </td>
                 <td class="typo-body">{record.id}</td>
         <td class="typo-body">{record.name}</td>
         <td class="typo-body">{new Date(record.date_submitted).toLocaleString()}</td>
         <td class="typo-body">{record.submitted_by ?? 'N/A'}</td>
         <td class="typo-body">
           <span class="status-badge {record.completed ? 'completed' : 'pending'}">
             {record.completed ? 'Completed' : 'Pending'}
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




