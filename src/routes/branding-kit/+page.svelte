<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';

  // Modal state
  let showModal = false;
  let showFormModal = false;
  
  // Form state
  let formData = {
    name: '',
    email: '',
    date: '',
    select: '',
    textarea: '',
    checkbox: false,
    radio: 'option1'
  };

  // Table data
  let tableData = [
    { id: 1, name: 'John Doe', email: 'john@example.com', status: 'Active', role: 'Admin' },
    { id: 2, name: 'Jane Smith', email: 'jane@example.com', status: 'Pending', role: 'User' },
    { id: 3, name: 'Bob Johnson', email: 'bob@example.com', status: 'Inactive', role: 'Viewer' }
  ];

  function openModal() {
    showModal = true;
  }

  function closeModal() {
    showModal = false;
  }

  function openFormModal() {
    showFormModal = true;
  }

  function closeFormModal() {
    showFormModal = false;
  }

  function handleFormSubmit(e: Event) {
    e.preventDefault();
    console.log('Form submitted:', formData);
    closeFormModal();
  }

  // No need to override colors - default ReadyMedGo branding will be applied via layout

  // CRITICAL: Force scroll to start at position 0 so ID column is visible
  onMount(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      const tableCard = document.querySelector('.table-card') as HTMLElement;
      if (tableCard) {
        // Force scroll to absolute left - try aggressively
        const forceLeft = () => {
          if (tableCard.scrollLeft !== 0) {
            tableCard.scrollLeft = 0;
          }
        };
        // Immediate
        forceLeft();
        // After paint
        requestAnimationFrame(forceLeft);
        // Multiple delays to catch all layout shifts
        setTimeout(forceLeft, 0);
        setTimeout(forceLeft, 10);
        setTimeout(forceLeft, 50);
        setTimeout(forceLeft, 100);
        setTimeout(forceLeft, 200);
        setTimeout(forceLeft, 500);
        
        // Also listen for any scroll events and force back to 0 if it drifts
        const handleScroll = () => {
          if (tableCard.scrollLeft < 0) {
            tableCard.scrollLeft = 0;
          }
        };
        tableCard.addEventListener('scroll', handleScroll);
        
        return () => {
          tableCard.removeEventListener('scroll', handleScroll);
        };
      }
    }
  });
</script>

<svelte:head>
  <title>ReadyMedGo - Branding Kit</title>
</svelte:head>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => window.location.href = '/'}>← Home</button>
  </div>
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>
  <div class="top-bar-right">
    <span class="typo-body">Branding Kit</span>
  </div>
</div>

