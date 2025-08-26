<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  
  export let data: any;
  
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  
  let providers: any[] = [];
  let clients: any[] = [];
  let providerClients: any[] = [];
  let loading = true;
  let showAssignModal = false;
  let selectedProvider = '';
  let selectedClient = '';
  let showSuccessDialog = false;
  let successMessage = '';

  // Confirmation dialog state
  let showConfirmDialog = false;
  let relationshipToRemove: { providerId: number; clientId: number } | null = null;

  // Sorting state
  let sortColumn = '';
  let sortAscending = true;

  onMount(() => {
    providers = data.providers || [];
    clients = data.clients || [];
    providerClients = data.providerClientRelationships || [];
    loading = false;
  });

  // Sorting function
  function sortBy(column: string) {
    if (sortColumn === column) {
      sortAscending = !sortAscending;
    } else {
      sortColumn = column;
      sortAscending = true;
    }
    
    // Apply sorting logic
    if (column === 'provider') {
      providerClients = [...providerClients].sort((a, b) => {
        const aVal = a.provider_name.toLowerCase();
        const bVal = b.provider_name.toLowerCase();
        return sortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });
    } else if (column === 'client') {
      providerClients = [...providerClients].sort((a, b) => {
        const aVal = a.client_name.toLowerCase();
        const bVal = b.client_name.toLowerCase();
        return sortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });
    } else if (column === 'assigned_date') {
      providerClients = [...providerClients].sort((a, b) => {
        const aDate = new Date(a.assigned_date).getTime();
        const bDate = new Date(b.assigned_date).getTime();
        return sortAscending ? aDate - bDate : bDate - aDate;
      });
    }
  }

  async function assignClient() {
    const res = await fetch(`${BASE_URL}/api/assignClientToProvider`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        provider_id: selectedProvider,
        client_id: selectedClient
      })
    });

    const msg = await res.text();
    
    if (res.ok) {
      successMessage = msg;
      showSuccessDialog = true;
      // Reset the form
      selectedProvider = '';
      selectedClient = '';
    } else {
      // For errors, still use alert for now (or we could create an error modal too)
      alert(`Error: ${msg}`);
    }
  }

  function confirmRemoveRelationship(providerId: number, clientId: number) {
    relationshipToRemove = { providerId, clientId };
    showConfirmDialog = true;
  }

  async function removeRelationship() {
    if (!relationshipToRemove) return;

    try {
      const res = await fetch(`${BASE_URL}/api/removeClientFromProvider`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ 
          provider_id: relationshipToRemove.providerId, 
          client_id: relationshipToRemove.clientId 
        })
      });

      if (res.ok) {
        // Refresh the page to show the updated relationships
        window.location.reload();
      } else {
        const errorMsg = await res.text();
        alert(`Failed to remove relationship: ${errorMsg}`);
      }
    } catch (error) {
      console.error('Error removing relationship:', error);
      alert('Error removing relationship');
    } finally {
      showConfirmDialog = false;
      relationshipToRemove = null;
    }
  }

  function cancelRemove() {
    showConfirmDialog = false;
    relationshipToRemove = null;
  }

  function closeSuccessDialog() {
    showSuccessDialog = false;
    successMessage = '';
    // Refresh the page to show the new relationship
    window.location.reload();
  }

  function getAdminLink(): string {
    return '/admin';
  }

</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => (window.location.href = getAdminLink())}>
      ← Admin
    </button>
  </div>
  <div class="logo"><span>Ready</span>Med<span>Go</span></div>
  <div class="top-bar-right">
    <button class="button" on:click={() => (window.location.href = '/login')}>Log Out</button>
  </div>
</div>

<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">Assign Clients to Providers</h2>

