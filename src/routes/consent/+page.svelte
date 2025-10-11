<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { workerBrandingStore } from '$lib/stores/brandingStore';
  import WorkerBranding from '$lib/components/WorkerBranding.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let hasConsented = false;
  let showConsentError = false;
  let isSubmitting = false;
  let isClient = false;

  onMount(() => {
    // Only run on client side
    if (typeof window === 'undefined') return;
    
    isClient = true;
    
    // Check URL parameters for worker token
    const urlParams = new URLSearchParams(window.location.search);
    const refToken = urlParams.get('ref');
    
    // If we have a worker token in the URL, set it in session storage
    if (refToken && !sessionStorage.getItem('pendingWorkerToken')) {
      sessionStorage.setItem('pendingWorkerToken', refToken);
    }
    
    // Check if we have any pending session data - if not, redirect to home
    const pendingToken = sessionStorage.getItem('pendingToken');
    const pendingWorkerToken = sessionStorage.getItem('pendingWorkerToken');
    const pendingAccessCode = sessionStorage.getItem('pendingAccessCode');
    
    if (!pendingToken && !pendingWorkerToken && !pendingAccessCode) {
      // No valid session data - redirect to home
      window.location.href = '/';
      return;
    }
    
    // Check if user has already completed the tool - if so, redirect to home
    const toolCompleted = sessionStorage.getItem('toolCompleted');
    if (toolCompleted === 'true') {
      // User has already completed tool - redirect to home
      window.location.href = '/';
      return;
    }
  });

  function goToHome() {
    window.location.href = '/';
  }

  function goToWhoAreWe() {
    window.location.href = '/who-are-we';
  }

  function goToTerms() {
    window.location.href = '/terms';
  }

  function handleConsentChange() {
    showConsentError = false;
  }

  async function proceedToTool() {
    if (!hasConsented) {
      showConsentError = true;
      return;
    }

    isSubmitting = true;
    
    try {
      // Consent is not stored - users must consent every time
      
      // Check if we have pending tokens from the home page
      const currentPendingToken = sessionStorage.getItem('pendingToken');
      const currentPendingWorkerToken = sessionStorage.getItem('pendingWorkerToken');
      const currentPendingAccessCode = sessionStorage.getItem('pendingAccessCode');
      const pendingCompanyId = sessionStorage.getItem('pendingCompanyId');
      const pendingCompanyName = sessionStorage.getItem('pendingCompanyName');
      
      // Generate a temporary consent token that expires immediately
      const consentToken = `consent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      sessionStorage.setItem('tempConsentToken', consentToken);
      
      let redirectUrl = '/tool';
      
      if (currentPendingToken) {
        // Clear the pending token and company info, then redirect with token
        sessionStorage.removeItem('pendingToken');
        if (pendingCompanyId) {
          sessionStorage.removeItem('pendingCompanyId');
          sessionStorage.setItem('companyId', pendingCompanyId);
        }
        if (pendingCompanyName) {
          sessionStorage.removeItem('pendingCompanyName');
          sessionStorage.setItem('companyName', pendingCompanyName);
        }
        redirectUrl = `/tool?token=${encodeURIComponent(currentPendingToken)}&consent=${encodeURIComponent(consentToken)}`;
      } else if (currentPendingWorkerToken) {
        // Clear the pending worker token and redirect with it
        sessionStorage.removeItem('pendingWorkerToken');
        redirectUrl = `/tool?ref=${encodeURIComponent(currentPendingWorkerToken)}&consent=${encodeURIComponent(consentToken)}`;
      } else if (currentPendingAccessCode) {
        // Clear the pending access code and redirect to tool with access code
        sessionStorage.removeItem('pendingAccessCode');
        redirectUrl = `/tool?accessCode=${encodeURIComponent(currentPendingAccessCode)}&consent=${encodeURIComponent(consentToken)}`;
      }
      
      // Redirect to tool page with appropriate parameters
      window.location.href = redirectUrl;
    } catch (error) {
      console.error('Error proceeding to tool:', error);
      showAlert('An error occurred. Please try again.');
    } finally {
      isSubmitting = false;
    }
  }

  function showAlert(message: string) {
    alert(message);
  }
</script>

  <div class="form-screen">
    <!-- Apply worker branding if available -->
    {#if isClient}
      <WorkerBranding accessCode={sessionStorage.getItem('pendingAccessCode') || sessionStorage.getItem('pendingWorkerToken')} baseUrl={BASE_URL} />
    {/if}

  <div class="card form-card" in:fade={{ duration: 300 }}>
    <h1 class="typo-title">CONSENT FORM</h1>
    
    <div class="consent-content">
      <div class="consent-intro">
        <p class="typo-body">
          Your employer has identified a need to assess the impact of medications on workplace safety and has engaged 
          <strong>{#if isClient && $workerBrandingStore.branding?.providerInfo?.providerName}{$workerBrandingStore.branding.providerInfo.providerName}{:else}ReadyMedGo{/if}</strong> 
          to evaluate potential drug interactions and their effects on fitness for duty.
        </p>
      </div>

      <div class="consent-section">
        <h3 class="typo-subtitle">Assessment Scope</h3>
        <p class="typo-body">
          This assessment will evaluate:
        </p>
        <ul class="consent-list">
          <li>Potential drug interactions and side effects</li>
          <li>Impact on workplace safety and performance</li>
          <li>Risk assessment for specific job functions</li>
          <li>Recommendations for workplace accommodations if needed</li>
        </ul>
      </div>

      <div class="consent-section">
        <h3 class="typo-subtitle">Declaration & Authority to Release Medical Information</h3>
        <div class="consent-paragraphs">
          <p class="typo-body">
            I authorise <strong>{#if isClient && $workerBrandingStore.branding?.providerInfo?.providerName}{$workerBrandingStore.branding.providerInfo.providerName}{:else}ReadyMedGo{/if}</strong> to collect and process my medication information for this assessment.
          </p>
          <p class="typo-body">
            I understand that <strong>{#if isClient && $workerBrandingStore.branding?.providerInfo?.providerName}{$workerBrandingStore.branding.providerInfo.providerName}{:else}ReadyMedGo{/if}</strong> may contact my treating doctor(s) or healthcare providers to obtain additional information and that assessment results may be shared with my employer and/or relevant personnel for workplace safety purposes.
          </p>
          <p class="typo-body">
            I understand that my information will be treated with respect for privacy and confidentiality in accordance with applicable privacy laws.
          </p>
          <p class="typo-body">
            I confirm that the information I provide is accurate to the best of my knowledge.
          </p>
        </div>
      </div>

      <div class="consent-checkbox">
        <label class="checkbox-label">
          <div class="checkbox-container">
            <input
              type="checkbox"
              bind:checked={hasConsented}
              on:change={handleConsentChange}
            />
            <span class="checkmark"></span>
          </div>
          <span class="checkbox-text">
            I have read and understood this consent form. I consent to proceed with the medication assessment.
          </span>
        </label>
        {#if showConsentError}
          <p class="error-message">You must agree to the terms before proceeding.</p>
        {/if}
      </div>



      <div class="action-buttons">
        <button
          class="button"
          disabled={!hasConsented || isSubmitting}
          on:click={proceedToTool}
        >
          {isSubmitting ? 'Processing...' : 'I Agree - Proceed to Assessment'}
        </button>
      </div>
    </div>
  </div>
</div>

<style>
  .consent-content {
    max-width: 700px;
    margin: 0 auto;
    padding: 0 1rem;
  }

  .form-card {
    margin-top: 2rem;
    padding: 2rem;
  }

  .typo-title {
    margin-bottom: 1.5rem;
    color: var(--color-text-dark, #333);
    text-align: center;
    font-size: 1.5rem;
    font-weight: 600;
    line-height: 1.2;
  }

  .consent-intro {
    margin-bottom: 1.5rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid #e9ecef;
  }

  .consent-intro p {
    font-size: 0.9rem;
    line-height: 1.5;
    color: #444;
    text-align: left;
    margin: 0;
  }

  .consent-section {
    margin-bottom: 1.5rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid #e9ecef;
  }

  .consent-section:last-of-type {
    border-bottom: none;
    margin-bottom: 1rem;
  }

  .consent-section h3 {
    margin-bottom: 1rem;
    color: var(--color-text-dark, #333);
    text-align: left;
    font-size: 1.1rem;
    font-weight: 600;
    line-height: 1.3;
  }

  .consent-paragraphs {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .consent-paragraphs p {
    margin: 0;
    line-height: 1.5;
    color: #444;
    text-align: left;
    font-size: 0.85rem;
  }

  .consent-list {
    margin: 1rem 0;
    padding-left: 1.5rem;
  }

  .consent-list li {
    margin-bottom: 0.5rem;
    line-height: 1.4;
    color: #444;
    font-size: 0.85rem;
  }

  .consent-checkbox {
    margin: 1.5rem 0;
    padding: 1.5rem;
    background: #f8f9fa;
    border-radius: 8px;
    border: 1px solid #e9ecef;
    text-align: center;
  }

  .checkbox-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.25rem;
    cursor: pointer;
    width: 100%;
  }

  .checkbox-container {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .checkbox-container {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .checkbox-label input[type="checkbox"] {
    margin: 0;
    margin-top: 0.125rem;
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    cursor: pointer;
    accent-color: var(--color-primary, #007bff);
  }

  .checkbox-text {
    color: #333;
    font-size: 0.95rem;
    line-height: 1.6;
    text-align: center;
    max-width: 100%;
    font-weight: 500;
    padding: 0 0.5rem;
  }

  .error-message {
    color: #dc3545;
    margin-top: 1rem;
    font-size: 0.85rem;
    font-weight: 500;
    text-align: center;
  }

  .action-buttons {
    text-align: center;
    margin: 2rem 0 1rem 0;
  }

  .action-buttons .button {
    font-size: 1.2rem;
    padding: 1.25rem 2.5rem;
    min-width: 300px;
    min-height: 60px;
    border-radius: 8px;
    font-weight: 600;
    background: var(--color-primary, #007bff);
    color: white;
    border: none;
    transition: all 0.2s ease;
  }

  .action-buttons .button:hover:not(:disabled) {
    background: var(--color-primary-dark, #0056b3);
    transform: translateY(-1px);
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
  }

  .action-buttons .button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  /* Mobile responsiveness */
  @media (max-width: 768px) {
    .form-screen {
      padding: 2rem 0.5rem 2rem;
      min-height: 100vh;
    }

    .consent-content {
      padding: 0 0.5rem;
      max-width: 100%;
    }

    .form-card {
      padding: 1.25rem;
      margin: 1.5rem 0.5rem 0.75rem 0.5rem;
      width: calc(100% - 1rem);
      max-width: none;
    }

    .typo-title {
      font-size: 1.4rem;
      margin-bottom: 1.5rem;
      text-align: center;
      line-height: 1.2;
    }

    .consent-intro {
      margin-bottom: 1.5rem;
      padding-bottom: 1rem;
    }

    .consent-section {
      margin-bottom: 1.5rem;
    }

    .consent-section h3 {
      font-size: 1.1rem;
      margin-bottom: 0.75rem;
    }

    .consent-paragraphs p {
      margin-bottom: 0.75rem;
      line-height: 1.4;
    }

    .consent-list {
      padding-left: 1.25rem;
      margin: 0.75rem 0;
    }

    .consent-list li {
      margin-bottom: 0.5rem;
      line-height: 1.3;
    }

    .consent-checkbox {
      margin: 1.5rem 0;
      padding: 1.25rem;
      border-radius: 6px;
    }

    .checkbox-label {
      gap: 0.75rem;
    }

    .checkbox-label input[type="checkbox"] {
      width: 18px;
      height: 18px;
    }

    .checkbox-text {
      font-size: 0.85rem;
      line-height: 1.4;
      padding: 0 0.5rem;
      font-weight: 500;
    }

    .action-buttons {
      margin: 1.5rem 0 0.75rem 0;
    }

    .action-buttons .button {
      width: 100%;
      max-width: 100%;
      padding: 1.5rem 1.75rem;
      font-size: 1.2rem;
      border-radius: 8px;
      min-width: auto;
      min-height: 70px;
      font-weight: 600;
    }

    .error-message {
      margin-top: 0.5rem;
      font-size: 0.8rem;
      padding: 0 0.5rem;
    }
  }

  @media (max-width: 480px) {
    .form-screen {
      padding: 1rem 0.25rem 0.75rem;
    }

    .form-card {
      padding: 0.875rem;
      margin: 1rem 0.25rem 0.5rem 0.25rem;
      width: calc(100% - 0.5rem);
    }

    .consent-content {
      padding: 0 0.25rem;
    }

    .typo-title {
      font-size: 1.3rem;
      margin-bottom: 1rem;
    }

    .consent-intro {
      margin-bottom: 1rem;
      padding-bottom: 0.75rem;
    }

    .consent-section {
      margin-bottom: 1rem;
    }

    .consent-section h3 {
      font-size: 1rem;
      margin-bottom: 0.5rem;
    }

    .consent-paragraphs p {
      margin-bottom: 0.5rem;
      font-size: 0.8rem;
      line-height: 1.3;
    }

    .consent-list {
      padding-left: 1rem;
      margin: 0.5rem 0;
    }

    .consent-list li {
      margin-bottom: 0.375rem;
      font-size: 0.8rem;
    }

    .consent-checkbox {
      margin: 1rem 0;
      padding: 0.875rem;
    }

    .checkbox-label {
      gap: 0.5rem;
    }

    .checkbox-label input[type="checkbox"] {
      width: 16px;
      height: 16px;
    }

    .checkbox-text {
      font-size: 0.8rem;
      padding: 0 0.25rem;
      font-weight: 500;
    }

    .action-buttons {
      margin: 1rem 0 0.5rem 0;
    }

    .action-buttons .button {
      padding: 1.25rem 1.5rem;
      font-size: 1.1rem;
      font-weight: 600;
      min-height: 65px;
    }

    .error-message {
      font-size: 0.75rem;
      padding: 0 0.25rem;
    }
  }
</style>
