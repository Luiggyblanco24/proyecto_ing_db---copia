try {
  if (localStorage.getItem('sutens-sidebar-colapsada') === '1') {
    document.documentElement.classList.add('sidebar-colapsada');
  }
  const temaGuardado = localStorage.getItem('sutens-tema');
  const prefiereOscuro = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const tema = temaGuardado === 'oscuro' || temaGuardado === 'claro'
    ? temaGuardado
    : (prefiereOscuro ? 'oscuro' : 'claro');
  if (tema === 'oscuro') document.documentElement.dataset.tema = 'oscuro';
} catch (error) {}