<div class="dropdowns-container">
  <div class="form-group">
    <label class="typo-body">Select Provider</label>
    <select bind:value={selectedProvider} class="input-base provider-select">
      <option value="">-- Choose --</option>
      {#each providers as p}
        <option value={p.id}>{p.company_name}</option>
      {/each}
    </select>
  </div>

  <div class="form-group">
    <label class="typo-body">Select Client</label>
    <select bind:value={selectedClient} class="input-base client-select">
      <option value="">-- Choose --</option>
      {#each clients as c}
        <option value={c.id}>{c.company_name}</option>
      {/each}
    </select>
  </div>
</div>

<div class="form-group">
  <button class="button" on:click={assignClient} disabled={!selectedProvider || !selectedClient}>
    Assign Client to Provider
  </button>
</div>

    <!-- PROVIDER-CLIENT RELATIONSHIPS TABLE -->
    <h2 class="typo-subtitle pt-5 pb-5">Provider Company - Client Company Relationships</h2>
    <div class="table-section">
      <div class="table-container">
        <table class="employer-table">
          <thead>
            <tr>
              <th on:click={() => sortBy('provider')} class="sortable typo-body" data-sort={sortColumn === 'provider' ? (sortAscending ? 'asc' : 'desc') : ''}>
                Provider
              </th>
              <th on:click={() => sortBy('client')} class="sortable typo-body" data-sort={sortColumn === 'client' ? (sortAscending ? 'asc' : 'desc') : ''}>
                Client
              </th>
              <th on:click={() => sortBy('assigned_date')} class="sortable typo-body" data-sort={sortColumn === 'assigned_date' ? (sortAscending ? 'asc' : 'desc') : ''}>
                Assigned Date
              </th>
              <th class="typo-body button-cell">Actions</th>
            </tr>
          </thead>
          <tbody>
            {#each providerClients as relationship (`${relationship.provider_id}-${relationship.client_id}`)}
              <tr>
                 <td class="typo-body">{relationship.provider_name}</td>
                 <td class="typo-body">{relationship.client_name}</td>
                                  <td class="typo-body">
                    {relationship.assigned_date ? new Date(relationship.assigned_date).toLocaleDateString() : 'N/A'}
                  </td>
                 <td class="button-cell">
                   <button class="button small danger" on:click={() => confirmRemoveRelationship(relationship.provider_id, relationship.client_id)}>
                     Remove
                   </button>
                 </td>
               </tr>
             {/each}
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<!-- Custom Confirmation Dialog -->
{#if showConfirmDialog}
  <div class="modal-backdrop" in:fade out:fade on:click={cancelRemove}>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }} on:click|stopPropagation>
      <h3 class="typo-subtitle">Confirm Removal</h3>
      <p class="typo-body">Are you sure you want to remove this provider-client relationship?</p>
      <div class="modal-buttons">
        <button class="button" on:click={cancelRemove}>Cancel</button>
        <button class="button danger" on:click={removeRelationship}>Remove</button>
      </div>
    </div>
  </div>
{/if}

<!-- Success Dialog -->
{#if showSuccessDialog}
  <div class="modal-backdrop" in:fade out:fade on:click={closeSuccessDialog}>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }} on:click|stopPropagation>
      <h3 class="typo-subtitle">Success!</h3>
      <p class="typo-body">{successMessage}</p>
      <div class="modal-buttons">
        <button class="button" on:click={closeSuccessDialog}>OK</button>
      </div>
    </div>
  </div>
{/if}

<!-- Add bottom padding to prevent content from being cut off by bottom bar -->
<div style="height: 100px;"></div>

<style>
  .table-section {
    margin-bottom: 2rem;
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

  .button-cell {
    text-align: right;
  }

  .danger {
    background-color: #dc3545;
    color: white;
  }

  .danger:hover {
    background-color: #c82333;
  }

  .dropdowns-container {
    display: flex;
    gap: 2rem;
    margin-bottom: 1.5rem;
  }

  .dropdowns-container .form-group {
    flex: 1;
    max-width: 300px;
  }

  .provider-select,
  .client-select {
    width: 100%;
  }

  /* Modal styles */
  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background-color: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-window {
    max-width: 400px;
    width: 90%;
  }

  .modal-window h3 {
    margin-top: 0;
    margin-bottom: 1rem;
  }

  .modal-window p {
    margin-bottom: 1.5rem;
  }

  .modal-buttons {
    display: flex;
    gap: 1rem;
    justify-content: flex-end;
  }

  .modal-buttons .button {
    min-width: 80px;
  }
</style>