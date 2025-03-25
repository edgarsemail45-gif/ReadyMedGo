<script lang="ts">
  import { onMount } from 'svelte';
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let severityScore: number = 0;
  let referralToken: string = '';
  let answers: (boolean | null)[] = Array(8).fill(null);
  let submitted = false;

  const questions = [
    "In the past week, have you experienced unexplained dizziness during work hours?",
    "Have you felt unusually drowsy or fatigued while performing job tasks?",
    "Have you had difficulty concentrating or maintaining attention at work?",
    "Have you experienced episodes of blurred vision or visual disturbances?",
    "Have you had trouble with coordination or felt unsteady on your feet recently?",
    "Have you noticed any increased forgetfulness or cognitive slowing?",
    "Have you found it difficult to complete routine tasks due to low alertness?",
    "Have you received feedback from others suggesting you seemed impaired or unwell at work?"
  ];

  onMount(() => {
    const storedScore = sessionStorage.getItem('severityScore');
    const token = sessionStorage.getItem('referralToken');
    if (!storedScore || !token) {
      alert('Missing referral session. Please restart.');
      window.location.href = '/';
      return;
    }
    severityScore = parseInt(storedScore);
    referralToken = token;
  });

  async function submitQuestionnaire() {
    if (submitted) return;
    submitted = true;

    const anyYes = answers.includes(true);
    let reportNumber;

    if (severityScore === 1) {
      reportNumber = anyYes ? 3 : 2;
    } else if (severityScore === 2) {
      reportNumber = anyYes ? 5 : 4;
    } else if (severityScore === 3) {
      reportNumber = anyYes ? 7 : 6;
    } else {
      reportNumber = 0;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/sendReport`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportType: reportNumber,
          referralToken,
          responses: Object.fromEntries(questions.map((q, i) => [q, answers[i] ? "Yes" : "No"]))
        })
      });

      if (!res.ok) {
        const err = await res.json();
        console.error('Report submission error:', err.error);
        alert('Failed to submit report.');
        return;
      }

      window.location.href = '/thankyou';
    } catch (err) {
      console.error('Error sending questionnaire report:', err);
      alert('Server error');
    }
  }
</script>


<div class="container">
  <h2>Questionnaire</h2>
  <form on:submit|preventDefault={submitQuestionnaire}>
    {#each questions as question, i}
    <div class="question-block">
      <div class="question-text">{question}</div>
      <div class="radio-group">
        <label><input type="radio" bind:group={answers[i]} value={true} required /> Yes</label>
        <label><input type="radio" bind:group={answers[i]} value={false} /> No</label>
      </div>
    </div>
     
    {/each}
    <button type="submit">Submit</button>
  </form>
</div>

<style>
  .container {
    max-width: 650px;
    margin: 50px auto;
    padding: 20px;
    background-color: #06402B;
    color: #ffffff;
    border-radius: 10px;
  }

  h2 {
    text-align: center;
    margin-bottom: 25px;
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 15px;
  }

  .question-block {
    display: grid;
    grid-template-columns: 1fr 100px;
    align-items: center;
    background: #0a513b;
    padding: 12px 16px;
    border-radius: 8px;
    gap: 8px;
  }

  .question-text {
  font-weight: bold;
  text-align: left;
  text-transform: none;
}

  .radio-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .radio-group label {
  display: flex;
  align-items: center;
  font-weight: normal;
  font-size: 14px;
  margin: 0;
  padding: 0;
  line-height: 1;
  padding-left: 20px;
  width: 0px; /* ensures uniform width */
}


  input[type="radio"] {
    margin-right: 4px;
    transform: scale(0.9);
    padding: 0;
  }

  button {
  background-color: #4caf50;
  color: #fff;
  padding: 14px 24px;
  font-size: 18px;
  font-weight: bold;
  border: none;
  border-radius: 30px;
  cursor: pointer;
  align-self: center;
  width: 180px;
  margin-top: 40px;
}


  button:hover {
    background-color: #81c784;
  }

  
</style>
