try {
      const mode = localStorage.getItem('flow-theme') || 'light';
      document.documentElement.dataset.theme = mode === 'system' ?
        (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode === 'dark' ? 'dark' : 'light';
    } catch { document.documentElement.dataset.theme = 'light'; }
