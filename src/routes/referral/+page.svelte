<script lang="ts">
  import BottomBar from '$lib/components/BottomBar.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let firstName = '';
  let lastName = '';
  let email = '';
  let role = '';
  let site = '';
  let dateOfBirth = '';

  async function createReferral() {
    if (!email) {
      alert('Please enter an email.');
      return;
    }
    try {
      const res = await fetch(`${BASE_URL}/api/createReferral`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ firstName, lastName, email, role, site, dateOfBirth })
      });
      if (!res.ok) {
        const errData = await res.json();
        alert(errData.error || 'Error creating referral');
        return;
      }
      alert('Referral created and email sent.');
      window.location.href = '/dashboard';
    } catch (err) {
      console.error('Error creating referral:', err);
      alert('Server error creating referral');
    }
  }
</script>

<div class="form-screen">
  <div class="card form-card">
    <h2 class="typo-subtitle">Generate Referral</h2>

    <form on:submit|preventDefault={createReferral}>
      <div class="form-group">
        <label class="typo-body">First Name</label>
        <input class="input-base typo-body" bind:value={firstName} required />
      </div>

      <div class="form-group">
        <label class="typo-body">Last Name</label>
        <input class="input-base typo-body" bind:value={lastName} required />
      </div>

      <div class="form-group">
        <label class="typo-body">Email</label>
        <input class="input-base typo-body" type="email" bind:value={email} required />
      </div>

      <div class="form-group">
        <label class="typo-body">Role</label>
        <input class="input-base typo-body" bind:value={role} />
      </div>

      <div class="form-group">
        <label class="typo-body">Site</label>
        <input class="input-base typo-body" bind:value={site} />
      </div>

      <div class="form-group">
        <label class="typo-body">Date of Birth</label>
        <input class="input-base typo-body" type="date" bind:value={dateOfBirth} />
      </div>

      <button class="button typo-button center-button" type="submit">
        Send Tool Link
      </button>
    </form>
  </div>
</div>
<BottomBar />