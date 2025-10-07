<script lang="ts">
  import { onMount } from 'svelte';
  import WorkerBranding from '$lib/components/WorkerBranding.svelte';
  
  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
  let accessCode: string | null = null;
  
  onMount(() => {
    // Only run on client side
    if (typeof window === 'undefined') return;
    
    // Check if user has completed either the questionnaire OR the tool (for level 0 reports)
    const hasCompletedQuestionnaire = sessionStorage.getItem('hasCompletedQuestionnaire');
    const toolCompleted = sessionStorage.getItem('toolCompleted');
    
    if (hasCompletedQuestionnaire !== 'true' && toolCompleted !== 'true') {
      // User hasn't completed either questionnaire or tool - redirect to home
      window.location.href = '/';
      return;
    }
    
    // Check if there's an access code in session storage
    accessCode = sessionStorage.getItem('accessCode');
  });
</script>

<div class="form-screen">
  <!-- Apply worker branding if available -->
  <WorkerBranding {accessCode} baseUrl={BASE_URL} />
  
  <div class="card form-card">
    <h2 class="typo-title">Thank you for your submission</h2>
    <p class="typo-body">Your employer will be in touch with you shortly.</p>
    <p class="typo-body close-window-text">You may close this window</p>
  </div>
</div>

<style>
  /* Mobile Responsiveness */
  @media (max-width: 768px) {
    .form-screen {
      padding: 2rem 0.5rem 2rem;
      min-height: 100vh;
    }

    .form-card {
      padding: 2rem 1.5rem;
      margin: 0 0.5rem;
      width: calc(100% - 1rem);
      max-width: none;
      text-align: center;
    }

    .typo-title {
      font-size: 2rem;
      margin-bottom: 1.5rem;
      color: var(--color-primary, #2563eb);
    }

    .typo-body {
      font-size: 1.1rem;
      line-height: 1.6;
      color: var(--color-text, #374151);
      margin: 0;
    }
  }

  @media (max-width: 480px) {
    .form-screen {
      padding: 2.5rem 0.25rem 1rem;
    }

    .form-card {
      padding: 1.5rem 1rem;
      margin: 0 0.25rem;
      width: calc(100% - 0.5rem);
    }

    .typo-title {
      font-size: 1.75rem;
      margin-bottom: 1.25rem;
    }

      .typo-body {
    font-size: 1rem;
    line-height: 1.5;
  }
}

/* Close window text styling */
.close-window-text {
  margin-top: 1.5rem;
  font-size: 1.1rem;
  font-weight: 600;
  background: linear-gradient(135deg, var(--color-primary, #2563eb), var(--color-secondary, #7c3aed));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  text-align: center;
}

@media (max-width: 768px) {
  .close-window-text {
    margin-top: 1.25rem;
    font-size: 1rem;
  }
}

@media (max-width: 480px) {
  .close-window-text {
    margin-top: 1rem;
    font-size: 0.95rem;
  }
}
</style>
