<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly, slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { getSeveritySummary } from '$lib/severityLogic';
  import { goto } from '$app/navigation';
  import LoadingOverlay from '$lib/components/LoadingOverlay.svelte';
  import WorkerBranding from '$lib/components/WorkerBranding.svelte';
  import { workerBrandingStore } from '$lib/stores/brandingStore';

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let accessCode = '';
  let showCodeEntry = false;
  let workerToken = '';
  let workerContext: any = null;
  let isSubmitting = false;
  let showLoadingOverlay = false;
  let idToLevel: Record<number, number> = {};

  function levelValuesFromSelected(): number[] {
    return selectedDrugs.map(d => d.level_value ?? idToLevel[d.id] ?? 0).filter(n => !isNaN(n));
  }

  async function handleSubmit() {
    if (isSubmitting) return;
    isSubmitting = true;
    try {
      await submitWorker();
    } finally {
      isSubmitting = false;
    }
  }

  interface Drug {
  id: number;
  name: string;
  level_value?: number;
  recentUse?: boolean | null;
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
  let showModalSuccess = false;
  
  // Standardized modal system
  let showAlertModal = false;
  let showConfirmModal = false;
  let alertMessage = '';
  let confirmMessage = '';
  let confirmCallback: (() => void) | null = null;
  
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }
  
  function showConfirm(message: string, callback: () => void) {
    confirmMessage = message;
    confirmCallback = callback;
    showConfirmModal = true;
  }
  
  function openDrugNotFoundModal() { showDrugNotFoundModal = true; }
  function closeDrugNotFoundModal() { showDrugNotFoundModal = false; newDrugName = ''; showModalSuccess = false; }

  async function submitNewDrug() {
    try {
      const payload = { name: newDrugName, submitted_by: workerContext?.workerId || null };
      const res = await fetch(`${BASE_URL}/api/drugsNotFound`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json(); showAlert(err.error || 'Error submitting drug'); return;
      }
      // Show success message in modal
      showModalSuccess = true;
      newDrugName = '';
      // Close modal after showing success for 1.5 seconds
      setTimeout(() => {
        showDrugNotFoundModal = false;
        showModalSuccess = false;
      }, 1500);
    } catch (e) {
      console.error(e);
      showAlert('Server error submitting drug');
    }
  }

  async function tryAccessByCode() {
    if (!accessCode.trim()) { showAlert('Enter your access code.'); return; }
    const res = await fetch(`${BASE_URL}/api/workerLoginByCode`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: accessCode.trim() })
    });
    if (!res.ok) { 
      const err = await res.json().catch(() => ({})); 
      if (res.status === 403) {
        showAlert('This access code has already been used or is expired.');
        showCodeEntry = false;
        return;
      }
      showAlert(err.error || 'Error validating code'); 
      return; 
    }
    workerContext = await res.json();
    if (typeof workerContext.token === 'string') {
      workerToken = workerContext.token;
      sessionStorage.setItem('workerToken', workerToken);
      // Also store the access code for branding purposes
      sessionStorage.setItem('accessCode', accessCode.trim());
      await fetchAllDrugs();
      showCodeEntry = false;
    } else {
      showAlert('Error: Missing token in response.');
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

  async function submitWorker() {
    if (!workerToken) { showAlert('No worker token.'); return; }
    if (selectedDrugs.length === 0) { showAlert('Please select at least one medication before submitting.'); return; }
    const anyUnset = selectedDrugs.some(d => d.recentUse == null);
    if (anyUnset) { showAlert('Please answer recent use for all drugs.'); return; }

    const pickedDrugs = selectedDrugs.map(d => ({
      name: d.name,
      level_value: idToLevel[d.id] || 0,
      recentUse: !!d.recentUse,
      appears_on_standard_panel: d.appears_on_standard_panel ?? false
    }));



    const levelValues = pickedDrugs.map(d => d.level_value);
    // Only consider recent use for drugs with level_value > 0
    const anyRecent = pickedDrugs.some(d => d.level_value > 0 && d.recentUse);

    const summary = getSeveritySummary(levelValues, false, anyRecent);
    const level = summary.overallLevel;

    if (level === 0) {
      const pickedDrugs = selectedDrugs.map(d => ({
        name: d.name,
        level_value: idToLevel[d.id] || 0,
        recentUse: !!d.recentUse,
        appears_on_standard_panel: d.appears_on_standard_panel ?? false
      }));

      const payload = {
        workerToken,
        pickedDrugs,
        responses: {} // no symptoms for level 0
      };

      console.log('🔍 Tool submission debug:', {
        workerToken: workerToken,
        hasWorkerToken: !!workerToken,
        pickedDrugsLength: pickedDrugs.length
      });

      // Show loading overlay for level 0 reports
      showLoadingOverlay = true;
      isSubmitting = true;

      try {
        const res = await fetch(`${BASE_URL}/api/sendReport`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'omit' // <-- because worker submissions don't use cookies
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showAlert(err.error || 'Error sending report');
          return;
        }

        // Mark tool as completed for level 0 reports
        sessionStorage.setItem('toolCompleted', 'true');
        
        // Redirect to thankyou page for level 0 reports
        window.location.href = '/thankyou';
        return;
      } finally {
        showLoadingOverlay = false;
        isSubmitting = false;
      }
    }

    sessionStorage.setItem('severityScore', String(level));
    sessionStorage.setItem('workerToken', workerToken);
    sessionStorage.setItem('pickedDrugs', JSON.stringify(pickedDrugs));
    // Mark that user has completed the tool phase and is proceeding to questionnaire
    sessionStorage.setItem('toolCompleted', 'true');
    sessionStorage.setItem('hasConsented', 'true'); // Ensure consent is maintained
    goto('/questionnaire');
  }

  async function fetchAllDrugs() {
    try {
      const res = await fetch(`${BASE_URL}/api/search?query=`);
      if (!res.ok) throw new Error('Fetch failed');
      const data = await res.json();
      allDrugs = data;
      idToNameMap = new Map(data.map((d: Drug) => [d.id, d.name]));
      const ids = data.map((d: Drug) => d.id);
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
      drugs = (await res.json()).sort((a: Drug, b: Drug) => a.name.localeCompare(b.name));
      showDropdown=true;
    } catch(e){ console.error(e); }
  }

  function resetDropdown() { drugs=allDrugs.slice(0,10); showDropdown=true; }

  async function selectDrug(name: string) {
    const d = drugs.find(x => x.name === name);
    if (!d) return;
    if (selectedDrugs.some(x => x.id === d.id)) {
      showAlert('Already selected'); return;
    }
    // Check if maximum drugs already selected (limit is 5)
    if (selectedDrugs.length >= 5) {
      showAlert('Maximum of 5 drugs can be selected. Please remove a drug before adding another.');
      return;
    }
    const levelMap = await fetchDrugLevels([d.id]);
    const level = levelMap[d.id] ?? 0;
    selectedDrugs = [...selectedDrugs, { ...d, level_value: level, recentUse: null }];
    drugs = []; showDropdown = false;
  }

    onMount(async () => {
    // Check for valid consent token - users must come from consent page
    const p = new URLSearchParams(window.location.search);
    const consentToken = p.get('consent');
    const storedConsentToken = sessionStorage.getItem('tempConsentToken');
    
    if (!consentToken || !storedConsentToken || consentToken !== storedConsentToken) {
      // No valid consent token - redirect to consent page
      goto('/consent');
      return;
    }
    
    // Clear the consent token immediately - it's single-use
    sessionStorage.removeItem('tempConsentToken');
    
    // Check if user has already completed the tool - if so, redirect to home
    const toolCompleted = sessionStorage.getItem('toolCompleted');
    if (toolCompleted === 'true') {
      // User has already completed tool - redirect to home
      window.location.href = '/';
      return;
    }

    // Check if user has already completed questionnaire - prevent back navigation
    const hasCompletedQuestionnaire = sessionStorage.getItem('hasCompletedQuestionnaire');
    if (hasCompletedQuestionnaire === 'true') {
      showAlert('You have already completed the questionnaire. You cannot return to the tool page.');
      goto('/thankyou');
      return;
    }

    const ref = p.get('ref');
    const accessCodeParam = p.get('accessCode');

    if (ref) {
      workerToken = ref;
      sessionStorage.setItem('workerToken', workerToken);
      const r = await fetch(`${BASE_URL}/api/workerAuth?token=${workerToken}`);
      if (!r.ok) {
        if (r.status === 403) {
          showAlert('This worker link has already been used or is expired.');
        } else {
          showAlert('Invalid link');
        }
        goto('/thankyou');
        return;
      }
      workerContext = await r.json();
      await fetchAllDrugs();
    } else if (accessCodeParam) {
      // Handle access code from consent page
      accessCode = accessCodeParam;
      sessionStorage.setItem('accessCode', accessCode);
      // Automatically try to authenticate with the access code
      await tryAccessByCode();
    } else {
      // Check if there's a stored worker token from a previous session
      const storedToken = sessionStorage.getItem('workerToken');
      if (storedToken) {
        // Verify the stored token is still valid
        const r = await fetch(`${BASE_URL}/api/workerAuth?token=${storedToken}`);
        if (r.ok) {
          workerToken = storedToken;
          workerContext = await r.json();
          await fetchAllDrugs();
        } else {
          // Clear invalid stored token
          sessionStorage.removeItem('workerToken');
          goto('/thankyou');
          return;
        }
      } else {
        // No worker token and no access code - this shouldn't happen if coming from consent
        // But let's redirect to home instead of thankyou for better UX
        goto('/');
        return;
      }
    }

    window.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.search-container')) {
        showDropdown = false;
      }
    });
  });
