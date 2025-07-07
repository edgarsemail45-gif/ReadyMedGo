<script>
  import { onMount } from 'svelte';
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let isEmployer = true;
  let username = '';
  let password = '';
  let company = '';
  let role = '';
  let firstName = '';
  let lastName = '';

  async function handleCreateAccount() {
    const body = {
      username,
      password,
      company,
      role,
      isEmployee: false,
      firstName,
      lastName
    };

    try {
      const res = await fetch(`${BASE_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to create account');
      } else {
        alert('Account created successfully!');
        window.location.href = '/login';
      }
    } catch (err) {
      console.error(err);
      alert('Server error creating account');
    }
  }
</script>

<div class="form-screen">
  <div class="card form-card">
    <h2 class="typo-subtitle">Create Account</h2>

    <form on:submit|preventDefault={handleCreateAccount}>
      <div class="form-group">
        <label class="typo-body">First Name</label>
        <input class="input-base typo-body" bind:value={firstName} required />
      </div>

      <div class="form-group">
        <label class="typo-body">Last Name</label>
        <input class="input-base typo-body" bind:value={lastName} required />
      </div>

      <div class="form-group">
        <label class="typo-body">Username</label>
        <input class="input-base typo-body" bind:value={username} required />
      </div>

      <div class="form-group">
        <label class="typo-body">Password</label>
        <input
          class="input-base typo-body"
          type="password"
          bind:value={password}
          required
        />
      </div>

      <div class="form-group">
        <label class="typo-body">Company</label>
        <input class="input-base typo-body" bind:value={company} required />
      </div>

      <div class="form-group">
        <label class="typo-body">Role</label>
        <input class="input-base typo-body" bind:value={role} />
      </div>

      <div class="form-group">
        <label class="typo-body">User Type</label>
        <select class="input-base typo-body" bind:value={role} required>
          <option value="">Select user type</option>
          <option value="admin">Administrator</option>
          <option value="employer">Referrer</option>
          <option value="clinician">Clinician</option>
        </select>
      </div>

      <button class="button typo-button center-button" type="submit">
        Create Account
      </button>
    </form>
  </div>
</div>



