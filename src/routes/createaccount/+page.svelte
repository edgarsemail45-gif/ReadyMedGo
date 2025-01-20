<script>
    import '/src/styles/style.css';
  
    let username = '';
    let password = '';
  
    async function handleRegister() {
      if (!username || !password) {
        alert('Please enter a username and password');
        return;
      }
      try {
        const res = await fetch('http://localhost:3000/api/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || 'Error creating account');
        } else {
          alert('Account created successfully. You can now log in.');
          // Possibly redirect to login page
          window.location.href = '/login';
        }
      } catch (err) {
        console.error(err);
        alert('Server error');
      }
    }
  </script>
  
  <div class="container">
    <h1 class="logo">Create Account</h1>
  
    <form on:submit|preventDefault={handleRegister}>
      <div class="form-group">
        <label for="username">Username:</label>
        <input
          id="username"
          bind:value={username}
          placeholder="Enter username"
          type="text"
        />
      </div>
  
      <div class="form-group">
        <label for="password">Password:</label>
        <input
          id="password"
          type="password"
          bind:value={password}
          placeholder="Enter password"
        />
      </div>
  
      <button type="submit">Sign Up</button>
    </form>
  </div>
  