<!-- CONTENT -->
<div class="content-container">
  <div class="employer-panel">
    <h1 class="typo-title pb-5">UI Branding Kit</h1>
    <p class="typo-body" style="text-align: center; margin-bottom: 3rem; color: var(--color-muted, #777);">
      Comprehensive display of all ReadyMedGo UI elements in default styling
    </p>

    <!-- TYPOGRAPHY SECTION -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Typography</h2>
      <div class="card">
        <div style="margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid var(--color-border-divider, #ddd);">
          <h1 class="typo-title" style="margin-bottom: 0.5rem; margin-top: 0;">Heading 1 - Title</h1>
          <p class="typo-body" style="font-size: 0.7rem; color: var(--color-muted, #777); margin: 0;">
            Font: Segoe UI | 
            Size: 2rem (≈32px) | 
            Weight: 700 (Bold) | 
            Align: Center
          </p>
        </div>
        
        <div style="margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid var(--color-border-divider, #ddd);">
          <h2 class="typo-subtitle" style="margin-bottom: 0.5rem; margin-top: 0;">Heading 2 - Subtitle</h2>
          <p class="typo-body" style="font-size: 0.7rem; color: var(--color-muted, #777); margin: 0;">
            Font: Segoe UI | 
            Size: 1.6rem (≈24px) | 
            Weight: 600 (Semi-Bold) | 
            Align: Center
          </p>
        </div>
        
        <div style="margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid var(--color-border-divider, #ddd);">
          <p class="typo-body" style="margin-bottom: 0.5rem; margin-top: 0;">Body text - This is standard body text used throughout the application. It provides clear, readable content for users.</p>
          <p class="typo-body" style="font-size: 0.7rem; color: var(--color-muted, #777); margin: 0;">
            Font: Arial | 
            Size: 0.75rem (12px) | 
            Weight: 400 (Regular) | 
            Colour: #000000 (Black)
          </p>
        </div>
        
        <div style="margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid var(--color-border-divider, #ddd);">
          <p class="typo-body" style="color: var(--color-muted, #777); margin-bottom: 0.5rem; margin-top: 0;">Muted text - This is muted body text for secondary information.</p>
          <p class="typo-body" style="font-size: 0.7rem; color: var(--color-muted, #777); margin: 0;">
            Font: Arial | 
            Size: 0.75rem (12px) | 
            Weight: 400 (Regular) | 
            Colour: #777777 (Muted Gray)
          </p>
        </div>
        
        <div style="margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid var(--color-border-divider, #ddd);">
          <p class="typo-button" style="margin-bottom: 0.5rem; margin-top: 0;">Button Text (Uppercase)</p>
          <p class="typo-body" style="font-size: 0.7rem; color: var(--color-muted, #777); margin: 0;">
            Font: Segoe UI | 
            Size: 1rem (16px) | 
            Weight: 700 (Bold) | 
            Transform: Uppercase
          </p>
        </div>
        
        <div style="margin-top: 1rem; margin-bottom: 0;">
          <div style="margin-bottom: 0.5rem;">
            <strong class="typo-body" style="font-weight: 700;">Bold text</strong>
            <span style="margin: 0 0.5rem;">|</span>
            <em class="typo-body" style="font-style: italic;">Italic text</em>
            <span style="margin: 0 0.5rem;">|</span>
            <code class="typo-body" style="background: #f5f5f5; padding: 2px 6px; border-radius: 3px;">Code text</code>
          </div>
          <p class="typo-body" style="font-size: 0.7rem; color: var(--color-muted, #777); margin: 0;">
            Text Variants: <strong>Bold (700)</strong> | <em>Italic</em> | <code>Code</code> (monospace, bg: #f5f5f5)
          </p>
        </div>
      </div>
    </section>

    <!-- BUTTONS SECTION -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Buttons</h2>
      <div class="card">
        <div class="button-group buttons-top-group" style="flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem;">
          <button class="button">Default Button</button>
          <button class="button small">Small Button</button>
          <button class="button" disabled>Disabled Button</button>
          <button class="button danger">Danger Button</button>
          <a href="#" class="button" on:click|preventDefault>Link Button</a>
        </div>
        <div style="margin-top: 1.5rem; padding-top: 1.5rem; border-top: 1px solid var(--color-border-divider, #ddd);">
          <p class="typo-body" style="margin-bottom: 0.5rem;"><strong>Button States:</strong></p>
          <div class="button-group buttons-states-group" style="flex-wrap: wrap; gap: 1rem;">
            <button class="button">Normal State</button>
            <button class="button" style="background-color: var(--color-primary-hover) !important; box-shadow: 0 4px 0 var(--color-primary-dark) !important;">Hover State</button>
            <button class="button active" style="background-color: var(--color-primary-dark) !important; box-shadow: 0 0 0 2px var(--color-primary-light) !important;">Active State</button>
          </div>
        </div>
      </div>
    </section>

    <!-- INPUT FIELDS SECTION -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Input Fields</h2>
      <div class="card">
        <form style="display: flex; flex-direction: column; gap: 1.5rem;">
          <div class="form-group">
            <label class="input-label" for="text-input">Text Input</label>
            <input id="text-input" class="input-base" type="text" placeholder="Enter text here" />
          </div>
          
          <div class="form-group">
            <label class="input-label" for="email-input">Email Input</label>
            <input id="email-input" class="input-base" type="email" placeholder="email@example.com" />
          </div>
          
          <div class="form-group">
            <label class="input-label" for="date-input">Date Input</label>
            <input id="date-input" class="input-base" type="date" />
          </div>
          
          <div class="form-group">
            <label class="input-label" for="tel-input">Phone Input</label>
            <input id="tel-input" class="input-base" type="tel" placeholder="+61412345678" />
          </div>
          
          <div class="form-group">
            <label class="input-label" for="number-input">Number Input</label>
            <input id="number-input" class="input-base" type="number" placeholder="123" />
          </div>
          
          <div class="form-group">
            <label class="input-label" for="password-input">Password Input</label>
            <input id="password-input" class="input-base" type="password" placeholder="••••••••" />
          </div>
          
          <div class="form-group">
            <label class="input-label" for="select-input">Select Dropdown</label>
            <select id="select-input" class="input-base">
              <option value="">Choose an option</option>
              <option value="1">Option 1</option>
              <option value="2">Option 2</option>
              <option value="3">Option 3</option>
            </select>
          </div>
          
          <div class="form-group">
            <label class="input-label" for="textarea-input">Textarea</label>
            <textarea id="textarea-input" class="input-base" rows="4" placeholder="Enter multi-line text here..."></textarea>
          </div>
          
          <div class="form-group">
            <label class="input-label">Disabled Input</label>
            <input class="input-base" type="text" value="Disabled field" disabled />
          </div>
          
          <div class="form-group">
            <label class="input-label">Readonly Input</label>
            <input class="input-base" type="text" value="Readonly field" readonly />
          </div>
        </form>
      </div>
    </section>

    <!-- CHECKBOXES & RADIO BUTTONS -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Checkboxes & Radio Buttons</h2>
      <div class="card">
        <div style="display: flex; flex-direction: column; gap: 1.5rem;">
          <div>
            <p class="typo-body" style="margin-bottom: 0.75rem; font-weight: 600;">Checkboxes:</p>
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
              <input type="checkbox" checked />
              <span class="typo-body">Checked checkbox</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer; margin-top: 0.5rem;">
              <input type="checkbox" />
              <span class="typo-body">Unchecked checkbox</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer; margin-top: 0.5rem;">
              <input type="checkbox" disabled />
              <span class="typo-body" style="color: var(--color-muted, #777);">Disabled checkbox</span>
            </label>
          </div>
          
          <div style="border-top: 1px solid var(--color-border-divider, #ddd); padding-top: 1.5rem;">
            <p class="typo-body" style="margin-bottom: 0.75rem; font-weight: 600;">Radio Buttons:</p>
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
              <input type="radio" name="radio-demo" value="1" checked />
              <span class="typo-body">Selected radio</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer; margin-top: 0.5rem;">
              <input type="radio" name="radio-demo" value="2" />
              <span class="typo-body">Unselected radio</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer; margin-top: 0.5rem;">
              <input type="radio" name="radio-demo-disabled" disabled />
              <span class="typo-body" style="color: var(--color-muted, #777);">Disabled radio</span>
            </label>
          </div>
        </div>
      </div>
    </section>

    <!-- TABLES SECTION -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Tables</h2>
      <div class="table-card" style="padding: 0 !important; border: none !important; background: white !important;">
        <table class="employer-table" style="margin: 0 !important; padding: 0 !important; border: 0 !important;">
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Email</th>
              <th>Status</th>
              <th>Role</th>
              <th class="button-cell">Actions</th>
            </tr>
          </thead>
          <tbody>
            {#each tableData as row}
              <tr>
                <td>{row.id}</td>
                <td>{row.name}</td>
                <td>{row.email}</td>
                <td>
                  <span class="status-badge {row.status.toLowerCase()}">{row.status}</span>
                </td>
                <td>{row.role}</td>
                <td class="button-cell">
                  <button class="button small">Edit</button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>

    <!-- STATUS BADGES -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Status Badges</h2>
      <div class="card">
        <div class="button-group" style="flex-wrap: wrap; gap: 1rem;">
          <span class="status-badge active">Active</span>
          <span class="status-badge pending">Pending</span>
          <span class="status-badge inactive">Inactive</span>
          <span class="status-badge configured">Configured</span>
          <span class="status-badge tokens">OAuth Connected</span>
        </div>
      </div>
    </section>

    <!-- CARDS SECTION -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Cards</h2>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.5rem;">
        <div class="card">
          <h3 class="typo-subtitle" style="text-align: left; margin-bottom: 1rem;">Standard Card</h3>
          <p class="typo-body">This is a standard card component used throughout the application for grouping related content.</p>
        </div>
        
        <div class="card" style="background: var(--color-secondary-bg, #f8f8f8);">
          <h3 class="typo-subtitle" style="text-align: left; margin-bottom: 1rem; color: white;">Secondary Card</h3>
          <p class="typo-body" style="color: white;">This card uses the secondary background color for visual distinction.</p>
        </div>
        
        <div class="card" style="border: 2px solid var(--color-primary, #ff6f00);">
          <h3 class="typo-subtitle" style="text-align: left; margin-bottom: 1rem; color: var(--color-primary, #ff6f00);">Highlighted Card</h3>
          <p class="typo-body">This card has a primary color border to draw attention.</p>
        </div>
      </div>
    </section>

    <!-- FORMS SECTION -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Complete Forms</h2>
      <div class="card">
        <form on:submit|preventDefault={handleFormSubmit} style="display: flex; flex-direction: column; gap: 1.5rem;">
          <div class="form-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1.5rem;">
            <div class="form-group">
              <label class="input-label" for="form-name">Name</label>
              <input id="form-name" class="input-base" type="text" bind:value={formData.name} required />
            </div>
            
            <div class="form-group">
              <label class="input-label" for="form-email">Email</label>
              <input id="form-email" class="input-base" type="email" bind:value={formData.email} required />
            </div>
            
            <div class="form-group">
              <label class="input-label" for="form-date">Date</label>
              <input id="form-date" class="input-base" type="date" bind:value={formData.date} />
            </div>
            
            <div class="form-group">
              <label class="input-label" for="form-select">Select</label>
              <select id="form-select" class="input-base" bind:value={formData.select}>
                <option value="">Choose...</option>
                <option value="opt1">Option 1</option>
                <option value="opt2">Option 2</option>
              </select>
            </div>
          </div>
          
          <div class="form-group">
            <label class="input-label" for="form-textarea">Message</label>
            <textarea id="form-textarea" class="input-base" rows="4" bind:value={formData.textarea}></textarea>
          </div>
          
          <div class="form-group">
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
              <input type="checkbox" bind:checked={formData.checkbox} />
              <span class="typo-body">I agree to the terms and conditions</span>
            </label>
          </div>
          
          <div class="button-group">
            <button type="submit" class="button">Submit Form</button>
            <button type="button" class="button" style="background: var(--color-secondary-bg, #6c757d); box-shadow: 0 4px 0 #545b62;">Cancel</button>
          </div>
        </form>
      </div>
    </section>

    <!-- MODALS SECTION -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Modals</h2>
      <div class="card">
        <p class="typo-body" style="margin-bottom: 1rem;">Click the buttons below to see modal examples:</p>
        <div class="button-group" style="flex-wrap: wrap; gap: 1rem;">
          <button class="button" on:click={openModal}>Open Standard Modal</button>
          <button class="button" on:click={openFormModal}>Open Form Modal</button>
        </div>
      </div>
    </section>

    <!-- LINKS SECTION -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Links</h2>
      <div class="card">
        <div style="display: flex; flex-direction: column; gap: 0.75rem;">
          <a href="#" on:click|preventDefault class="typo-body" style="color: var(--color-primary, #ff6f00); text-decoration: underline;">Primary link</a>
          <a href="#" on:click|preventDefault class="typo-body" style="color: var(--color-text-dark, #333);">Standard text link</a>
          <a href="#" on:click|preventDefault class="typo-body" style="color: var(--color-muted, #777);">Muted link</a>
        </div>
      </div>
    </section>

    <!-- COLOR PALETTE -->
    <section class="kit-section">
      <h2 class="typo-subtitle pb-5">Colour Palette</h2>
      <div class="card">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem;">
          <div style="text-align: center;">
            <div class="color-swatch" data-color="primary" style="background-color: #06402b !important; background: #06402b !important; height: 80px; border-radius: 8px; margin-bottom: 0.5rem; box-shadow: 0 4px 0 #388e3c;"></div>
            <p class="typo-body" style="font-weight: 600;">Primary</p>
            <p class="typo-body" style="font-size: 0.85rem; color: var(--color-muted, #777);">#06402b</p>
          </div>
          <div style="text-align: center;">
            <div class="color-swatch" data-color="hover" style="background-color: #81c784 !important; background: #81c784 !important; height: 80px; border-radius: 8px; margin-bottom: 0.5rem;"></div>
            <p class="typo-body" style="font-weight: 600;">Primary Hover</p>
            <p class="typo-body" style="font-size: 0.85rem; color: var(--color-muted, #777);">#81c784</p>
          </div>
          <div style="text-align: center;">
            <div class="color-swatch" data-color="dark" style="background-color: #388e3c !important; background: #388e3c !important; height: 80px; border-radius: 8px; margin-bottom: 0.5rem;"></div>
            <p class="typo-body" style="font-weight: 600;">Primary Dark</p>
            <p class="typo-body" style="font-size: 0.85rem; color: var(--color-muted, #777);">#388e3c</p>
          </div>
          <div style="text-align: center;">
            <div class="color-swatch" data-color="light" style="background-color: #e1e1e1 !important; background: #e1e1e1 !important; height: 80px; border-radius: 8px; margin-bottom: 0.5rem; border: 1px solid #ccc;"></div>
            <p class="typo-body" style="font-weight: 600;">Primary Light</p>
            <p class="typo-body" style="font-size: 0.85rem; color: var(--color-muted, #777);">#e1e1e1</p>
          </div>
          <div style="text-align: center;">
            <div class="color-swatch" data-color="text" style="background-color: #333333 !important; background: #333333 !important; height: 80px; border-radius: 8px; margin-bottom: 0.5rem;"></div>
            <p class="typo-body" style="font-weight: 600;">Text Dark</p>
            <p class="typo-body" style="font-size: 0.85rem; color: var(--color-muted, #777);">#333333</p>
          </div>
          <div style="text-align: center;">
            <div class="color-swatch" data-color="muted" style="background-color: #777777 !important; background: #777777 !important; height: 80px; border-radius: 8px; margin-bottom: 0.5rem;"></div>
            <p class="typo-body" style="font-weight: 600;">Muted</p>
            <p class="typo-body" style="font-size: 0.85rem; color: var(--color-muted, #777);">#777777</p>
          </div>
          <div style="text-align: center;">
            <div class="color-swatch" data-color="white" style="background-color: #ffffff !important; background: #ffffff !important; height: 80px; border-radius: 8px; margin-bottom: 0.5rem; border: 1px solid #ccc;"></div>
            <p class="typo-body" style="font-weight: 600;">White</p>
            <p class="typo-body" style="font-size: 0.85rem; color: var(--color-muted, #777);">#ffffff</p>
          </div>
          <div style="text-align: center;">
            <div class="color-swatch" data-color="secondary" style="background-color: #f8f8f8 !important; background: #f8f8f8 !important; height: 80px; border-radius: 8px; margin-bottom: 0.5rem; border: 1px solid #ccc;"></div>
            <p class="typo-body" style="font-weight: 600;">Secondary BG</p>
            <p class="typo-body" style="font-size: 0.85rem; color: var(--color-muted, #777);">#f8f8f8</p>
          </div>
        </div>
      </div>
    </section>

  </div>
</div>

<!-- STANDARD MODAL -->
{#if showModal}
  <div class="modal-backdrop" on:click={closeModal} in:fade out:fade>
    <div class="card modal-window typo-body" on:click|stopPropagation in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3 class="typo-subtitle" style="text-align: left; margin-bottom: 1rem;">Standard Modal</h3>
      <p class="typo-body">This is a standard modal dialog used throughout the application. It can contain any content and typically includes action buttons.</p>
      <div class="modal-buttons" style="margin-top: 1.5rem; display: flex; gap: 1rem; justify-content: flex-end;">
        <button class="button small" on:click={closeModal}>Cancel</button>
        <button class="button small" on:click={closeModal}>Confirm</button>
      </div>
    </div>
  </div>
{/if}

<!-- FORM MODAL -->
{#if showFormModal}
  <div class="modal-backdrop" on:click={closeFormModal} in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 600px;" on:click|stopPropagation in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3 class="typo-subtitle" style="text-align: left; margin-bottom: 1rem;">Form Modal</h3>
      <form on:submit|preventDefault={handleFormSubmit} style="display: flex; flex-direction: column; gap: 1rem;">
        <div class="form-group">
          <label class="input-label" for="modal-name">Name</label>
          <input id="modal-name" class="input-base" type="text" bind:value={formData.name} />
        </div>
        <div class="form-group">
          <label class="input-label" for="modal-email">Email</label>
          <input id="modal-email" class="input-base" type="email" bind:value={formData.email} />
        </div>
        <div class="modal-buttons" style="margin-top: 1rem; display: flex; gap: 1rem; justify-content: flex-end;">
          <button type="button" class="button small" on:click={closeFormModal}>Cancel</button>
          <button type="submit" class="button small">Submit</button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  .kit-section {
    margin-bottom: 3rem;
  }

  .kit-section:last-child {
    margin-bottom: 0;
  }

  .card {
    background: white;
    padding: 2rem;
    border-radius: 8px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    border: 1px solid var(--color-border-divider, #ddd);
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .input-label {
    font-weight: 600;
    color: var(--color-text-dark, #333);
    font-size: 0.9rem;
  }

  .input-base {
    width: 100%;
    padding: 0.75rem;
    border: 1px solid var(--color-border-light, #ccc);
    border-radius: 6px;
    font-size: 1rem;
    font-family: var(--font-body);
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  .input-base:focus {
    outline: none;
    border-color: var(--color-primary, #ff6f00);
    box-shadow: 0 0 0 2px rgba(255, 111, 0, 0.2);
  }

  .input-base:disabled {
    background-color: #f5f5f5;
    color: var(--color-muted, #777);
    cursor: not-allowed;
  }

  .input-base[readonly] {
    background-color: #f9f9f9;
    cursor: default;
  }

  .status-badge {
    padding: 0.25rem 0.75rem;
    border-radius: 12px;
    font-size: 0.75rem;
    font-weight: 600;
    display: inline-block;
  }

  .status-badge.active {
    background: #e8f5e9;
    color: #2e7d32;
  }

  .status-badge.pending {
    background: #fff3cd;
    color: #856404;
  }

  .status-badge.inactive {
    background: #f8d7da;
    color: #721c24;
  }

  .status-badge.configured {
    background: #e3f2fd;
    color: #1976d2;
  }

  .status-badge.tokens {
    background: #fff3cd;
    color: #856404;
  }

  .modal-window {
    background: white;
    padding: 2rem;
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    max-height: 90vh;
    overflow-y: auto;
  }

  .modal-buttons {
    display: flex;
    gap: 1rem;
    justify-content: flex-end;
  }

  /* Make checkboxes and radio buttons larger (default size like tool/questionnaire pages) */
  input[type="checkbox"],
  input[type="radio"] {
    width: 20px;
    height: 20px;
    cursor: pointer;
    flex-shrink: 0;
  }

  /* Protect color swatches from branding CSS overrides */
  .color-swatch[data-color] {
    background-color: inherit !important;
    background: inherit !important;
  }
  
  /* More specific protection for each color swatch */
  .color-swatch[data-color="primary"] {
    background-color: #06402b !important;
    background: #06402b !important;
  }
  
  .color-swatch[data-color="hover"] {
    background-color: #81c784 !important;
    background: #81c784 !important;
  }
  
  .color-swatch[data-color="dark"] {
    background-color: #388e3c !important;
    background: #388e3c !important;
  }
  
  .color-swatch[data-color="light"] {
    background-color: #e1e1e1 !important;
    background: #e1e1e1 !important;
  }
  
  .color-swatch[data-color="text"] {
    background-color: #333333 !important;
    background: #333333 !important;
  }
  
  .color-swatch[data-color="muted"] {
    background-color: #777777 !important;
    background: #777777 !important;
  }
  
  .color-swatch[data-color="white"] {
    background-color: #ffffff !important;
    background: #ffffff !important;
  }
  
  .color-swatch[data-color="secondary"] {
    background-color: #f8f8f8 !important;
    background: #f8f8f8 !important;
  }

  /* Mobile view - fix button widths in Buttons section */
  @media (max-width: 768px) {
    /* Stack all buttons vertically in one column */
    .buttons-top-group,
    .buttons-states-group {
      flex-direction: column !important;
      flex-wrap: nowrap !important;
      align-items: stretch !important;
    }
    
    /* Keep buttons in button-groups at auto width (not full width) */
    .button-group .button {
      width: auto !important;
      max-width: none !important;
      min-width: auto !important;
    }

    /* Stack modal buttons vertically and center them on mobile */
    .modal-buttons {
      flex-direction: column !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 0.75rem !important;
    }

    .modal-buttons .button {
      width: 100% !important;
      max-width: 300px !important;
    }

    /* Break table-card out of employer-panel padding for scroll, but maintain right spacing */
    /* The table is inside: content-container > employer-panel > kit-section > table-card */
    /* Both content-container and employer-panel have 1rem padding on left/right */
    
    /* Ensure parent containers allow overflow for negative margins */
    .content-container {
      overflow-x: visible !important;
    }
    
    .employer-panel {
      overflow-x: visible !important;
    }
    
    .kit-section .table-card {
      /* Break out of employer-panel's left padding (1rem) to allow scroll to position 0 */
      margin-left: -0.5rem !important;
      /* Keep right margin at 0 to maintain employer-panel's right padding (1rem) */
      margin-right: 0rem !important;
      /* Width extends only for the left negative margin */
      width: calc(100% + 1rem) !important;
      max-width: calc(100% + 1rem) !important;
      border-radius: 0 !important;
    }

    .table-card {
      overflow-x: auto !important;
      overflow-y: visible !important;
      -webkit-overflow-scrolling: touch;
      /* CRITICAL: Remove ALL styling that creates offset */
      padding: 0 !important;
      /* DON'T set margin: 0 here - let parent .kit-section .table-card control margins */
      border: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      background: white !important;
      scroll-padding: 0 !important;
      scroll-margin: 0 !important;
      box-sizing: border-box !important;
      position: relative;
      /* Width will be set by parent .kit-section .table-card */
      min-width: 0;
      /* CRITICAL: Force scroll to start at position 0 */
      direction: ltr;
    }
    
    /* CRITICAL: Table must start at absolute left edge with NO offset */
    .table-card .employer-table {
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      position: relative !important;
      left: 0 !important;
      transform: translateX(0) !important;
      /* Ensure no inherited spacing */
      border-spacing: 0 !important;
    }

    .employer-table {
      width: max-content !important;
      min-width: 600px !important;
      max-width: none !important;
      border-collapse: collapse;
      table-layout: auto !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    .employer-table th,
    .employer-table td {
      padding-left: 0.75rem;
      padding-right: 0.75rem;
    }

    /* CRITICAL: ABSOLUTE MINIMUM padding on first column - ID must be visible */
    .employer-table th:first-child,
    .employer-table td:first-child {
      padding-left: 0.25rem !important;
    }

    .employer-table th:last-child,
    .employer-table td:last-child {
      padding-right: 1rem;
    }

    /* Scrollbar styling */
    .table-card::-webkit-scrollbar {
      height: 8px;
    }

    .table-card::-webkit-scrollbar-track {
      background: #f1f1f1;
    }

    .table-card::-webkit-scrollbar-thumb {
      background: #888;
      border-radius: 4px;
    }
  }
</style>

