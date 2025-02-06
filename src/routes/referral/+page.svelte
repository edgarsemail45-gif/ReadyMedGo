<script lang="ts">
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let firstName = '';
  let lastName = '';
  let email = '';
  let role = '';
  let site = '';
  let dateOfBirth = ''; // you can use an <input type="date">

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

<div class="container">

  <div class="logo" style="font-size: 22px">
    <h2>Generate Referral</h2>
  </div>
  <form on:submit|preventDefault={createReferral}>
    <div class="form-group">
      <label>First Name</label>
      <input bind:value={firstName} />
    </div>

    <div class="form-group">
      <label>Last Name</label>
      <input bind:value={lastName} />
    </div>

    <div class="form-group">
      <label>Email</label>
      <input type="email" bind:value={email} required />
    </div>

    <div class="form-group">
      <label>Role</label>
      <input bind:value={role} />
    </div>

    <div class="form-group">
      <label>Site</label>
      <input bind:value={site} />
    </div>

    <div class="form-group">
      <label>Date of Birth</label>
      <input type="date" bind:value={dateOfBirth} />
    </div>

    <button type="submit" style="margin-top: 10px;">Send Tool Link</button>
  </form>
</div>

<style>
  /* Container styles matching the createaccount page */
  .container {
    max-width: 500px;
    margin: 50px auto;
    padding: 20px;
    text-align: center;
    background-color: #06402B;
    color: #ffffff;
    border-radius: 10px;
  }
  /* Form styles using flex column layout with gap */
  form {
    display: flex;
    flex-direction: column;
    gap: 15px;
  }
  /* Labels appear above the inputs, aligned left, bold text */
  .form-group label {
    text-align: left;
    font-weight: bold;
  }
  /* Input styling */
  input {
    padding: 10px;
    border-radius: 5px;
    border: none;
    font-size: 16px;
  }
  /* Button styling */
  button {
    background-color: #4caf50;
    color: #ffffff;
    padding: 10px 20px;
    border: none;
    border-radius: 25px;
    font-size: 16px;
    cursor: pointer;
    font-weight: bold;
  }
  button:hover {
    background-color: #81c784;
  }
</style>
