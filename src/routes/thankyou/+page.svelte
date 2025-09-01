<script lang="ts">
  import { onMount } from 'svelte';
  import ReferralBranding from '$lib/components/ReferralBranding.svelte';
  
  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
  let accessCode: string | null = null;
  
  onMount(() => {
    // Only run on client side
    if (typeof window === 'undefined') return;
    
    // Check if user has completed the questionnaire - if not, redirect to home
    const hasCompletedQuestionnaire = sessionStorage.getItem('hasCompletedQuestionnaire');
    if (hasCompletedQuestionnaire !== 'true') {
      // User hasn't completed questionnaire - redirect to home
      window.location.href = '/';
      return;
    }
    
    // Check if there's an access code in session storage
    accessCode = sessionStorage.getItem('accessCode');
  });
</script>

<div class="form-screen">
  <!-- Apply referral branding if available -->
  <ReferralBranding {accessCode} baseUrl={BASE_URL} />
  
  <div class="card form-card">
    <h2 class="typo-title">Thank you</h2>
    <p class="typo-body">Your employer will be in touch with you shortly.</p>
  </div>
</div>

<style>
  /* Mobile Responsiveness */
  @media (max-width: 768px) {
    .form-screen {
      padding: 3rem 0.5rem 1rem;
      min-height: calc(100vh - 60px);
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
</style>
