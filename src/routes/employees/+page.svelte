<!-- src/routes/employees/+page.svelte -->
<script lang="ts">
    import { onMount } from 'svelte';
  
    const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  
    interface Employee {
      id: number;
      first_name: string;
      last_name: string;
      role: string;
      site?: string;
      email?: string;
      date_of_birth?: string;
      most_recent_reaction_date?: string;
      interactions?: string[]; // or an array of objects
      showInteractions?: boolean; // for toggling the dropdown
    }
  
    let employees: Employee[] = [];
  
    onMount(async () => {
      // fetch employees from your DB
      try {
        const res = await fetch(`${BASE_URL}/api/employees`, { credentials: 'include' });
        const data = await res.json();
        if (res.ok) {
          employees = data;
        } else {
          alert(data.error || 'Failed to load employees');
        }
      } catch (err) {
        console.error('Error fetching employees:', err);
        alert('Server error fetching employees');
      }
    });
  
    async function toggleInteractions(emp: Employee) {
      emp.showInteractions = !emp.showInteractions;
      // If we haven't fetched interactions yet, fetch them
      if (emp.showInteractions && !emp.interactions) {
        try {
          const intRes = await fetch(`${BASE_URL}/api/employeeInteractions?empId=${emp.id}`, {
            credentials: 'include'
          });
          const intData = await intRes.json();
          if (intRes.ok) {
            // set an array of interaction strings or objects
            emp.interactions = intData; 
          } else {
            alert('Failed to fetch interactions');
          }
        } catch (err) {
          console.error('Error fetching interactions:', err);
        }
      }
    }
  </script>
  
  <div class="container">
    <h1 class="logo">Employees</h1>
    {#if employees.length > 0}
      <table>
        <thead>
          <tr>
            <th>Full Name</th>
            <th>Role</th>
            <th>Site</th>
            <th>Email</th>
            <th>Date of Birth</th>
            <th>Most Recent Reaction</th>
            <th>View Interactions</th>
          </tr>
        </thead>
        <tbody>
          {#each employees as emp}
            <tr>
              <td>{emp.first_name} {emp.last_name}</td>
              <td>{emp.role}</td>
              <td>{emp.site}</td>
              <td>{emp.email}</td>
              <td>{emp.date_of_birth}</td>
              <td>{emp.most_recent_reaction_date}</td>
              <td>
                <button on:click={() => toggleInteractions(emp)}>
                  {emp.showInteractions ? 'Hide' : 'View'} Interactions
                </button>
              </td>
            </tr>
            {#if emp.showInteractions}
              <tr>
                <td colspan="7">
                  <!-- Inline dropdown for interactions -->
                  {#if emp.interactions}
                    <ul class="dropdown">
                      {#each emp.interactions as interaction}
                        <li>{interaction}</li>
                      {/each}
                    </ul>
                  {:else}
                    <p>Loading interactions...</p>
                  {/if}
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    {:else}
      <p>No employees found.</p>
    {/if}
  </div>
  