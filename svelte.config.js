import adapter from '@sveltejs/adapter-node';

export default {
  kit: {
    adapter: adapter({
      // Tells the build to go into "build" instead of ".svelte-kit/output"
      out: 'build'
    })
  }
};
