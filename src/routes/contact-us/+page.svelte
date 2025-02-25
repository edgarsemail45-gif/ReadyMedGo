<script lang="ts">
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let firstName = '';
  let lastName = '';
  let email = '';
  let role = '';
  let company = '';
  let reason = 'General Enquiry'; // default value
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

<div class="container">
  <div class="logo" style="font-size: 22px">
    <h2>Submit Enquiry</h2>
  </div>
  <form on:submit|preventDefault={submitEnquiry}>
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
      <label>Company</label>
      <input bind:value={company} />
    </div>

    <div class="form-group">
      <label>Reason for Contact</label>
      <select bind:value={reason}>
        <option value="New Client">New Client</option>
        <option value="Customer Support">Customer Support</option>
        <option value="General Enquiry">General Enquiry</option>
      </select>
    </div>

    <div class="form-group">
      <label>Additional Information</label>
      <textarea class="wide-textarea" bind:value={message}></textarea>
    </div>

    <button type="submit" style="margin-top: 10px;">Submit Enquiry</button>
  </form>
</div>

<style>
  /* Container styles */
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

  /* Labels styled above inputs */
  .form-group label {
    text-align: left;
    font-weight: bold;
    width: 100%;
  }

  /* Standard input and select styling with subtle shadow */
  input, select {
    padding: 10px;
    border-radius: 5px;
    border: none;
    font-size: 16px;
    width: 100%;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  }

  /* Textarea styling for Additional Information field */
  .wide-textarea {
    padding: 10px;
    border-radius: 5px;
    border: none;
    font-size: 16px;
    min-height: 100px;
    resize: vertical;
    width: 120%;       /* Wider than the other fields */
    margin-left: -10%; /* Centers the wider textarea */
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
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
