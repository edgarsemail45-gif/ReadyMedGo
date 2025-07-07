<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly, slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { getSeveritySummary } from '$lib/severityLogic';
  import { goto } from '$app/navigation';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let accessCode = '';
  let showCodeEntry = false;
  let referralToken = '';
  let referralContext: any = null;
  let showThanks = false;
  let isSubmitting = false;
  let idToLevel: Record<number, number> = {};

  function levelValuesFromSelected(): number[] {
    return selectedDrugs.map(d => d.level_value ?? idToLevel[d.id] ?? 0).filter(n => !isNaN(n));
  }

  async function handleSubmit() {
    if (isSubmitting) return;
    isSubmitting = true;
    try {
      await submitReferral();
    } finally {
      isSubmitting = false;
    }
  }

  interface Drug {
  id: number;
  name: string;
  level_value?: number;
  recentUse?: boolean;
  appears_on_standard_panel?: boolean;
}

  interface Interaction { id: number; drug_a_id: number; drug_b_id: number; level: string; description?: string | null; }

  let searchQuery = '';
  let drugs: Drug[] = [];
  let allDrugs: Drug[] = [];
  let selectedDrugs: Drug[] = [];
  let interactionResults: Interaction[] = [];
  let showDropdown = false;
  let loadingInteractions = false;
  let hasFetchedInteractions = false;
  let idToNameMap = new Map<number, string>();

  function height(node: HTMLElement, { duration = 300, easing = cubicOut } = {}) {
    const style = getComputedStyle(node);
    const initialHeight = parseFloat(style.height) || 0;
    return {
      duration,
      easing,
      css: (t: number) => `height: ${t * initialHeight}px; overflow: hidden;`
    };
  }

  function removeDrug(id: number) {
  // make a **new** array so Svelte’s reactivity picks it up
  selectedDrugs = selectedDrugs.filter(d => d.id !== id);
}


  let showDrugNotFoundModal = false;
  let newDrugName = '';
  let showSuccessMessage = false;
  function openDrugNotFoundModal() { showDrugNotFoundModal = true; }
  function closeDrugNotFoundModal() { showDrugNotFoundModal = false; newDrugName = ''; }

  async function submitNewDrug() {
    try {
      const payload = { name: newDrugName, submitted_by: referralContext?.referralId || null };
      const res = await fetch(`${BASE_URL}/api/drugsNotFound`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json(); alert(err.error || 'Error submitting drug'); return;
      }
      showSuccessMessage = true;
      showDrugNotFoundModal = false;
      newDrugName = '';
      setTimeout(() => showSuccessMessage = false, 2000);
    } catch (e) {
      console.error(e);
      alert('Server error submitting drug');
    }
  }

  async function tryAccessByCode() {
    if (!accessCode.trim()) { alert('Enter your access code.'); return; }
    const res = await fetch(`${BASE_URL}/api/referralLoginByCode`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: accessCode.trim() })
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); alert(err.error || 'Error validating code'); return; }
    referralContext = await res.json();
    if (typeof referralContext.token === 'string') {
      referralToken = referralContext.token;
      sessionStorage.setItem('referralToken', referralToken);
      await fetchAllDrugs();
      showCodeEntry = false;
    } else {
      alert('Error: Missing token in response.');
    }
  }

  async function fetchDrugLevels(drugIds: number[]): Promise<Record<number, number>> {
    try {
      const res = await fetch(`${BASE_URL}/api/drugLevel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drugIds })
      });
      if (!res.ok) throw new Error('Level fetch failed');
      const levels = await res.json();
      const map: Record<number, number> = {};
      for (const row of levels) map[row.drug_id] = row.level_value;
      return map;
    } catch (e) {
      console.error('fetchDrugLevels error', e);
      return {};
    }
  }

  async function submitReferral() {
    if (!referralToken) { alert('No referral token.'); return; }
    const anyUnset = selectedDrugs.some(d => d.recentUse == null);
    if (anyUnset) { alert('Please answer recent use for all drugs.'); return; }

    const pickedDrugs = selectedDrugs.map(d => ({
      name: d.name,
      level_value: idToLevel[d.id] || 0,
      recentUse: !!d.recentUse,
      appears_on_standard_panel: d.appears_on_standard_panel ?? false
    }));



    const levelValues = pickedDrugs.map(d => d.level_value);
    const anyRecent = pickedDrugs.some(d => d.recentUse);

    const summary = getSeveritySummary(levelValues, false, anyRecent);
    const level = summary.overallLevel;

    if (level === 0) {
  const pickedDrugs = selectedDrugs.map(d => ({
    name: d.name,
    level_value: idToLevel[d.id] || 0,
    recentUse: !!d.recentUse
  }));

  const payload = {
    referralToken,
    pickedDrugs,
    responses: {} // no symptoms for level 0
  };

  const res = await fetch(`${BASE_URL}/api/sendReport`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert(err.error || 'Error sending report');
    return;
  }

  showThanks = true;
  goto('/thankyou');
  return;
}


    sessionStorage.setItem('severityScore', String(level));
    sessionStorage.setItem('referralToken', referralToken);
    sessionStorage.setItem('pickedDrugs', JSON.stringify(pickedDrugs));
    window.location.href = '/questionnaire';
  }

  async function fetchAllDrugs() {
    try {
      const res = await fetch(`${BASE_URL}/api/search?query=`);
      if (!res.ok) throw new Error('Fetch failed');
      const data = await res.json();
      allDrugs = data;
      idToNameMap = new Map(data.map(d => [d.id, d.name]));
      const ids = data.map(d => d.id);
      idToLevel = await fetchDrugLevels(ids);
    } catch (e) {
      console.error(e);
    }
  }

  async function searchDrugs() {
    if (!searchQuery.trim()) { resetDropdown(); return; }
    try {
      const res = await fetch(`${BASE_URL}/api/search?query=${encodeURIComponent(searchQuery)}`);
      if (!res.ok) throw new Error('Search failed');
      drugs = (await res.json()).sort((a,b)=>a.name.localeCompare(b.name));
      showDropdown=true;
    } catch(e){ console.error(e); }
  }

  function resetDropdown() { drugs=allDrugs.slice(0,10); showDropdown=true; }

  async function selectDrug(name: string) {
    const d = drugs.find(x => x.name === name);
    if (!d) return;
    if (selectedDrugs.some(x => x.id === d.id)) {
      alert('Already selected'); return;
    }
    const levelMap = await fetchDrugLevels([d.id]);
    const level = levelMap[d.id] ?? 0;
    selectedDrugs = [...selectedDrugs, { ...d, level_value: level, recentUse: null }];
    drugs = []; showDropdown = false;
  }

  onMount(async () => {
    const p = new URLSearchParams(window.location.search);
    const ref = p.get('ref');

    if (ref) {
      referralToken = ref;
      sessionStorage.setItem('referralToken', referralToken);
      const r = await fetch(`${BASE_URL}/api/referralAuth?token=${referralToken}`);
      if (!r.ok) {
        alert('Invalid link'); return;
      }
      referralContext = await r.json();
      await fetchAllDrugs();
    } else {
      goto('/thankyou');
      return;
    }

    window.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.search-container')) {
        showDropdown = false;
      }
    });
  });
</script>


{#if showThanks}
  {@html `<script>window.location.href = '/thankyou';</script>`}
{:else}
  <div class="container">
    {#if !referralToken && showCodeEntry}
      <div class="code-entry">
        <input
        class="input-base access-input typo-body"
        type="text"
        bind:value={accessCode}
        placeholder="Enter your access code..."
      />
        <button on:click={tryAccessByCode}>Access</button>
      </div>
    {:else if !referralToken}
      <button on:click={() => showCodeEntry = true}>Have an access code?</button>
    {/if}

    <button class="button absolute-top-left" on:click={openDrugNotFoundModal}>Drug Not Found?</button>
    {#if showSuccessMessage}<div class="success-message"><p>Success!</p></div>{/if}
    <div class="logo"><span>Ready</span>Med<span>Go</span></div>
    {#if referralToken}
      <p class="typo-body" style="color: var(--color-black);">
        Referral mode active for {referralContext?.firstName || 'Employee'}.
      </p>
    {/if}


   <!-- ─── Search bar  +  Selected-drug pills (fixed width) ─── -->
<div class="drug-tool-container">
  <!-- Search bar -->
  <div class="search-container {showDropdown && drugs.length ? 'has-dropdown' : ''}">
    <input
      class="input-base typo-body"
      type="text"
      bind:value={searchQuery}
      placeholder="Enter your medication..."
      on:input={searchDrugs}
    />

    {#if showDropdown && drugs.length}
      <ul class="dropdown" in:slide out:slide>
        {#each drugs as d}
          <li on:click={() => selectDrug(d.name)}>{d.name}</li>
        {/each}
      </ul>
    {/if}
  </div>

  <!-- Selected drugs -->

  {#if selectedDrugs.length}
    <div class="selected-drugs typo-body" in:slide out:slide>
      <h3 class="typo-subtitle" style="color: var(--color-black)">Selected Drugs</h3>

      <ul>
        {#each selectedDrugs as drug (drug.id)}
          <li in:fly={{ x: 40 }} animate:height={height}>
            <div class="drug-pill typo-body">
              <div class="pill-grid">
                <!-- Row 1 -->
                <div class="cell name">{drug.name}</div>
                <div class="cell remove">
                  <button on:click={() => removeDrug(drug.id)}>Remove</button>
                </div>

                <!-- Row 2 -->
                <div class="cell subtext">
                  Started or changed in past&nbsp;14&nbsp;days?
                </div>
                <div class="cell radios">
                  <div class="radio-group">
                    <label><input type="radio" bind:group={drug.recentUse} value={true} />Yes</label>
                    <label><input type="radio" bind:group={drug.recentUse} value={false} />No</label>
                  </div>
                </div>
              </div>
            </div>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

</div>





    <div class="buttons">
      <button on:click={() => {selectedDrugs = []; interactionResults = []; hasFetchedInteractions = false;}}>Clear</button>
      {#if referralToken}<button on:click={handleSubmit} disabled={isSubmitting}>{isSubmitting ? 'Submitting...' : 'Submit'}</button>{/if}
    </div>

    {#if hasFetchedInteractions}
      <div class="interaction-results" in:slide out:slide>
        <h3>{interactionResults.length} {interactionResults.length === 1 ? ' Interaction Found' : ' Interactions Found'}</h3>
        <hr class="white-line" />
        {#if interactionResults.length}
          <ul>{#each interactionResults as itx, i (itx.id)}<li in:fly={{x:40, delay:i*75}} animate:height={height}>
            <div class="interaction-row">
              <span class="severity-pill {itx.level}">{itx.level}</span>
              <span class="drug-name">{idToNameMap.get(itx.drug_a_id)}</span>
              <span class="arrow">↔</span>
              <span class="drug-name">{idToNameMap.get(itx.drug_b_id)}</span>
            </div>
          </li>{/each}</ul>
        {:else}<p>No interactions found.</p>{/if}
      </div>
    {/if}
  </div>
{/if}

{#if showDrugNotFoundModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>Request New Drug</h3>
      <input
        class="input-base"
        type="text"
        bind:value={newDrugName}
        placeholder="Enter drug name..."
      />

      <div class="modal-buttons">
        <button class="button" on:click={submitNewDrug}>
          Submit
        </button>
        <button class="button" on:click={closeDrugNotFoundModal}>
          Cancel
        </button>
      </div>
    </div>
  </div>
{/if}




