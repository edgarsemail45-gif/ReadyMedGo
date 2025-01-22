<script lang="ts">
  import '/src/styles/style.css';
  import { onMount } from 'svelte';
  import { slide, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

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

  // The environment-based URL (fallback to localhost)
  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let searchQuery = '';
  let drugs: Drug[] = [];
  let allDrugs: Drug[] = [];
  let selectedDrugs: Drug[] = [];
  let interactionResults: Interaction[] = [];

  let showDropdown = false;
  let hasFetchedInteractions = false;
  let loadingInteractions = false;

  let idToNameMap: Map<number, string> = new Map();

  /************************************************
   * Custom 'height' function for animate:height
   ************************************************/
  function height(node: HTMLElement, param: any = {}, _update?: any) {
    // If Svelte is giving from/to DOMRects (an update)
    if (param.from && param.to) {
      return { duration: 0, css: () => '' }; // skip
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

  // Check if user is logged in on mount
  onMount(async () => {
    // Try hitting /api/protected
    const res = await fetch(`${BASE_URL}/api/protected`, {
      credentials: 'include'
    });
    if (!res.ok) {
      // Not logged in => redirect
      window.location.href = '/login';
      return;
    }
    window.addEventListener('click', handleGlobalClick);
    await fetchAllDrugs();
  });

  function handleGlobalClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.search-container')) {
      showDropdown = false;
    }
  }

  async function fetchAllDrugs() {
    try {
      const response = await fetch(`${BASE_URL}/api/search?query=`);
      if (!response.ok) {
        throw new Error(`Failed to fetch: ${response.statusText}`);
      }
      const data = await response.json();
      allDrugs = data.map((drug: { id: number; name: string }) => ({
        id: drug.id,
        name: drug.name
      }));
      idToNameMap = new Map(allDrugs.map((d) => [d.id, d.name]));
    } catch (error) {
      console.error('Error fetching all drugs:', error);
    }
  }

  async function searchDrugs() {
    if (!searchQuery.trim()) {
      // Show top 10, sorted alpha
      drugs = [...allDrugs]
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, 10);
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

  function selectDrug(drugName: string) {
    const drug = drugs.find((d) => d.name === drugName);
    if (!drug) return;
    if (!selectedDrugs.find((d) => d.id === drug.id)) {
      if (selectedDrugs.length < 5) {
        selectedDrugs = [...selectedDrugs, drug];
        searchQuery = '';
        drugs = [];
        showDropdown = false;
      } else {
        alert('You can only add up to 5 drugs.');
      }
    } else {
      alert(`${drugName} is already selected.`);
    }
  }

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
        } catch (error) {
          console.error(`Error fetching interactions for ${drugA} & ${drugB}:`, error);
        }
      }
    }

    loadingInteractions = false;
    hasFetchedInteractions = true;

    // Attempt to save to user’s history
    try {
      await fetch(`${BASE_URL}/api/history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          selectedDrugs: selectedDrugs.map((d) => d.name)
        })
      });
    } catch (err) {
      console.error('Error saving history:', err);
    }
  }

  function clearDrugs() {
    selectedDrugs = [];
    interactionResults = [];
    hasFetchedInteractions = false;
  }

  function removeDrug(drugId: number) {
    selectedDrugs = selectedDrugs.filter((d) => d.id !== drugId);
  }

  function getSeverityClass(level: string): string {
    const normalized = level.toLowerCase();
    switch (normalized) {
      case 'mild':
        return 'mild';
      case 'moderate':
        return 'moderate';
      case 'major':
      case 'severe':
        return 'severe';
      default:
        return 'unknown';
    }
  }
</script>

<div class="container">
  <div class="logo">
    <span>Ready</span>Med<span>Go</span>
  </div>

  <div style="position: absolute; top: 20px; right: 20px;">
    <button class="pill-button" on:click={() => (window.location.href = '/dashboard')}>
      Return to Dashboard
    </button>
  </div>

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

  {#if selectedDrugs.length > 0}
    <div class="selected-drugs" in:slide out:slide>
      <h3 class="blocky-header">Selected Drugs</h3>
      <ul>
        {#each selectedDrugs as drug (drug.id)}
          <li in:fly="{{ x: 40, duration: 250 }}" animate:height="{height}">
            {drug.name}
            <button on:click={() => removeDrug(drug.id)}>Remove</button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <div class="buttons">
    <button on:click={getInteractions}>Get Interactions</button>
    <button on:click={clearDrugs}>Clear</button>
  </div>

  {#if hasFetchedInteractions}
    <div class="interaction-results" in:slide out:slide>
      <h3 class="blocky-header">{interactionResults.length} Interactions Found</h3>
      <hr class="white-line" />

      {#if interactionResults.length > 0}
        <ul>
          {#each interactionResults as result, i (result.id)}
            <li in:fly={{ x: 40, duration: 250, delay: i * 75 }} animate:height="{height}">
              <div class="interaction-row">
                <span class="severity-pill {getSeverityClass(result.level)}">
                  {result.level}
                </span>
                <span class="drug-name">{idToNameMap.get(result.drug_a_id)}</span>
                <span class="arrow">↔</span>
                <span class="drug-name">{idToNameMap.get(result.drug_b_id)}</span>
              </div>
              <div class="applies-to">
                Applies to: {idToNameMap.get(result.drug_a_id)}, {idToNameMap.get(result.drug_b_id)}
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p>No interactions found.</p>
      {/if}
    </div>
  {/if}
</div>
