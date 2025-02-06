<script>
  import { onMount } from 'svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  // By default, an employer account (only employer fields).
  let isEmployer = true;

  // Employer fields
  let username = '';
  let password = '';
  let company = '';
  let role = '';

  // NEW: First & Last name
  let firstName = '';
  let lastName = '';

  // Employee fields are commented out
  /*
  let site = '';
  let email = '';
  let dateOfBirth = '';
  */

  async function handleCreateAccount() {
    // Build the user object. For now, only employer fields + first/last name
    const body = {
      username,
      password,
      company,
      role,
      isEmployee: false,
      // newly added fields:
      firstName,
      lastName,
      /*
      site: null,
      email: null,
      dateOfBirth: null,
      */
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

<div class="container">
  <form on:submit|preventDefault={handleCreateAccount}>
    <!-- FIRST & LAST NAME -->
    <div class="form-group">
      <label>First Name</label>
      <input bind:value={firstName} required />
    </div>

    <div class="form-group">
      <label>Last Name</label>
      <input bind:value={lastName} required />
    </div>

    <div class="form-group">
      <label>Username</label>
      <input bind:value={username} required />
    </div>

    <div class="form-group">
      <label>Password</label>
      <input type="password" bind:value={password} required />
    </div>

    <div class="form-group">
      <label>Company</label>
      <input bind:value={company} required />
    </div>

    <div class="form-group">
      <label>Role</label>
      <input bind:value={role} />
      <!-- can mark required if needed -->
    </div>

    <!-- Employee fields are commented out -->
    <!--
    {#if !isEmployer}
      <div class="form-group">
        <label>Site</label>
        <input bind:value={site} required />
      </div>
      <div class="form-group">
        <label>Email</label>
        <input type="email" bind:value={email} required />
      </div>
      <div class="form-group">
        <label>Date of Birth</label>
        <input type="date" bind:value={dateOfBirth} required />
      </div>
    {/if}
    -->

    <button
      type="submit"
      class="pill-button"
      style="margin-top: 20px; margin-bottom: 20px"
    >
      Create Account
    </button>
  </form>
</div>

<style>
  .container {
    max-width: 500px;
    margin: 50px auto;
    padding: 20px;
    text-align: center;
    background-color: #06402B;
    color: #ffffff;
    border-radius: 10px;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 15px;
  }
  label {
    text-align: left;
    font-weight: bold;
  }
  input {
    padding: 10px;
    border-radius: 5px;
    border: none;
    font-size: 16px;
  }
  .pill-button {
    background-color: #4caf50;
    color: #ffffff;
    padding: 10px 20px;
    border: none;
    border-radius: 25px;
    font-size: 16px;
    cursor: pointer;
    font-weight: bold;
  }
  .pill-button:hover {
    background-color: #81c784;
  }
</style>
