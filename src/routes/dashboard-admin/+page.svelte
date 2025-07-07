<script lang="ts">
  import { onMount } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { slide } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let user;
  let companies = [];

  interface CompanyUser {
    id: number;
    first_name: string;
    last_name: string;
    role: string;
    email: string;
  }

  interface CompanyEntry {
    company: string;
    usage: number;
    showUsers?: boolean;
    users?: CompanyUser[];
    fetchingUsers?: boolean;
  }

  onMount(async () => {
    await fetchCompanies();
  });

  async function fetchCompanies() {
    try {
      const res = await fetch(`${BASE_URL}/api/companies`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || 'Failed to load companies');
        return;
      }
      const data = await res.json();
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
        comp.users = await res.json();
      }
    } catch (err) {
      console.error(`Error fetching users for company ${comp.company}:`, err);
      alert('Server error fetching users');
      comp.users = [];
    }
    comp.fetchingUsers = false;
    companies = [...companies];
  }

  async function toggleCompany(comp: CompanyEntry) {
    comp.showUsers = !comp.showUsers;
    if (comp.showUsers && comp.users === undefined) {
      await fetchUsersForCompany(comp);
    }
    companies = [...companies];
  }

  function handleLogout() {
    window.location.href = '/login';
  }

  async function generateInvoice(company: string) {
    try {
      const response = await fetch(`${BASE_URL}/api/generateInvoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ company })
      });

      if (!response.ok) {
        alert('Failed to generate invoice');
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoice_${company}_${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert('An unexpected error occurred');
    }
  }
</script>

<div class="top-bar">
  <h2 class="logo" style="margin-top: 0; font-size: 40px;">Dashboard</h2>
  <div class="centered-logo">
    <div class="logo" style="margin-right: 90px">
      <span>Ready</span>Med<span>Go</span>
    </div>
  </div>
  <button class="button" on:click={handleLogout}>Log Out</button>
</div>

<div class="content-container">
  <div class="employer-panel">
    <div class="table-header-bar">
      <input
        type="text"
        placeholder="Search companies..."
        class="input-base search-input typo-body"
      />
      <div class="button-group">
        <button
          class="button"
          on:click={() => (window.location.href = '/dashboard-admin/enquiries')}
        >
          Enquiries
        </button>
        <button
          class="button"
          on:click={() => (window.location.href = '/dashboard-admin/drugs-not-found')}
        >
          Drugs Not Found
        </button>
        <button
          class="button"
          on:click={() => (window.location.href = '/createaccount')}
        >
          Create User
        </button>
      </div>
    </div>

    <table class="employer-table">
      <thead>
        <tr>
          <th class="typo-body">Company Name</th>
          <th class="typo-body">Usage</th>
          <th class="typo-body">View Users</th>
          <th class="typo-body">Generate Invoice</th>
        </tr>
      </thead>
      <tbody>
        {#each companies as comp (comp.company)}
          <tr>
            <td class="typo-body">{comp.company}</td>
            <td class="typo-body">{comp.usage}</td>
            <td>
              <button class="button" on:click={() => toggleCompany(comp)}>
                {comp.showUsers ? 'Hide Users' : 'View Users'}
              </button>
            </td>
            <td>
              <button class="button" on:click={() => generateInvoice(comp.company)}>
                Generate Invoice
              </button>
            </td>
          </tr>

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
                    {#if comp.fetchingUsers}
                      <p class="typo-body">Loading users...</p>
                    {:else if comp.users === undefined}
                      <p class="typo-body">Error or no data loaded.</p>
                    {:else if comp.users.length === 0}
                      <p class="typo-body">No users found for this company.</p>
                    {:else}
                      <table class="users-table">
                        <thead>
                          <tr>
                            <th class="typo-body">First Name</th>
                            <th class="typo-body">Last Name</th>
                            <th class="typo-body">Role</th>
                            <th class="typo-body">Email</th>
                          </tr>
                        </thead>
                        <tbody>
                          {#each comp.users as user (user.id)}
                            <tr>
                              <td class="typo-body">{user.first_name}</td>
                              <td class="typo-body">{user.last_name}</td>
                              <td class="typo-body">{user.role}</td>
                              <td class="typo-body">{user.email}</td>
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
</div>
