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
</script>

<div class="form-screen">
  <div class="card form-card">
    <h2 class="typo-subtitle">Contact Us</h2>

    <form on:submit|preventDefault={submitEnquiry}>
      <div class="form-group">
        <label class="typo-body">First Name</label>
        <input class="input-base typo-body" bind:value={firstName} />
      </div>

      <div class="form-group">
        <label class="typo-body">Last Name</label>
        <input class="input-base typo-body" bind:value={lastName} />
      </div>

      <div class="form-group">
        <label class="typo-body">Email</label>
        <input
          class="input-base typo-body"
          type="email"
          bind:value={email}
          required
        />
      </div>

      <div class="form-group">
        <label class="typo-body">Role</label>
        <input class="input-base typo-body" bind:value={role} />
      </div>

      <div class="form-group">
        <label class="typo-body">Company</label>
        <input class="input-base typo-body" bind:value={company} />
      </div>

      <div class="form-group">
        <label class="typo-body">Reason for Contact</label>
        <select class="input-base typo-body" bind:value={reason}>
          <option value="New Client">New Client</option>
          <option value="Customer Support">Customer Support</option>
          <option value="General Enquiry">General Enquiry</option>
        </select>
      </div>

      <div class="form-group">
        <label class="typo-body">Additional Information</label>
        <textarea
          class="input-base typo-body"
          bind:value={message}
        ></textarea>
      </div>

      <button class="button typo-button center-button" type="submit">
        Submit Enquiry
      </button>
    </form>
  </div>
</div>

