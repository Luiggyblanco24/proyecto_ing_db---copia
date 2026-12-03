let saliendo = false;

export async function salir() {
  if (saliendo) return;
  saliendo = true;
  const token = localStorage.getItem('token');
  localStorage.removeItem('token');
  try {
    if (token) {
      const respuesta = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        keepalive: true,
        signal: AbortSignal.timeout(5000),
      });
      if (!respuesta.ok && respuesta.status !== 401) throw new Error('Revocación pendiente');
    }
  } catch {
    console.warn('Se cerró la sesión en este navegador. El servidor no confirmó la revocación.');
  } finally {
    window.location.replace('/');
  }
}
