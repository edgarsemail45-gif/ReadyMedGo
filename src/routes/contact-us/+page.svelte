<script lang="ts">

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let firstName = '';
  let lastName = '';
  let email = '';
  let role = '';
  let company = '';
  let reason = 'General Enquiry';
  let message = '';

  async function submitEnquiry() {
    if (!email) {
      alert('Please enter an email.');
      return;
    }
    try {
      const res = await fetch(`${BASE_URL}/api/submitEnquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ firstName, lastName, email, role, company, reason, message })
      });
      if (!res.ok) {
        const errData = await res.json();
        alert(errData.error || 'Error submitting enquiry');
        return;
      }
      alert('Enquiry submitted. Thank you!');
      window.location.href = '/dashboard';
    } catch (err) {
      console.error('Error submitting enquiry:', err);
      alert('Server error submitting enquiry');
    }
  }

     function goToHome() {
    window.location.href = '/';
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
  <div class="card form-card compact-form">
    <h2 class="typo-subtitle" style="margin-bottom: 1rem;">Contact Us</h2>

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
        <input class="input-base typo-body" bind:value={company} />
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
  </div>
</div>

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
</style>