<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import LoadingOverlay from '$lib/components/LoadingOverlay.svelte';
  import ReferralBranding from '$lib/components/ReferralBranding.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL?.trim() || 'http://localhost:3000';

  const screeningQuestions = [
    "Dizziness or nausea?",
    "Excessive fatigue?",
    "Difficulty concentrating or maintaining attention?",
    "Episodes of blurred vision or visual disturbances?",
    "Trouble with coordination or unsteadiness on your feet?",
    "Drowsiness?",
    "Any other impairment which may affect your work or daily activities?",
  ];

  let referralToken = '';
  let severityScore = 0;
  let answers: (boolean|null)[] = Array(screeningQuestions.length).fill(null);
  let isClient = false;

  interface DrugPicked {
    name: string;
    level_value: number;
    recentUse: boolean;
    appears_on_standard_panel?: boolean;
  }


  let pickedDrugs: DrugPicked[] = [];
  let anyRecentUse = false;
  let isSubmitting = false;
  let showLoadingOverlay = false;
  
  // Standardized modal system
  let showAlertModal = false;
  let alertMessage = '';
  
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  onMount(() => {
    // Only run on client side
    if (typeof window === 'undefined') return;
    
    isClient = true;
    
    try {
      // Check if user has proper session data - if not, redirect to home
      const toolCompleted = sessionStorage.getItem('toolCompleted');
      const severityScoreStored = sessionStorage.getItem('severityScore');
      const referralTokenStored = sessionStorage.getItem('referralToken');
      const pickedDrugsStored = sessionStorage.getItem('pickedDrugs');
      
      if (toolCompleted !== 'true' || !severityScoreStored || !referralTokenStored || !pickedDrugsStored) {
        // Missing required session data - redirect to home
        window.location.href = '/';
        return;
      }

      // Check if user has already completed questionnaire - prevent back navigation
      const hasCompletedQuestionnaire = sessionStorage.getItem('hasCompletedQuestionnaire');
      if (hasCompletedQuestionnaire === 'true') {
        showAlert('You have already completed the questionnaire. You cannot return to this page.');
        window.location.href = '/thankyou';
        return;
      }

      severityScore = Number(severityScoreStored);
      referralToken = referralTokenStored;

      try {
        pickedDrugs = JSON.parse(pickedDrugsStored);
        anyRecentUse = pickedDrugs.some(d => d.recentUse);
      } catch (parseError) {
        console.error('Error parsing pickedDrugs:', parseError);
        pickedDrugs = [];
        // If we can't parse the drugs, redirect to home
        window.location.href = '/';
        return;
      }
    } catch (error) {
      console.error('Error in questionnaire onMount:', error);
      // Redirect to home on any error
      window.location.href = '/';
    }
  });

  $: canSubmit = answers.every(v => v !== null);

  async function submitQ() {
    if (!canSubmit || isSubmitting) return;
    isSubmitting = true;
    showLoadingOverlay = true;

    const recentUse = pickedDrugs.some(d => d.recentUse);

    try {
      const res = await fetch(`${BASE_URL}/api/sendReport`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportType: determineReportNumber(),
          referralToken,
          responses: buildAnswerObj(),
          pickedDrugs,
          recentUse
        })
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: 'Unknown error' }));
        if (res.status === 403 && error?.includes('already been used')) {
          showAlert('This link has already been used. Please contact your employer to request a new link.');
        } else {
          showAlert(error || 'Failed to send questionnaire.');
        }
        return;
      }

      // Mark questionnaire as completed
      sessionStorage.setItem('hasCompletedQuestionnaire', 'true');
      window.location.href = '/thankyou';
    } catch (err) {
      showAlert('Failed to send questionnaire.');
      console.error(err);
    } finally {
      isSubmitting = false;
      showLoadingOverlay = false;
    }
  }

  function determineReportNumber() {
    const symptomatic = answers.some(v => v === true);
    if (severityScore === 1) return symptomatic ? 3 : 2;
    if (severityScore === 2) return symptomatic ? 5 : 4;
    return 0;
  }

  function buildAnswerObj() {
    const obj: Record<string, string> = {};
    screeningQuestions.forEach((q, i) => {
      obj[q] = answers[i] ? 'Yes' : 'No';
    });
    return obj;
  }
</script>

<style>
  .submitting-note {
    text-align: center;
    color: var(--color-text-muted, #6c757d);
    margin-top: 1rem;
    font-style: italic;
  }
</style>

{#if isClient}
  <div class="form-screen">
    <!-- Apply referral branding if available -->
    <ReferralBranding accessCode={sessionStorage.getItem('accessCode')} baseUrl={BASE_URL} />
    
    <div class="card form-card">
      <h2 class="typo-title">Questionnaire</h2>
      <h2 class="subtitle typo-subtitle">
        In the past two weeks, have you experienced:
      </h2>

      {#each screeningQuestions as q, i}
        <div class="question-row">
          <span class="typo-body">{q}</span>

          <label class="typo-body radio-align">
            <input type="radio" bind:group={answers[i]} value={true} /> Yes
          </label>

          <label class="typo-body radio-align">
            <input type="radio" bind:group={answers[i]} value={false} /> No
          </label>
        </div>
      {/each}

      <button
        class="button typo-button center-button"
        disabled={!canSubmit || isSubmitting}
        on:click={submitQ}
      >
        {isSubmitting ? 'Submitting…' : 'Submit'}
      </button>
      
      {#if isSubmitting}
        <p class="submitting-note typo-body">
          ⏳ Please wait while we generate your report. This typically takes 25-30 seconds.
        </p>
      {/if}
    </div>
  </div>
{:else}
  <div class="form-screen">
    <div class="card form-card">
      <h2 class="typo-title">Loading...</h2>
      <p>Please wait while we load the questionnaire.</p>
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

<!-- Loading Overlay for Report Generation -->
{#if showLoadingOverlay}
  <LoadingOverlay 
    message="Generating your medication assessment report..."
    showProgress={true}
    estimatedTime={30}
  />
{/if}

