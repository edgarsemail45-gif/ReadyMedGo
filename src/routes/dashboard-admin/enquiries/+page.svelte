<script lang="ts">
  import { onMount } from 'svelte';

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
  }

  let enquiries: Enquiry[] = [];
  let loading = true;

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
</script>

<!-- Top Bar -->
<div class="top-bar">
  <h2 class="logo" style="margin-top: 0; font-size: 40px;">Enquiries</h2>
  <button class="button" on:click={returnToDashboard}>Return to Dashboard</button>
</div>

<div class="content-container">
  {#if loading}
    <p>Loading...</p>
  {:else if enquiries.length === 0}
    <p>No enquiries submitted yet.</p>
  {:else}
    <table class="employer-table">
      <thead>
        <tr>
          <th class="typo-body">ID</th>
          <th class="typo-body">Name</th>
          <th class="typo-body">Email</th>
          <th class="typo-body">Role</th>
          <th class="typo-body">Company</th>
          <th class="typo-body">Reason</th>
          <th class="typo-body">Message</th>
          <th class="typo-body">Submitted At</th>
        </tr>
      </thead>
      <tbody>
        {#each enquiries as e (e.id)}
          <tr>
            <td class="typo-body">{e.id}</td>
            <td class="typo-body">{e.first_name} {e.last_name}</td>
            <td class="typo-body">{e.email}</td>
            <td class="typo-body">{e.role}</td>
            <td class="typo-body">{e.company}</td>
            <td class="typo-body">{e.reason}</td>
            <td class="typo-body">{e.message}</td>
            <td class="typo-body">{new Date(e.submitted_at).toLocaleString()}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>
