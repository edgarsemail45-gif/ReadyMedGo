<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { fade, fly } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  
  let firstName = '';
  let lastName = '';
  let email = '';
  let role = '';
  let company = '';
  let reason = 'General Enquiry';
  let message = '';
  let userData: any = null;
  let loading = true;

  // Modal state
  let showAlertModal = false;
  let alertMessage = '';
  let alertTitle = 'Alert';

  function showAlert(title: string, message: string) {
    alertTitle = title;
    alertMessage = message;
    showAlertModal = true;
  }

  function closeAlert() {
    showAlertModal = false;
    alertMessage = '';
    alertTitle = 'Alert';
  }

  onMount(async () => {
    try {
      // Get user data to pre-populate company field
      const res = await fetch(`${BASE_URL}/api/user`, { credentials: 'include' });
      if (res.ok) {
        userData = await res.json();
        
        // Pre-populate fields based on user data
        if (userData.first_name) firstName = userData.first_name;
        if (userData.last_name) lastName = userData.last_name;
        if (userData.email) email = userData.email;
        if (userData.role) role = userData.role;
        if (userData.company) company = userData.company;
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
    } finally {
      loading = false;
    }
  });

  async function submitEnquiry() {
    if (!email) {
      showAlert('Validation Error', 'Please enter an email.');
      return;
    }
    
    try {
      const res = await fetch(`${BASE_URL}/api/submitEnquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ 
          firstName, 
          lastName, 
          email, 
          role, 
          company, 
          reason, 
          message,
          isSecureSubmission: true // Flag to indicate this came from logged-in user
        })
      });
      
      if (!res.ok) {
        const errData = await res.json();
        showAlert('Error', errData.error || 'Error submitting enquiry');
        return;
      }
      
      showAlert('Success', 'Enquiry submitted. Thank you!');
      setTimeout(() => {
        window.location.href = '/dashboard';
      }, 2000);
    } catch (err) {
      console.error('Error submitting enquiry:', err);
      showAlert('Error', 'Server error submitting enquiry');
    }
  }

  function goToDashboard() {
    window.location.href = '/dashboard';
  }
</script>

<div class="form-screen">
  <div class="top-bar">
    <div class="top-bar-left">
      <button class="button" on:click={goToDashboard}>← Dashboard</button>
    </div>
    <div class="logo">
      <img src="/logo.svg" alt="ReadyMedGo" class="logo-image" />
    </div>
  </div>
  
  <div class="card form-card compact-form">
    <h2 class="typo-subtitle" style="margin-bottom: 1rem;">Contact Us</h2>
    <p class="typo-body" style="margin-bottom: 1.5rem; color: #666;">
      Submit an enquiry on behalf of your organization.
    </p>

    {#if loading}
      <p>Loading your information...</p>
    {:else}
      <form on:submit|preventDefault={submitEnquiry}>
        <div class="form-row">
          <div class="form-group half-width">
            <label class="input-label">First Name</label>
            <input class="input-base typo-body" bind:value={firstName} required />
          </div>

          <div class="form-group half-width">
            <label class="input-label">Last Name</label>
            <input class="input-base typo-body" bind:value={lastName} required />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group half-width">
            <label class="input-label">Email</label>
            <input
              class="input-base typo-body"
              type="email"
              bind:value={email}
              required
            />
          </div>

          <div class="form-group half-width">
            <label class="input-label">Role</label>
            <input class="input-base typo-body" bind:value={role} required />
          </div>
        </div>

        <div class="form-group">
          <label class="input-label">Company</label>
          <input 
            class="input-base typo-body" 
            bind:value={company} 
            disabled
            style="background-color: #f5f5f5; color: #666; border-color: #ddd;"
          />
        </div>

        <div class="form-group">
          <label class="input-label">Reason for Contact</label>
          <select class="input-base typo-body" bind:value={reason} required>
            <option value="New Client">New Client</option>
            <option value="Customer Support">Customer Support</option>
            <option value="General Enquiry">General Enquiry</option>
          </select>
        </div>

        <div class="form-group">
          <label class="input-label">Additional Information</label>
          <textarea
            class="input-base typo-body"
            bind:value={message}
            rows="3"
          ></textarea>
        </div>

        <button class="button typo-button center-button" type="submit">
          Submit Enquiry
        </button>
      </form>
    {/if}
  </div>
</div>

<!-- Alert Modal -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>{alertTitle}</h3>
      <p>{alertMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={closeAlert}>OK</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .compact-form {
    max-width: 600px;
    margin: 1rem auto;
    padding: 1.5rem;
  }

  .form-row {
    display: flex;
    gap: 1rem;
    margin-bottom: 0.75rem;
  }

  .half-width {
    flex: 1;
  }

  .form-group {
    margin-bottom: 0.75rem;
  }

  .input-label {
    margin-bottom: 0.25rem;
    font-size: 0.9rem;
  }

  .input-base {
    padding: 0.5rem;
    font-size: 0.9rem;
  }

  textarea.input-base {
    min-height: 60px;
    resize: vertical;
  }

  .center-button {
    margin-top: 1rem;
    width: 100%;
  }

  /* Force grey styling for company field - override any branding */
  input[disabled] {
    background-color: #f5f5f5 !important;
    color: #666 !important;
    border-color: #ddd !important;
  }

  /* Modal Styles */
  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-window {
    background: white;
    padding: 30px;
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  }

  .modal-window h3 {
    margin: 0 0 20px 0;
    color: #2c3e50;
  }

  .modal-buttons {
    display: flex;
    gap: 15px;
    justify-content: flex-end;
    margin-top: 25px;
  }
</style>
