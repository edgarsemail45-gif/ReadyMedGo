<script lang="ts">
  import { onMount } from 'svelte';
  import { slide, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

  // Type definitions
  type Drug = {
    id: number;
    name: string;
  };

  interface Interaction {
    id: number;
    drug_a_id: number;
    drug_b_id: number;
    level: string;
    description?: string | null;
  }

  // Environment-based URL (fallback to localhost)
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  // Search & selection states
  let searchQuery = '';
  let drugs: Drug[] = [];
  let allDrugs: Drug[] = [];
  let selectedDrugs: Drug[] = [];

  // Fetched interactions for all pairs
  let interactionResults: Interaction[] = [];

  // UI flags
  let showDropdown = false;
  let hasFetchedInteractions = false;
  let loadingInteractions = false;

  // Map drug_id => drugName for display
  let idToNameMap = new Map<number, string>();

  /************************************************
   * Custom height transition function
   ************************************************/
  function height(
    node: HTMLElement,
    param: any = {},
    _update?: (t: number) => void
  ): { duration: number; css: (t: number) => string; easing?: any } {
    if (param.from && param.to) {
      return { duration: 0, css: () => '' };
    }
    const { duration = 300, easing = cubicOut } = param;
    const style = getComputedStyle(node);
    const initialHeight = parseFloat(style.height);
    return {
      duration,
      easing,
      css: (t: number) => `
        height: ${t * initialHeight}px;
        overflow: hidden;
      `
    };
  }

  /************************************************
   * Referral mode
   ************************************************/
  let referralToken: string | null = null;
  let referralContext: any = null;
  let showThanks = false;

  /************************************************
   * onMount: Determine mode and fetch drugs
   ************************************************/
  onMount(async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const refParam = urlParams.get('ref');
    if (refParam) {
      referralToken = refParam;
      // Validate referral token
      const refRes = await fetch(`${BASE_URL}/api/referralAuth?token=${referralToken}`);
      if (!refRes.ok) {
        alert('Invalid or expired referral link.');
        return;
      }
      referralContext = await refRes.json();
      // Skip normal login check in referral mode
      await fetchAllDrugs();
    } else {
      // Normal mode: verify user is logged in
      const res = await fetch(`${BASE_URL}/api/protected`, { credentials: 'include' });
      if (!res.ok) {
        window.location.href = '/login';
        return;
      }
      await fetchAllDrugs();
    }
    window.addEventListener('click', handleGlobalClick);
  });

  function handleGlobalClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.search-container')) {
      showDropdown = false;
    }
  }

  /************************************************
   * fetchAllDrugs => populate allDrugs + idToNameMap
   ************************************************/
  async function fetchAllDrugs() {
    try {
      const response = await fetch(`${BASE_URL}/api/search?query=`);
      if (!response.ok) {
        throw new Error(`Failed to fetch: ${response.statusText}`);
      }
      const data = await response.json();
      allDrugs = data.map((d: { id: number; name: string }) => ({
        id: d.id,
        name: d.name
      }));
      idToNameMap = new Map(allDrugs.map((d: Drug) => [d.id, d.name]));
    } catch (error) {
      console.error('Error fetching all drugs:', error);
    }
  }

  /************************************************
   * searchDrugs => filter allDrugs by query
   ************************************************/
  async function searchDrugs() {
    if (!searchQuery.trim()) {
      // Show top 10 alpha-sorted when empty
      drugs = [...allDrugs].sort((a: Drug, b: Drug) => a.name.localeCompare(b.name)).slice(0, 10);
      showDropdown = true;
      return;
    }
    try {
      const response = await fetch(
        `${BASE_URL}/api/search?query=${encodeURIComponent(searchQuery)}`
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch: ${response.statusText}`);
      }
      const data = await response.json();
      drugs = data
        .map((d: { id: number; name: string }) => ({ id: d.id, name: d.name }))
        .sort((a: Drug, b: Drug) => a.name.localeCompare(b.name));
      showDropdown = true;
    } catch (error) {
      console.error('Error searching drugs:', error);
    }
  }

  /************************************************
   * selectDrug => add to selectedDrugs
   ************************************************/
  function selectDrug(drugName: string) {
    const drug = drugs.find((d: Drug) => d.name === drugName);
    if (!drug) return;
    if (selectedDrugs.some((d: Drug) => d.id === drug.id)) {
      alert(`${drugName} is already selected.`);
      return;
    }
    if (selectedDrugs.length >= 5) {
      alert('You can only add up to 5 drugs.');
      return;
    }
    selectedDrugs = [...selectedDrugs, drug];
    searchQuery = '';
    drugs = [];
    showDropdown = false;
  }

  /************************************************
   * getInteractions => fetch for each pair
   * (auto-save in normal mode, skip if referral)
   ************************************************/
  async function getInteractions() {
    if (selectedDrugs.length < 2) {
      alert('Please select at least two drugs.');
      return;
    }
    loadingInteractions = true;
    hasFetchedInteractions = false;
    interactionResults = [];

    for (let i = 0; i < selectedDrugs.length; i++) {
      for (let j = i + 1; j < selectedDrugs.length; j++) {
        const drugA = selectedDrugs[i].name;
        const drugB = selectedDrugs[j].name;
        try {
          const response = await fetch(
            `${BASE_URL}/api/interactions?drug_a=${drugA}&drug_b=${drugB}`
          );
          if (!response.ok) {
            throw new Error('Failed to fetch interaction data.');
          }
          const pairInteractions = (await response.json()) as Interaction[];
          interactionResults = [...interactionResults, ...pairInteractions];
        } catch (err) {
          console.error(`Error fetching interactions for ${drugA} & ${drugB}:`, err);
        }
      }
    }

    loadingInteractions = false;
    hasFetchedInteractions = true;

    // If not in referral mode => auto-save to history
    if (!referralToken) {
      const batchPayload = interactionResults.map((itx: Interaction) => {
        const drugAName = idToNameMap.get(itx.drug_a_id) ?? 'UnknownA';
        const drugBName = idToNameMap.get(itx.drug_b_id) ?? 'UnknownB';
        return {
          selectedDrugs: `${drugAName},${drugBName}`,
          severity: itx.level
        };
      });
      try {
        const saveRes = await fetch(`${BASE_URL}/api/history/batch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(batchPayload)
        });
        if (!saveRes.ok) {
          const errData = await saveRes.json();
          console.error('Batch history save error:', errData.error);
        } else {
          console.log('Batch history save successful');
        }
      } catch (err) {
        console.error('Error saving batch history:', err);
      }
    }
  }

  /************************************************
   * clearDrugs => reset selections
   ************************************************/
  function clearDrugs() {
    selectedDrugs = [];
    interactionResults = [];
    hasFetchedInteractions = false;
  }

  /************************************************
   * removeDrug => remove from selectedDrugs
   ************************************************/
  function removeDrug(drugId: number) {
    selectedDrugs = selectedDrugs.filter((d: Drug) => d.id !== drugId);
  }

  /************************************************
   * getSeverityClass => return pill class from level
   ************************************************/
  function getSeverityClass(level: string): string {
    const normalized = level.toLowerCase();
    switch (normalized) {
      case 'mild': return 'mild';
      case 'moderate': return 'moderate';
      case 'major':
      case 'severe': return 'severe';
      default: return 'unknown';
    }
  }

  /************************************************
   * drugA / drugB => look up drug names from IDs
   ************************************************/
  function drugA(itx: Interaction): string {
    return idToNameMap.get(itx.drug_a_id) || 'UnknownA';
  }
  function drugB(itx: Interaction): string {
    return idToNameMap.get(itx.drug_b_id) || 'UnknownB';
  }

  /************************************************
   * submitReferral => saves interactions in referral mode
   ************************************************/
  async function submitReferral() {
    if (!referralToken) {
      alert('No referral token found.');
      return;
    }
    const batchPayload = interactionResults.map((itx: Interaction) => {
      const drugAName = idToNameMap.get(itx.drug_a_id) || 'UnknownA';
      const drugBName = idToNameMap.get(itx.drug_b_id) || 'UnknownB';
      return {
        selectedDrugs: `${drugAName},${drugBName}`,
        severity: itx.level
      };
    });
    try {
      const resp = await fetch(`${BASE_URL}/api/referralSubmit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: referralToken,
          interactions: batchPayload
        })
      });
      if (!resp.ok) {
        const errData = await resp.json();
        alert(errData.error || 'Error submitting referral');
        return;
      }
      showThanks = true;
    } catch (err) {
      console.error('Error submitting referral:', err);
      alert('Server error in referral submission');
    }
  }
</script>

{#if showThanks}
  <!-- Thank You Screen -->
  <div class="container">
    <h2>Thank You!</h2>
    <p>Your interactions have been submitted.</p>
  </div>
{:else}
  <div class="container">
    <div class="logo">
      <span>Ready</span>Med<span>Go</span>
    </div>

    {#if referralToken}
      <p>Referral mode active for {referralContext?.firstName || 'Employee'}.</p>
    {:else}
      <div style="position: absolute; top: 20px; right: 20px;">
        <button class="pill-button" on:click={() => (window.location.href = '/dashboard')}>
          Return to Dashboard
        </button>
      </div>
    {/if}

    <!-- Search input + dropdown -->
    <div class="search-container {showDropdown && drugs.length > 0 ? 'has-dropdown' : ''}">
      <input
        type="text"
        bind:value={searchQuery}
        placeholder="Search for drugs..."
        on:input={searchDrugs}
      />
      {#if showDropdown && drugs.length > 0}
        <ul class="dropdown" in:slide out:slide>
          {#each drugs as drug}
            <li on:click={() => selectDrug(drug.name)}>
              {drug.name}
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <!-- Selected drugs -->
    {#if selectedDrugs.length > 0}
      <div class="selected-drugs" in:slide out:slide>
        <h3 >Selected Drugs</h3>
        <ul>
          {#each selectedDrugs as drug (drug.id)}
            <li in:fly={{ x: 40, duration: 250 }} animate:height={height as any}>
              {drug.name}
              <button on:click={() => removeDrug(drug.id)}>Remove</button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    <!-- Action buttons -->
    <div class="buttons">
      <button on:click={getInteractions}>Get Interactions</button>
      <button on:click={clearDrugs}>Clear</button>
    </div>

    <!-- Interaction results -->
    {#if hasFetchedInteractions}
    <div class="interaction-results" in:slide out:slide>
      <h3>
        {interactionResults.length} {interactionResults.length === 1 ? 'Interaction Found' : 'Interactions Found'}
      </h3>
      <hr class="white-line" />
      {#if interactionResults.length > 0}
        <ul>
          {#each interactionResults as result, i (result.id)}
            <li in:fly={{ x: 40, duration: 250, delay: i * 75 }} animate:height={height as any}>
              <div class="interaction-row">
                <span class="severity-pill {getSeverityClass(result.level)}">
                  {result.level}
                </span>
                <span class="drug-name">{drugA(result)}</span>
                <span class="arrow">↔</span>
                <span class="drug-name">{drugB(result)}</span>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p>No interactions found.</p>
      {/if}
    </div>
  {/if}
  
    {#if referralToken}
      <!-- Always show the Submit button in referral mode, regardless of interactions -->
      <button on:click={submitReferral}>Submit</button>
    {/if}
  </div>
{/if}
<!-- No local <style> block needed; all relevant CSS is in style.css -->