</script>


  <!-- Apply worker branding if available -->
  <WorkerBranding accessCode={accessCode} baseUrl={BASE_URL} />
  
  <div class="container">
    {#if !workerToken && showCodeEntry}
      <div class="code-entry">
        <input
        class="input-base access-input typo-body"
        type="text"
        bind:value={accessCode}
        placeholder="Enter your access code..."
      />
        <button on:click={tryAccessByCode}>Access</button>
      </div>
    {:else if !workerToken}
      <button on:click={() => showCodeEntry = true}>Have an access code?</button>
    {/if}
    
    <!-- Dynamic header based on worker branding -->
    {#if $workerBrandingStore.branding?.logoUrl}
      <div class="tool-header">
        <button class="button drug-not-found-btn" on:click={openDrugNotFoundModal}>Drug Not Found?</button>
        <img src={$workerBrandingStore.branding.logoUrl} alt="Company Logo" class="company-logo" />
      </div>
    {:else}
      <div class="tool-header">
        <button class="button drug-not-found-btn" on:click={openDrugNotFoundModal}>Drug Not Found?</button>
        <h1 class="tool-title">Submit Medication Here</h1>
      </div>
    {/if}
    
    {#if workerToken}
      <p class="typo-body worker-mode-message">
        Worker mode active for {workerContext?.firstName || 'Employee'}.
        {#if $workerBrandingStore.branding?.companyName}
          <br><small>Company: {$workerBrandingStore.branding.companyName}</small>
        {/if}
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
      <div class="dropdown" in:slide out:slide>
        {#each drugs as d}
          <button 
            type="button"
            class="dropdown-item" 
            on:click={() => selectDrug(d.name)}
            on:keydown={(e) => e.key === 'Enter' && selectDrug(d.name)}
          >
            {d.name}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <!-- Selected drugs -->
  {#if selectedDrugs.length}
    <div class="selected-drugs typo-body" in:slide out:slide>
      <h3 class="typo-subtitle" style="color: var(--color-black)">Selected Drugs</h3>

      <ul>
        {#each selectedDrugs as drug (drug.id)}
          <li in:fly={{ x: 40 }}>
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

<!-- Fixed submit section that's always visible -->
<div class="submit-section">
  <div class="buttons">
    {#if workerToken}<button on:click={handleSubmit} disabled={isSubmitting}>{isSubmitting ? 'Submitting...' : 'Submit'}</button>{/if}
    <button class="clear-btn" on:click={() => {selectedDrugs = []; interactionResults = []; hasFetchedInteractions = false;}}>Clear All</button>
  </div>
  
  {#if isSubmitting}
    <p class="submitting-note typo-body">
      ⏳ Please wait while we generate your report. This typically takes 25-30 seconds.
    </p>
  {/if}
</div>

    {#if hasFetchedInteractions}
      <div class="interaction-results" in:slide out:slide>
        <h3>{interactionResults.length} {interactionResults.length === 1 ? ' Interaction Found' : ' Interactions Found'}</h3>
        <hr class="white-line" />
        {#if interactionResults.length}
          <ul>{#each interactionResults as itx, i (itx.id)}<li in:fly={{x:40, delay:i*75}}>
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

{#if showDrugNotFoundModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>Request New Drug</h3>
      
      {#if showModalSuccess}
        <div class="modal-success-message">
          <p>✓ Success! Drug request submitted.</p>
        </div>
      {:else}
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
      {/if}
    </div>
  </div>
{/if}

<!-- Standardized Alert Modal -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Notification</h3>
      <p>{alertMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={() => showAlertModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<!-- Standardized Confirm Modal -->
{#if showConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Confirm Action</h3>
      <p>{confirmMessage}</p>
      <div class="modal-buttons">
        <button class="button small danger" on:click={() => { confirmCallback?.(); showConfirmModal = false; }}>Yes</button>
        <button class="button small" on:click={() => showConfirmModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- Loading Overlay for Report Generation -->
{#if showLoadingOverlay}
  <LoadingOverlay 
    message="Generating your medication assessment report..."
    showProgress={true}
    estimatedTime={30}
  />
{/if}

<style>
  .dropdown-item {
    background: none;
    border: none;
    padding: 8px;
    cursor: pointer;
    width: 100%;
    text-align: left;
    font-family: inherit;
    font-size: inherit;
    color: inherit;
    display: block;
  }

  .dropdown-item:hover {
    background: #eee;
  }

  .dropdown-item:focus {
    background: #eee;
    outline: 2px solid #007bff;
    outline-offset: -2px;
  }

  .modal-success-message {
    text-align: center;
    padding: 2rem 1rem;
    color: var(--color-success, #10b981);
    font-size: 1.2rem;
    font-weight: 500;
  }

  .modal-success-message p {
    margin: 0;
  }
  
  .submitting-note {
    text-align: center;
    color: var(--color-text-muted, #6c757d);
    margin-top: 1rem;
    font-style: italic;
    grid-column: 1 / -1;
  }

  /* Fixed submit section styling */
  .submit-section {
    position: sticky;
    bottom: 0;
    background: #fafafa;
    padding: 1.5rem 0;
    margin-top: 2rem;
    border-top: 1px solid var(--color-border, #e5e7eb);
    z-index: 10;
  }

  /* Ensure container has proper scrolling */
  .container {
    overflow-y: auto;
    max-height: 100vh;
    padding-bottom: 150px; /* More space for sticky submit section */
  }

  /* Drug tool container scrolling */
  .drug-tool-container {
    overflow-y: auto;
    max-height: calc(100vh - 350px); /* More space for header and submit section */
  }
  
  .company-logo {
    max-height: 60px;
    max-width: 200px;
    object-fit: contain;
  }
  
  .tool-header {
    text-align: center;
  }
  
  .tool-title {
    font-size: 2.5rem;
    font-weight: 600;
    color: var(--color-primary, #2563eb);
    margin: 0;
    letter-spacing: 0.5px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: linear-gradient(135deg, var(--color-primary, #2563eb), var(--color-secondary, #7c3aed));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    text-align: center;
    padding: 0.5rem 0;
  }

  .worker-mode-message {
    text-align: center;
    color: #10b981 !important;
    font-weight: 600;
    font-size: 10px;
    background: #ecfdf5;
    padding: 0.75rem 1rem;
    border-radius: 8px;
    margin: 1rem auto;
    max-width: 600px;
    border: 2px solid #10b981;
  }

  .worker-mode-message small {
    color: #059669;
    font-weight: 500;
  }

  /* Clear All button - lighter green */
  .clear-btn {
    background: #86efac !important;
    color: #166534 !important;
  }

  .clear-btn:hover {
    background: #6ee7b7 !important;
  }

  .clear-btn:active {
    background: #4ade80 !important;
  }

  /* Drug Not Found button - desktop: positioned top right */
  .button.drug-not-found-btn {
    position: absolute;
    top: 10px;
    right: 10px;
    padding: 0.5rem 1rem;
    font-size: 0.9rem;
    border-radius: 8px;
    z-index: 100;
  }

  /* Mobile Responsiveness */
  @media (max-width: 768px) {
    .tool-title {
      font-size: 2rem;
      padding: 0.25rem 0;
    }

    .tool-header {
    }

    .container {
      padding: 0.5rem;
    }

    .drug-tool-container {
      max-width: 100%;
      margin: 0;
      padding: 0 0.5rem;
    }

    .search-container {
      margin: 0 1rem 1rem 1rem;
      width: calc(100% - 2rem);
      max-width: calc(100% - 2rem);
      box-sizing: border-box;
    }

    .search-container input {
      font-size: 16px; /* Prevents zoom on iOS */
      padding: 0.75rem;
      border-radius: 8px;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
    }

    .dropdown {
      margin: 0;
      max-height: 150px;
      border-radius: 8px;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      left: 0;
      right: 0;
    }

    .dropdown-item {
      padding: 0.75rem;
      font-size: 16px;
    }

    .selected-drugs {
      margin: 1rem 0;
    }

    .drug-pill {
      padding: 1rem;
      margin: 0.75rem 0;
    }

    .pill-grid {
      grid-template-columns: 1fr auto;
      gap: 0.75rem;
      align-items: center;
    }

    .cell.name {
      font-size: 1.1rem;
      font-weight: 600;
    }

    .cell.subtext {
      font-size: 0.95rem;
      line-height: 1.4;
    }

    .cell.remove button {
      padding: 0.75rem 1rem;
      font-size: 1rem;
      font-weight: 500;
      white-space: nowrap;
    }

    .cell.radios {
      display: flex;
      justify-content: flex-end;
      align-items: center;
    }

    .radio-group {
      display: flex;
      gap: 1rem;
      justify-content: flex-end;
    }

    .radio-group label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 1rem;
      cursor: pointer;
    }

    .radio-group input[type="radio"] {
      width: 20px;
      height: 20px;
      cursor: pointer;
    }

    .buttons {
      flex-direction: column;
      gap: 0.75rem;
      margin: 1rem 1rem;
      align-items: center;
    }

    .buttons button {
      width: calc(100% - 2rem) !important;
      max-width: calc(100% - 2rem) !important;
      padding: 1.5rem 2rem !important;
      font-size: 1.7rem !important;
      margin: 0.75rem 0 !important;
      border-radius: 8px !important;
      min-height: 70px !important;
      height: 70px !important;
      font-weight: 600 !important;
      line-height: 1.2 !important;
    }

    .modal-window {
      margin: 0.5rem;
      width: calc(100% - 1rem);
      max-width: none;
      padding: 1rem;
    }

    .modal-buttons {
      flex-direction: column;
      gap: 0.75rem;
    }

    .modal-buttons .button {
      width: 100%;
      padding: 1.25rem 1.5rem !important;
      font-size: 1.3rem !important;
      min-height: 55px !important;
      font-weight: 600 !important;
    }

    /* Drug Not Found button on mobile - positioned above title */
    .tool-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
    }

    .button.drug-not-found-btn {
      width: calc(100% - 2rem);
      max-width: 400px;
      padding: 0.75rem 1rem;
      font-size: 1rem;
      border-radius: 8px;
      margin: 0.5rem auto 0;
      order: -1; /* Ensure button appears above logo/title */
      align-self: center;
    }
  }

  @media (max-width: 480px) {
    .tool-title {
      font-size: 1.75rem;
    }

    .container {
      padding: 0.25rem;
    }

    .drug-tool-container {
      padding: 0 0.25rem;
    }

    .search-container input {
      padding: 0.5rem;
      font-size: 16px;
    }

    .dropdown-item {
      padding: 0.5rem;
    }

    .drug-pill {
      padding: 0.5rem;
    }

    .buttons {
      margin: 1rem 1rem;
      align-items: center;
    }

    .buttons button {
      width: calc(100% - 2rem) !important;
      max-width: calc(100% - 2rem) !important;
      padding: 1rem 1rem !important;
      font-size: 1.8rem !important;
      margin: 0.75rem 0 !important;
      border-radius: 8px !important;
      min-height: 68px !important;
      height: 68px !important;
      font-weight: 600 !important;
      line-height: 1.2 !important;
    }
  }
</style>