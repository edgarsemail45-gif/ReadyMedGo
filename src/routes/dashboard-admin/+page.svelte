<script lang="ts">
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let isEmployee: boolean | null = null;
  let historyRows = []; // For employees only

  // Each company entry has usage, plus now we can store "users" inside it
  interface CompanyUser {
    id: number;
    first_name: string;
    last_name: string;
    role: string;
    email: string;
  }

  interface CompanyEntry {
    company: string;
    usage: number;        // total history records for that company's non-admin users
    showUsers?: boolean;  // toggles sub-table
    users?: CompanyUser[]; // once fetched, store them here
    fetchingUsers?: boolean; // to show a "Loading..." state if needed
  }

  let companies: CompanyEntry[] = [];

  onMount(async () => {
    try {
      const userRes = await fetch(`${BASE_URL}/api/user`, { credentials: 'include' });
      if (!userRes.ok) {
        const errData = await userRes.json();
        alert(errData.error || 'Not logged in');
        window.location.href = '/login';
        return;
      }
      const userData = await userRes.json();
      isEmployee = userData.is_employee;

      // If employee, fetch their history; else fetch the companies
      if (isEmployee) {
        await fetchHistory();
      } else {
        await fetchCompanies();
      }
    } catch (err) {
      console.error('Error fetching user info:', err);
      alert('Failed to fetch user information');
      window.location.href = '/login';
    }
  });

  /************************************************
   * fetchCompanies => get non-admin user companies
   * plus usage from server
   ************************************************/
  async function fetchCompanies() {
    try {
      const res = await fetch(`${BASE_URL}/api/companies`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || 'Failed to load companies');
        return;
      }
      const data = await res.json(); // e.g. [{ company: 'ReadyMedGo', usage: 12 }, { company: 'Thiess', usage: 5 }]
      companies = data.map((row: any) => ({
        company: row.company,
        usage: row.usage || 0,
        showUsers: false,
        users: undefined,
        fetchingUsers: false,
      }));
    } catch (err) {
      console.error('Error fetching companies:', err);
      alert('Server error fetching companies');
    }
  }

  /************************************************
   * fetchUsersForCompany => get non-admin users
   * from /api/companyUsers?company=...
   ************************************************/
  async function fetchUsersForCompany(comp: CompanyEntry) {
    comp.fetchingUsers = true;
    companies = [...companies];
    try {
      const res = await fetch(
        `${BASE_URL}/api/companyUsers?company=${encodeURIComponent(comp.company)}`,
        { credentials: 'include' }
      );
      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || 'Failed to load users for this company');
        comp.users = [];
      } else {
        comp.users = await res.json(); // e.g. [ {first_name, last_name, role, email}, ... ]
      }
    } catch (err) {
      console.error(`Error fetching users for company ${comp.company}:`, err);
      alert('Server error fetching users');
      comp.users = [];
    }
    comp.fetchingUsers = false;
    companies = [...companies]; // trigger Svelte to re-render
  }

  /************************************************
   * fetchHistory => for employees only
   ************************************************/
  async function fetchHistory() {
    try {
      const res = await fetch(`${BASE_URL}/api/history`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || 'Failed to load history');
        return;
      }
      historyRows = await res.json();
    } catch (err) {
      console.error('Error fetching history:', err);
      alert('Server error fetching interaction history');
    }
  }

  /************************************************
   * Toggle sub-table
   * If we haven't fetched users yet, do so.
   ************************************************/
  async function toggleCompany(comp: CompanyEntry) {
    comp.showUsers = !comp.showUsers;

    if (comp.showUsers && comp.users === undefined) {
      // fetch them the first time we expand
      await fetchUsersForCompany(comp);
    }

    companies = [...companies];
  }

  /************************************************
   * Navigation / Logout
   ************************************************/
  function goToTool() {
    window.location.href = '/tool';
  }
  function handleLogout() {
    window.location.href = '/login';
  }

  // placeholder function for the "Generate Invoice" button
  function generateInvoice(company: string) {
    alert(`Generate Invoice clicked for ${company} (TODO)`);
  }
</script>

<!-- Top Bar -->
<div class="top-bar">
  <h2 class="logo" style="margin-top: 0; font-size: 40px;">Dashboard</h2>
  <div class="centered-logo">
    <div class="logo" style="margin-right: 90px">
      <img src="/logo.svg" alt="ReadyMedGo" class="logo-image" />
    </div>
  </div>
  <button class="logout-button" on:click={handleLogout}>Log Out</button>
</div>

