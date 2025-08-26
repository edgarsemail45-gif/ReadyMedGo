<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let hasConsented = false;
  let showConsentError = false;
  let isSubmitting = false;

  onMount(() => {
    // Only run on client side
    if (typeof window === 'undefined') return;
    
    // Add comprehensive debugging
    console.log('=== CONSENT PAGE DEBUGGING ===');
    console.log('Consent page onMount - checking session data and URL params:');
    console.log('pendingToken:', sessionStorage.getItem('pendingToken'));
    console.log('pendingReferralToken:', sessionStorage.getItem('pendingReferralToken'));
    console.log('pendingAccessCode:', sessionStorage.getItem('pendingAccessCode'));
    console.log('toolCompleted:', sessionStorage.getItem('toolCompleted'));
    console.log('hasCompletedQuestionnaire:', sessionStorage.getItem('hasCompletedQuestionnaire'));
    
    // Check URL parameters for referral token
    const urlParams = new URLSearchParams(window.location.search);
    const refToken = urlParams.get('ref');
    console.log('URL ref parameter:', refToken);
    
    // If we have a referral token in the URL, set it in session storage
    if (refToken && !sessionStorage.getItem('pendingReferralToken')) {
      console.log('✅ Setting pendingReferralToken from URL:', refToken);
      sessionStorage.setItem('pendingReferralToken', refToken);
    }
    
    // Check if we have any pending session data - if not, redirect to home
    const pendingToken = sessionStorage.getItem('pendingToken');
    const pendingReferralToken = sessionStorage.getItem('pendingReferralToken');
    const pendingAccessCode = sessionStorage.getItem('pendingAccessCode');
    
    console.log('=== VALIDATION CHECKS ===');
    console.log('pendingToken exists:', !!pendingToken);
    console.log('pendingReferralToken exists:', !!pendingReferralToken);
    console.log('pendingAccessCode exists:', !!pendingAccessCode);
    console.log('Any session data exists:', !!(pendingToken || pendingReferralToken || pendingAccessCode));
    
    if (!pendingToken && !pendingReferralToken && !pendingAccessCode) {
      console.log('❌ No session data found - redirecting to home');
      console.log('Session storage contents:', Object.keys(sessionStorage));
      // No valid session data - redirect to home
      window.location.href = '/';
      return;
    }
    
    console.log('✅ Session data found - staying on consent page');
    
    // Check if user has already completed the tool - if so, redirect to home
    const toolCompleted = sessionStorage.getItem('toolCompleted');
    if (toolCompleted === 'true') {
      console.log('❌ Tool already completed - redirecting to home');
      // User has already completed tool - redirect to home
      window.location.href = '/';
      return;
    }
    
    console.log('✅ User can proceed with consent');
    console.log('=== END DEBUGGING ===');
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
    <h1 class="typo-title">READYMEDGO CONSENT FORM</h1>
    
    <div class="consent-content">
      <div class="consent-intro">
        <p class="typo-body">
          Your employer has identified a need to assess the impact of medications on workplace safety and has engaged ReadyMedGo to evaluate potential drug interactions and their effects on fitness for duty.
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
        <h3 class="typo-subtitle">DECLARATION & AUTHORITY TO RELEASE MEDICAL INFORMATION</h3>
        <div class="consent-paragraphs">
          <p class="typo-body">
            I authorise ReadyMedGo to collect and process my medication information for this assessment.
          </p>
          <p class="typo-body">
            I understand that ReadyMedGo may contact my treating doctor(s) or healthcare providers to obtain additional information and that assessment results may be shared with my employer and/or relevant personnel for workplace safety purposes.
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
    max-width: 800px;
    margin: 0 auto;
    padding: 0 1rem;
  }

  .form-card {
    margin-top: 2rem;
    padding: 2rem;
  }

  .typo-title {
    margin-bottom: 2.5rem;
    color: var(--color-text-dark, #333);
  }

  .consent-intro {
    margin-bottom: 2.5rem;
    padding-bottom: 1.5rem;
    border-bottom: 1px solid #e9ecef;
  }

  .consent-intro p {
    font-size: 1.1rem;
    line-height: 1.6;
    color: #555;
    text-align: left;
  }

  .consent-section {
    margin-bottom: 2.5rem;
    padding-bottom: 2rem;
    border-bottom: 1px solid #e9ecef;
  }

  .consent-section:last-of-type {
    border-bottom: none;
    margin-bottom: 2rem;
  }

  .consent-section h3 {
    margin-bottom: 1.5rem;
    color: var(--color-text-dark, #333);
    text-align: left;
  }

  .consent-paragraphs {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .consent-paragraphs p {
    margin: 0;
    line-height: 1.6;
    color: #555;
    text-align: left;
  }

  .consent-list {
    margin: 1.5rem 0;
    padding-left: 2rem;
  }

  .consent-list li {
    margin-bottom: 0.75rem;
    line-height: 1.6;
    color: #555;
  }

  .consent-checkbox {
    margin: 3rem 0;
    padding: 2rem;
    background: #f8f9fa;
    border-radius: 12px;
    border: 2px solid #e9ecef;
    text-align: center;
  }

  .checkbox-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
    cursor: pointer;
    width: 100%;
  }

  .checkbox-container {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .checkbox-label input[type="checkbox"] {
    margin: 0;
    width: 24px;
    height: 24px;
    cursor: pointer;
    accent-color: #007bff;
  }

  .checkbox-text {
    color: #333;
    font-size: 1rem;
    line-height: 1.5;
    text-align: center;
    max-width: 100%;
    font-weight: 500;
  }

  .error-message {
    color: #dc3545;
    margin-top: 1rem;
    font-size: 0.9rem;
    font-weight: 500;
  }

  .action-buttons {
    text-align: center;
    margin: 2.5rem 0 1rem 0;
  }

  .action-buttons .button {
    font-size: 1.1rem;
    padding: 1.25rem 2.5rem;
    min-width: 280px;
    border-radius: 8px;
    font-weight: 600;
  }

  .action-buttons .button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  /* Mobile responsiveness */
  @media (max-width: 768px) {
    .consent-content {
      padding: 0 0.5rem;
    }

    .form-card {
      padding: 1.5rem;
      margin-top: 1rem;
    }

    .consent-checkbox {
      margin: 2rem 0;
      padding: 1.5rem;
    }

    .checkbox-label {
      gap: 0.75rem;
    }

    .action-buttons .button {
      width: 100%;
      max-width: 300px;
      padding: 1rem 2rem;
    }

    .consent-list {
      padding-left: 1.5rem;
    }
  }

  @media (max-width: 480px) {
    .form-card {
      padding: 1rem;
    }

    .consent-content {
      padding: 0 0.25rem;
    }

    .typo-title {
      font-size: 1.5rem;
      margin-bottom: 2rem;
    }
  }
</style>
