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
      if (!res.ok) {
        throw new Error('Failed to fetch records');
      }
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

<div class="top-bar">
<h2 class="logo" style="margin-top: 0; font-size: 40px;">Drugs Not Found</h2>
<button class="return-btn" on:click={returnToDashboard}>Return to Dashboard</button>
</div>

<div class="container">
{#if loading}
  <p>Loading...</p>
{:else}
  {#if records.length === 0}
    <p>No records found.</p>
  {:else}
    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>Name</th>
          <th>Date Submitted</th>
          <th>Submitted By</th>
        </tr>
      </thead>
      <tbody>
        {#each records as record}
          <tr>
            <td>{record.id}</td>
            <td>{record.name}</td>
            <td>{new Date(record.date_submitted).toLocaleString()}</td>
            <td>{record.submitted_by || 'N/A'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
{/if}
</div>

<style>
:global(html, body) {
  margin: 0;
  padding: 0;
}
.top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 25px;
  background-color: #06402B;
}
.page-header {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  background-color: #06402B;
  color: #ffffff;
  padding: 20px 40px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  z-index: 1000;
}
.blocky-header h1 {
  margin: 0;
  font-size: 40px;
}
.return-btn {
  background-color: #4caf50;
  color: #fff;
  border: none;
  border-radius: 10px;
  padding: 8px 16px;
  cursor: pointer;
  font-weight: bold;
  text-transform: uppercase;
}
.return-btn:hover {
  background-color: #81c784;
}
.container {
  position: relative;
}
table {
  width: 50%;
  border-collapse: collapse;
  margin-top: 0;
}
th, td {
  padding: 10px;
  border: 1px solid #ccc;
  text-align: left;
}
th:nth-child(3), td:nth-child(3),
th:nth-child(4), td:nth-child(4) {
  width: 150px;
}
</style>
