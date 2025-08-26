<script lang="ts">
  import { onMount } from 'svelte';
  import ReferralBranding from '$lib/components/ReferralBranding.svelte';
  
  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
  let accessCode: string | null = null;
  
  onMount(() => {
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
