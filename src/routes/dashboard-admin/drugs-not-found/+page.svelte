<script lang="ts">
  import { onMount } from 'svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  interface DrugNotFound {
    id: number;
    name: string;
    date_submitted: string;
    submitted_by: number | null;
  }

  let records: DrugNotFound[] = [];
  let loading = true;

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

  function returnToDashboard() {
    window.location.href = '/dashboard-admin';
  }
</script>

<!-- Top Bar -->
<div class="top-bar">
  <h2 class="logo" style="margin-top: 0; font-size: 40px;">Drugs Not Found</h2>
  <button class="button" on:click={returnToDashboard}>Return to Dashboard</button>
</div>

<div class="content-container">
  {#if loading}
    <p>Loading...</p>
  {:else if records.length === 0}
    <p>No records found.</p>
  {:else}
    <table class="employer-table">
  <thead>
    <tr>
      <th class="typo-body">ID</th>
      <th class="typo-body">Drug Name</th>
      <th class="typo-body">Date Submitted</th>
      <th class="typo-body">Submitted By</th>
    </tr>
  </thead>
  <tbody>
    {#each records as record (record.id)}
      <tr>
        <td class="typo-body">{record.id}</td>
        <td class="typo-body">{record.name}</td>
        <td class="typo-body">{new Date(record.date_submitted).toLocaleString()}</td>
        <td class="typo-body">{record.submitted_by ?? 'N/A'}</td>
      </tr>
    {/each}
  </tbody>
</table>

  {/if}
</div>


