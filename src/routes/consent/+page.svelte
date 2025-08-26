<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let hasConsented = false;
  let showConsentError = false;
  let isSubmitting = false;

  onMount(() => {
    // Consent page should always be displayed - no bypassing
    // Users must explicitly consent every time they access the tool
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
      const pendingToken = sessionStorage.getItem('pendingToken');
      const pendingReferralToken = sessionStorage.getItem('pendingReferralToken');
      const pendingAccessCode = sessionStorage.getItem('pendingAccessCode');
      const pendingCompanyId = sessionStorage.getItem('pendingCompanyId');
      const pendingCompanyName = sessionStorage.getItem('pendingCompanyName');
      
      // Generate a temporary consent token that expires immediately
      const consentToken = `consent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      sessionStorage.setItem('tempConsentToken', consentToken);
      
      let redirectUrl = '/tool';
      
      if (pendingToken) {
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
        redirectUrl = `/tool?token=${encodeURIComponent(pendingToken)}&consent=${encodeURIComponent(consentToken)}`;
      } else if (pendingReferralToken) {
        // Clear the pending referral token and redirect with it
        sessionStorage.removeItem('pendingReferralToken');
        redirectUrl = `/tool?ref=${encodeURIComponent(pendingReferralToken)}&consent=${encodeURIComponent(consentToken)}`;
      } else if (pendingAccessCode) {
        // Clear the pending access code and redirect to tool with access code
        sessionStorage.removeItem('pendingAccessCode');
        redirectUrl = `/tool?accessCode=${encodeURIComponent(pendingAccessCode)}&consent=${encodeURIComponent(consentToken)}`;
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
  <div class="top-bar">
    <div class="top-bar-left">
      <button class="button" on:click={goToHome}>← Home</button>
    </div>

    <div class="logo">
      <span>Ready</span>Med<span>Go</span>
    </div>
  </div>

  <div class="card form-card" in:fade={{ duration: 300 }}>
    <h1 class="typo-title">Medical Consent & Agreement</h1>
    
    <div class="consent-content">
      <p class="typo-body">
        Before proceeding to use the ReadyMedGo drug interaction assessment tool, please carefully read and understand the following information about our service and your consent.
      </p>

      <div class="consent-section">
        <h3 class="typo-subtitle">About ReadyMedGo</h3>
        <p class="typo-body">
          ReadyMedGo is an independent, clinician-informed platform designed to support employers in making fast, fair, and medically guided decisions about fitness for duty. We provide a secure, automated assessment tool that evaluates the potential impact of medications on workplace safety.
        </p>
        <p class="typo-body">
          Our approach combines pharmaceutical risk data with self-reported symptoms to generate personalised reports, helping organisations uphold safety, consistency, and care in their workforce management practices.
        </p>
      </div>

      <div class="consent-section">
        <h3 class="typo-subtitle">What This Tool Does</h3>
        <p class="typo-body">
          This assessment tool operates solely on the basis of self-reported information that you submit voluntarily. It evaluates potential drug interactions and their impact on workplace safety, but it is not a substitute for clinical consultation, physical examination, or medical evaluation by a qualified healthcare practitioner.
        </p>
        <p class="typo-body">
          The tool is designed to function as an aid to, not a replacement for, clinical judgment and risk assessment conducted by employers, medical professionals, or relevant decision-makers.
        </p>
      </div>

      <div class="consent-section">
        <h3 class="typo-subtitle">Important Limitations</h3>
        <p class="typo-body">
          While ReadyMedGo takes all reasonable care to apply consistent and up-to-date assessment criteria, the completeness and accuracy of the information relied upon remains your responsibility. We do not warrant that all pertinent medical conditions, risk factors, or occupational hazards will be disclosed, considered, or identified through this process.
        </p>
        <p class="typo-body">
          Final responsibility for duty allocation, medical referral, return-to-work determinations, or workplace risk mitigation lies solely with the employer, the treating healthcare provider, or the appropriate regulatory authority.
        </p>
      </div>

      <div class="consent-section">
        <h3 class="typo-subtitle">Your Consent</h3>
        <p class="typo-body">
          By proceeding with this assessment, you acknowledge and accept that:
        </p>
        <ul class="consent-list">
          <li>Our assessments are advisory in nature and limited in scope</li>
          <li>You are providing information voluntarily and truthfully</li>
          <li>This tool is not a substitute for professional medical advice</li>
          <li>You should seek further medical or professional input where appropriate</li>
          <li>ReadyMedGo expressly disclaims liability for any adverse outcomes</li>
        </ul>
      </div>



      <div class="consent-checkbox">
        <label class="checkbox-label">
          <input
            type="checkbox"
            bind:checked={hasConsented}
            on:change={handleConsentChange}
          />
          <span class="checkmark"></span>
          <span class="checkbox-text">
            I have read, understood, and agree to the terms and conditions above. I consent to proceed with the drug interaction assessment tool.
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
    max-width: 800px;
    margin: 0 auto;
  }

  .form-card {
    margin-top: 2rem;
  }

  .typo-title {
    margin-bottom: 2rem;
  }

  .consent-section {
    margin-bottom: 2rem;
    padding-bottom: 1.5rem;
    border-bottom: 1px solid #eee;
  }

  .consent-section:last-of-type {
    border-bottom: none;
  }

  .consent-section h3 {
    margin-bottom: 1rem;
    color: var(--color-text-dark, #333);
  }

  .consent-list {
    margin: 1rem 0;
    padding-left: 1.5rem;
  }

  .consent-list li {
    margin-bottom: 0.5rem;
    line-height: 1.5;
  }



  .consent-checkbox {
    margin: 2rem 0;
    padding: 1.5rem;
    background: #f8f9fa;
    border-radius: 8px;
    border: 2px solid #e9ecef;
  }

  .checkbox-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
    font-size: 1rem;
    line-height: 1.4;
    text-align: center;
    width: 100%;
  }

  .checkbox-label input[type="checkbox"] {
    margin: 0;
    margin-top: 0.125rem;
    flex-shrink: 0;
    width: 20px;
    height: 20px;
    cursor: pointer;
    accent-color: #007bff;
  }

  .checkbox-text {
    color: #666;
    font-size: 0.75rem;
    line-height: 1.4;
    text-align: center;
    max-width: 100%;
  }

  .error-message {
    color: #dc3545;
    margin-top: 0.5rem;
    font-size: 0.9rem;
  }

  .action-buttons {
    text-align: center;
    margin: 2rem 0;
  }

  .action-buttons .button {
    font-size: 1.1rem;
    padding: 1rem 2rem;
    min-width: 250px;
  }

  .action-buttons .button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }



  /* Mobile responsiveness */
  @media (max-width: 768px) {
    .consent-content {
      padding: 0 1rem;
    }

    .consent-checkbox {
      margin: 1.5rem 0;
      padding: 1rem;
    }

    .checkbox-label {
      flex-direction: column;
      gap: 0.5rem;
    }

    .action-buttons .button {
      width: 100%;
      max-width: 300px;
    }
  }
</style>
