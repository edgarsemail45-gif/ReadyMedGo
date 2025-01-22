<script lang="ts">
  import '/src/styles/style.css';
  import { onMount } from 'svelte';

  interface HistoryRow {
    id: number;
    selected_drugs: string;
    timestamp: string;
  }

  // Environment-based URL
  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let historyRows: HistoryRow[] = [];

  onMount(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/history`, {
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to load history');
      } else {
        historyRows = data;
      }
    } catch (err) {
      console.error(err);
      alert('Server error fetching history');
    }
  });

  function goToTool() {
    window.location.href = '/tool';
  }
</script>

<div class="container">
  <h1 class="logo">Dashboard</h1>

  <button on:click={goToTool}>Go to D-D Interaction Tool</button>

  <h3>Your Past Interactions</h3>
  {#if historyRows.length > 0}
    <table style="margin: 20px auto; border-collapse: collapse;">
      <thead>
        <tr>
          <th style="padding: 8px; border-bottom: 1px solid #fff;">ID</th>
          <th style="padding: 8px; border-bottom: 1px solid #fff;">Selected Drugs</th>
          <th style="padding: 8px; border-bottom: 1px solid #fff;">Timestamp</th>
        </tr>
      </thead>
      <tbody>
        {#each historyRows as row}
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #ccc;">{row.id}</td>
            <td style="padding: 8px; border-bottom: 1px solid #ccc;">
              {row.selected_drugs}
            </td>
            <td style="padding: 8px; border-bottom: 1px solid #ccc;">
              {row.timestamp}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p>No history found yet.</p>
  {/if}
</div>
