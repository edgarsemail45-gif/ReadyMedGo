<script lang="ts">
  import { onMount } from 'svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let clinicians: any[] = [];
  let searchTerm = '';

  onMount(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/clinicianCases`, { credentials: 'include' });
      if (!res.ok) throw new Error('Clinician fetch failed');
      clinicians = await res.json();
    } catch (err) {
      alert('Error loading clinical cases');
      console.error(err);
    }
  });

  function formatDate(dateStr: string) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, '0')}-${(d.getMonth() + 1)
      .toString()
      .padStart(2, '0')}-${d.getFullYear()}`;
  }

    function formatDrugList(drugs: any) {
      if (Array.isArray(drugs)) return drugs.length ? drugs.join('; ') : '—';
      if (typeof drugs === 'string') return drugs || '—';
      return '—';
    }


  $: filtered = clinicians.filter(c => {
    const search = searchTerm.toLowerCase();
    return (
      (c.full_name?.toLowerCase() ?? '').includes(search) ||
      (c.company?.toLowerCase() ?? '').includes(search) ||
      (c.status?.toLowerCase() ?? '').includes(search)
    );
  });
</script>

<div class="top-bar">

  <div class="logo centered">
    <div class="logo" style="margin-right: 90px">
      <img src="/logo.svg" alt="ReadyMedGo" class="logo-image" />
    </div>
  </div>
  <button class="button" on:click={() => (window.location.href = '/login')}>Log Out</button>
</div>

<div class="content-container">
  <div class="employer-panel">
    <div class="table-header-bar">
      <input
        type="text"
        placeholder="Search clinical cases..."
        bind:value={searchTerm}
        class="input-base search-input typo-body"
      />
    </div>
    <table class="employer-table">
    <thead>
      <tr>
        <th class="typo-body">Full Name</th>
        <th class="typo-body">Status</th>
        <th class="typo-body">Test Date</th>
        <th class="typo-body">Drugs Entered</th>
        <th class="typo-body">Recent Drugs</th>
        <th class="typo-body">Fitness</th>
        <th class="typo-body">Date of Birth</th>
        <th class="typo-body">Company</th>
      </tr>
    </thead>
    <tbody>
      {#each filtered as c}
        <tr>
          <td class="typo-body">{c.full_name}</td>
          <td class="typo-body">{c.status}</td>
          <td class="typo-body">{formatDate(c.test_date)}</td>
          <td class="drugs-entered typo-body">{formatDrugList(c.drugs_entered)}</td>
          <td class="recent-drugs typo-body">{formatDrugList(c.recent_drugs)}</td>
          <td class="typo-body">{c.fitness_status}</td>
          <td class="typo-body">{formatDate(c.date_of_birth)}</td>
          <td class="typo-body">{c.company}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  </div>
</div>