<div class="content-container">
  {#if isEmployee === null}
    <p>Loading...</p>

  {:else if isEmployee}
    <!-- Employee View -->
    <div class="employee-panel">
      <button on:click={goToTool}>Go to D-D Interaction Tool</button>
      <h3>Your Past Interactions</h3>
      {#if historyRows.length > 0}
        <table class="employee-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Selected Drugs</th>
              <th>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {#each historyRows as row}
              <tr>
                <td>{row.id}</td>
                <td>{row.selected_drugs}</td>
                <td>{row.timestamp}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <p>No history found yet.</p>
      {/if}
    </div>

  {:else}
    <!-- Employer (Admin) View -->
    <div class="employer-panel">
      <div class="table-header-bar">
        <input
          type="text"
          placeholder="Search companies..."
          class="search-input"
        />
        <div class="button-group">
          <button
          class="create-user-button"
          on:click={() => (window.location.href = '/drugs-not-found')}
        >
          Enquiries
        </button>
          <button
            class="create-user-button"
            on:click={() => (window.location.href = '/drugs-not-found')}
          >
            Drugs Not Found
          </button>
          <button
            class="create-user-button"
            on:click={() => (window.location.href = '/createaccount')}
          >
            Create User
          </button>

        </div>
      </div>

      <!-- Main Table: "Company Name," "Usage," "View Users," "Generate Invoice" -->
      <table class="employer-table">
        <thead>
          <tr>
            <th>Company Name</th>
            <th>Usage</th>
            <th>View Users</th>
            <th>Generate Invoice</th>
          </tr>
        </thead>
        <tbody>
          {#each companies as comp (comp.company)}
            <tr>
              <td>{comp.company}</td>
              <td>{comp.usage}</td>
              <td>
                <button class="small-button" on:click={() => toggleCompany(comp)}>
                  {comp.showUsers ? 'Hide Users' : 'View Users'}
                </button>
              </td>
              <td>
                <button class="small-button" on:click={() => generateInvoice(comp.company)}>
                  Generate Invoice
                </button>
              </td>
            </tr>

            <!-- Sub-table for showing the company's non-admin users -->
            {#if comp.showUsers}
              <tr>
                <td colspan="4" class="interaction-details">
                  <div
                    class="slide-container"
                    style="display: block;"
                    in:slide={{ duration: 600, easing: cubicOut }}
                    out:slide={{ duration: 600, easing: cubicOut }}
                  >
                    <div class="inner-slide">
                      <!-- If we're still fetching, show a loading message. -->
                      {#if comp.fetchingUsers}
                        <p>Loading users...</p>
                      {:else if comp.users === undefined}
                        <!-- Shouldn't happen unless there's an error. -->
                        <p>Error or no data loaded.</p>
                      {:else if comp.users.length === 0}
                        <p>No users found for this company.</p>
                      {:else}
                        <!-- Show the sub-table of users -->
                        <table class="users-table">
                          <thead>
                            <tr>
                              <th>First Name</th>
                              <th>Last Name</th>
                              <th>Role</th>
                              <th>Email</th>
                            </tr>
                          </thead>
                          <tbody>
                            {#each comp.users as user (user.id)}
                              <tr>
                                <td>{user.first_name}</td>
                                <td>{user.last_name}</td>
                                <td>{user.role}</td>
                                <td>{user.email}</td>
                              </tr>
                            {/each}
                          </tbody>
                        </table>
                      {/if}
                    </div>
                  </div>
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  :global(html, body) {
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  }

  .top-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 25px;
    background-color: #06402B;
  }
  .logout-button {
    background-color: #4caf50;
    color: #fff;
    border: none;
    border-radius: 10px;
    padding: 8px 15px;
    cursor: pointer;
    text-transform: uppercase;
    font-weight: bold;
  }
  .logout-button:hover {
    background-color: #81c784;
  }

  .content-container {
    padding: 20px 40px;
  }

  .table-header-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 90%;
    margin: 0 auto 10px;
  }
  .employer-table {
    margin: 0 auto 20px;
    border-collapse: collapse;
    width: 90%;
    border-radius: 10px;
    background-color: rgba(255, 255, 255, 0.85);
    overflow: hidden;
  }
  .employer-table th,
  .employer-table td {
    padding: 12px 16px;
    border: 1px solid #ccc;
    text-align: left;
    color: #052b19;
    white-space: nowrap;
  }
  .employer-table th {
    background-color: #ddd;
    text-transform: uppercase;
    font-weight: bold;
    letter-spacing: 1px;
    font-size: 0.95rem;
  }
  .employer-table tbody tr:hover {
    background-color: #e0e0e0;
  }

  .users-table {
    border-collapse: collapse;
    width: 100%;
    border: 1px solid #aaa;
    background-color: #fff;
  }
  .users-table th,
  .users-table td {
    padding: 8px 12px;
    border: 1px solid #ccc;
    text-align: left;
  }
  .users-table th {
    background-color: #eee;
  }

  .slide-container {
    overflow: hidden;
    display: block;
  }
  .interaction-details {
    border: 1px solid #ccc;
    padding: 10px;
    background-color: rgba(255, 255, 255, 0.9);
  }

  .create-user-button,
  .small-button {
    background-color: #4caf50;
    color: #fff;
    border: none;
    border-radius: 10px;
    cursor: pointer;
    font-weight: bold;
    text-transform: uppercase;
  }
  .create-user-button {
    padding: 8px 16px;
  }
  .create-user-button:hover {
    background-color: #81c784;
  }
  .small-button {
    padding: 6px 12px;
    font-size: 0.8rem;
    margin: 0;
  }
  .small-button:hover {
    background-color: #81c784;
  }

  .search-input {
    width: 200px;
    padding: 6px 9px;
    border-radius: 10px;
    border: 1px solid #ccc;
    font-size: 0.9rem;
  }
</style>
