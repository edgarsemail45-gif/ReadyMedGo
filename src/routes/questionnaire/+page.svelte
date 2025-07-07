<script lang="ts">
  import { onMount } from 'svelte';
  import { BASE_URL } from '$lib/constants';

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

  interface DrugPicked {
    name: string;
    level_value: number;
    recentUse: boolean;
    appears_on_standard_panel?: boolean;
  }


  let pickedDrugs: DrugPicked[] = [];
  let anyRecentUse = false;
  let isSubmitting = false;

  onMount(() => {
    severityScore = Number(sessionStorage.getItem('severityScore') || '0');
    referralToken = sessionStorage.getItem('referralToken') || '';

    const raw = sessionStorage.getItem('pickedDrugs');
    if (raw) {
      pickedDrugs = JSON.parse(raw);
      anyRecentUse = pickedDrugs.some(d => d.recentUse);
    }

    if (!referralToken) {
      alert('Missing referral session. Please restart.');
      window.location.href = '/';
    }
  });

  $: canSubmit = answers.every(v => v !== null);

  async function submitQ() {
    if (!canSubmit || isSubmitting) return;
    isSubmitting = true;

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
          alert('This link has already been used. Please contact your employer to request a new link.');
        } else {
          alert(error || 'Failed to send questionnaire.');
        }
        return;
      }

      window.location.href = '/thankyou';
    } catch (err) {
      alert('Failed to send questionnaire.');
      console.error(err);
    } finally {
      isSubmitting = false;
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

<div class="form-screen">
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
  </div>
</div>

