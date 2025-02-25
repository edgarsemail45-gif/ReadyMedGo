<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly, slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

  // Type definitions
  interface Drug {
    id: number;
    name: string;
  }

  interface Interaction {
    id: number;
    drug_a_id: number;
    drug_b_id: number;
    level: string;
    description?: string | null;
  }

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  // Search & selection states
  let searchQuery = '';
  let drugs: Drug[] = [];
  let allDrugs: Drug[] = [];
  let selectedDrugs: Drug[] = [];

  // Interactions
  let interactionResults: Interaction[] = [];

  // UI flags
  let showDropdown = false;
  let loadingInteractions = false;
  let hasFetchedInteractions = false; // declared only once now

  // Map drug_id => drugName for display
  let idToNameMap = new Map<number, string>();

  /************************************************
   * height transition
   ************************************************/
  function height(
    node: HTMLElement,
    { duration = 300, easing = cubicOut } = {}
  ) {
    const style = getComputedStyle(node);
    const initialHeight = parseFloat(style.height) || 0;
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
   * "Drug Not Found?" Modal
   ************************************************/
  let showDrugNotFoundModal = false;
  let newDrugName = '';
  let showSuccessMessage = false;

  function openDrugNotFoundModal() {
    showDrugNotFoundModal = true;
  }
  function closeDrugNotFoundModal() {
    showDrugNotFoundModal = false;
    newDrugName = '';
  }

  async function submitNewDrug() {
  try {
    const payload = { 
      name: newDrugName, 
      submitted_by: referralContext?.referralId || null  // adjust as needed for the submitting user's ID
    };
    const res = await fetch(`${BASE_URL}/api/drugsNotFound`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errData = await res.json();
      alert(errData.error || 'Error submitting drug not found');
      return;
    }
    showSuccessMessage = true;
    showDrugNotFoundModal = false;
    newDrugName = '';
    setTimeout(() => {
      showSuccessMessage = false;
    }, 2000);
  } catch (err) {
    console.error('Error submitting new drug:', err);
    alert('Server error submitting new drug');
  }
}

  /************************************************
   * onMount: Determine mode & fetch all drugs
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
    const drugResponse = await fetch(`${BASE_URL}/api/search?query=`);
    const brandResponse = await fetch(`${BASE_URL}/api/brandSearch?query=`);
    
    if (!drugResponse.ok || !brandResponse.ok) {
      throw new Error('Failed to fetch initial data');
    }
    
    const drugData = await drugResponse.json();
    const brandData = await brandResponse.json();
    
    // Merge the arrays (assuming both endpoints return objects with id and name)
    allDrugs = [...drugData, ...brandData].map((d: { id: number; name: string }) => ({
      id: d.id,
      name: d.name
    }));
    
    idToNameMap = new Map(allDrugs.map((d) => [d.id, d.name]));
  } catch (error) {
    console.error('Error fetching all drugs and brands:', error);
  }
}

  /************************************************
   * searchDrugs => filter allDrugs by query
   ************************************************/
   async function searchDrugs() {
  if (!searchQuery.trim()) {
    drugs = [...allDrugs]
      .sort((a: Drug, b: Drug) => a.name.localeCompare(b.name))
      .slice(0, 10);
    showDropdown = true;
    return;
  }
  try {
    // Fetch drugs
    const drugResponse = await fetch(
      `${BASE_URL}/api/search?query=${encodeURIComponent(searchQuery)}`
    );
    if (!drugResponse.ok) {
      throw new Error(`Drugs fetch failed: ${drugResponse.statusText}`);
    }
    const drugData: { id: number; name: string }[] = await drugResponse.json();

    // Fetch brands
    const brandResponse = await fetch(
      `${BASE_URL}/api/brandSearch?query=${encodeURIComponent(searchQuery)}`
    );
    if (!brandResponse.ok) {
      throw new Error(`Brands fetch failed: ${brandResponse.statusText}`);
    }
    const brandData: { id: number; name: string }[] = await brandResponse.json();

    // Merge and sort the results
    drugs = [...drugData, ...brandData].sort((a, b) => a.name.localeCompare(b.name));
    showDropdown = true;
  } catch (error) {
    console.error('Error searching drugs and brands:', error);
  }
}


  /************************************************
   * selectDrug => add to selectedDrugs
   ************************************************/
  function selectDrug(drugName: string) {
    const drug = drugs.find((d) => d.name === drugName);
    if (!drug) return;
    if (selectedDrugs.some((sel) => sel.id === drug.id)) {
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
      const batchPayload = interactionResults.map((itx) => {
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
        }
      } catch (err) {
        console.error('Error saving batch history:', err);
      }
    }
  }

  /************************************************
   * clearDrugs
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
    selectedDrugs = selectedDrugs.filter((d) => d.id !== drugId);
  }

  /************************************************
   * Utility: pill classes & naming
   ************************************************/
  function getSeverityClass(level: string) {
    const normalized = level.toLowerCase();
    if (normalized === 'major') return 'Major';
    if (normalized === 'moderate') return 'Moderate';
    if (normalized === 'minor') return 'Minor';
    return 'unknown';
  }

  function drugA(itx: Interaction) {
    return idToNameMap.get(itx.drug_a_id) || 'UnknownA';
  }
  function drugB(itx: Interaction) {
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
    const batchPayload = interactionResults.map((itx) => {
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
    <!-- Button in the top-left corner of the page (absolute) -->
    <button class="drug-not-found-btn" on:click={openDrugNotFoundModal}>
      Drug Not Found?
    </button>

    <!-- Optional success message (centered) -->
    {#if showSuccessMessage}
      <div class="success-message">
        <p>Success!</p>
      </div>
    {/if}

    <div class="logo">
      <span>Ready</span>Med<span>Go</span>
    </div>

    {#if referralToken}
      <p>Referral mode active for {referralContext?.firstName || 'Employee'}.</p>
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
        <h3>Selected Drugs</h3>
        <ul>
          {#each selectedDrugs as drug (drug.id)}
            <li in:fly={{ x: 40, duration: 250 }} animate:height={height}>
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
          {interactionResults.length}
          {interactionResults.length === 1 ? ' Interaction Found' : ' Interactions Found'}
        </h3>
        <hr class="white-line" />
        {#if interactionResults.length > 0}
          <ul>
            {#each interactionResults as result, i (result.id)}
              <li in:fly={{ x: 40, duration: 250, delay: i * 75 }} animate:height={height}>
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
      <button on:click={submitReferral}>Submit</button>
    {/if}
  </div>
{/if}

<!-- Modal for "Drug Not Found?" -->
{#if showDrugNotFoundModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="modal-window" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>Request New Drug</h3>
      <input
        type="text"
        bind:value={newDrugName}
        placeholder="Enter drug name..."
      />
      <div class="modal-buttons">
        <button class="small-button" on:click={submitNewDrug}>Submit</button>
        <button class="small-button secondary" on:click={closeDrugNotFoundModal}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Button in top-left corner */
  .drug-not-found-btn {
    position: absolute;
    top: 20px;
    left: 20px;
    background-color: #4caf50;
    color: #fff;
    border: none;
    border-radius: 10px;
    padding: 8px 16px;
    cursor: pointer;
    font-weight: bold;
    text-transform: uppercase;
    z-index: 999;
  }
  .drug-not-found-btn:hover {
    background-color: #81c784;
  }

  .success-message {
    background-color: #c8ffc8;
    color: #06402B;
    text-align: center;
    padding: 6px 12px;
    border-radius: 8px;
    max-width: 150px;
    margin: 0 auto 10px;
    font-weight: bold;
  }

  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background-color: rgba(0,0,0,0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
  }
  .modal-window {
    background-color: #fff;
    padding: 15px;
    border-radius: 10px;
    min-width: 240px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.3);
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .modal-window h3 {
    margin-top: 0;
    margin-bottom: 10px;
    text-align: center;
  }
  .modal-window input {
    width: 90%;
    margin: 0 auto;
    text-align: center;
    padding: 6px;
    margin-bottom: 10px;
  }
  .modal-buttons {
    display: flex;
    gap: 10px;
    margin-top: 10px;
  }

  .small-button {
    background-color: #4caf50;
    color: #fff;
    border: none;
    border-radius: 10px;
    padding: 6px 12px;
    cursor: pointer;
    font-size: 0.85rem;
    font-weight: bold;
    text-transform: uppercase;
  }
  .small-button:hover {
    background-color: #81c784;
  }
  .small-button.secondary {
    background-color: #ccc;
    color: #333;
    text-transform: none;
    font-weight: normal;
  }

  /* everything else the same as your original style ... */
</style>
