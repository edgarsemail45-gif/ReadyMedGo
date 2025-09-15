<script lang="ts">
  import { onMount } from 'svelte';
  let editedRows = new Map<number, Record<string, any>>();
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  const tableOptions = [
    'brands',
    'drugs',
    'drugs_not_found',
    'generics',
    'assessments',
    'interactions',
    'referrals',
    'users'
  ];

  let selectedTable = 'drugs';
  let rows: any[] = [];
  let newRecord: Record<string, any> = {};
  let loading = false;
  let error: string | null = null;

  onMount(fetchTable);

  async function fetchTable() {
    loading = true;
    error = null;
    rows = [];
    try {
      const res = await fetch(`${BASE_URL}/api/tables/${selectedTable}`, {
        credentials: 'include'
      });
      if (!res.ok) {
        error = `Failed to load ${selectedTable}`;
        return;
      }
      rows = await res.json();
      // initialize newRecord (all columns except id)
      newRecord = {};
      if (rows.length > 0) {
        Object.keys(rows[0]).forEach((col) => {
          if (col !== 'id') newRecord[col] = '';
        });
      }
    } catch (err) {
      console.error(err);
      error = 'Server error';
    } finally {
      loading = false;
    }
  }

  async function saveAll() {
    for (const [id, updated] of editedRows) {
      for (const [field, value] of Object.entries(updated)) {
        if (field !== 'id') {
          await updateField(id, field, value);
        }
      }
    }
    editedRows.clear();
    alert('Changes saved.');
  }

  async function updateField(id: number, field: string, value: any) {
    try {
      const res = await fetch(`${BASE_URL}/api/tables/${selectedTable}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id, field, value })
      });
      if (!res.ok) {
        alert(`Failed to update field "${field}"`);
      }
    } catch (err) {
      console.error(err);
      alert('Error updating field');
    }
  }

  function handleEdit(e: FocusEvent, row: any, field: string) {
    const el = e.target as HTMLElement;
    const newValue = el.textContent?.trim();
    if (newValue !== undefined && newValue !== row[field]) {
      if (!editedRows.has(row.id)) {
        editedRows.set(row.id, {});
      }
      editedRows.get(row.id)![field] = newValue;
      row[field] = newValue; // update UI immediately
      editedRows = new Map(editedRows); // trigger reactivity
    }
  }

  async function deleteRow(id: number) {
    if (!confirm('Really delete this record?')) return;
    const res = await fetch(
      `${BASE_URL}/api/tables/${selectedTable}/${id}`,
      {
        method: 'DELETE',
        credentials: 'include'
      }
    );
    if (res.ok) {
      rows = rows.filter((r) => r.id !== id);
    } else {
      alert('Delete failed');
    }
  }

  async function createRow() {
    // only send columns that exist on this table
    const payload = { ...newRecord };
    const res = await fetch(
      `${BASE_URL}/api/tables/${selectedTable}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      }
    );
    if (res.ok) {
      const created = await res.json();
      rows = [created, ...rows];
      Object.keys(newRecord).forEach((k) => (newRecord[k] = ''));
    } else {
      const { error: message } = await res.json();
      alert(`Create failed: ${message}`);
    }}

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
    <button class="button" on:click={handleLogout}>Log Out</button>
  </div>
</div>

<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">Admin Tables</h2>
  <div class="table-section">
    <div class="table-header-bar">
      <div class="button-group">
        <select
          bind:value={selectedTable}
          on:change={fetchTable}
          class="input-base search-input typo-body"
        >
          {#each tableOptions as table}
            <option value={table}>{table}</option>
          {/each}
        </select>
      </div>
      <div class="button-group" style="gap: 0.5rem;">
        <button
          on:click={saveAll}
          disabled={editedRows.size === 0}
          class="button small"
        >
          Save Changes ({editedRows.size})
        </button>
      </div>
    </div>

        {#if loading}
      <p class="typo-body">Loading...</p>
    {:else if error}
      <p class="typo-body" style="color: red">{error}</p>
    {:else if rows.length === 0}
      <p class="typo-body">No data found in this table.</p>
    {:else}
      <div class="table-container">
        <table class="employer-table">
          <thead>
            <tr>
              {#each Object.keys(rows[0]) as col}
                <th class="typo-body">{col}</th>
              {/each}
              <th class="typo-body">Actions</th>
            </tr>
            <!-- New‐record row -->
            <tr>
              {#each Object.keys(rows[0]) as col}
                {#if col === 'id'}
                  <td></td>
                {:else}
                  <td>
                    <input
                      class="input-base access-input typo-body"
                      bind:value={newRecord[col]}
                      placeholder={`New ${col}`}
                    />
                  </td>
                {/if}
              {/each}
              <td>
                <button class="button small" on:click={createRow}>
                  Add
                </button>
              </td>
            </tr>
          </thead>
          <tbody>
            {#each rows as row}
              <tr>
                {#each Object.entries(row) as [field, value]}
                  <td
                    contenteditable={field !== 'id'}
                    on:blur={(e) => handleEdit(e, row, field)}
                    class="typo-body"
                  >
                    {value}
                  </td>
                {/each}
                <td>
                  <button
                    class="button small delete-button"
                    on:click={() => deleteRow(row.id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
  </div>
</div>

<!-- Add bottom padding to prevent content from being cut off by bottom bar -->
<div style="height: 100px;"></div>

<style>
  /* Table container with fixed height and scrollbar */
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

  .button-group {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .employer-table {
    width: 100%;
    min-width: 800px; /* Ensure minimum width for readability */
  }

  .delete-button {
    background-color: #dc3545;
    color: white;
  }

  .delete-button:hover {
    background-color: #c82333;
  }
</style>