// Panel de usuarios

let esAdmin = false;
let puedeVerAfiliados = false;
let esDirectivaPrincipal = false;
let esSecretarioGeneral = false;
let puedeGestionarAfiliados = false;
let modoAdministracion = 'pendientes';
let puedeCrearEvento = false;
let puedeSubirBiblioteca = false;
let puedePublicarDocumentos = false;
let perfilActual = null;
let eventosActuales = [];
let documentosBibliotecaActuales = [];
let materiasEducativas = [];
let rolesDisponibles = [];
let usuariosActuales = [];
let subdirectivasDisponibles = [];
let cargosSindicales = [];
let rolesLaboralesDisponibles = [];
let afiliadosVisiblesActuales = [];
const afiliadosSeleccionados = new Map();

// ---------- Utilidades ----------
function escapeHTML(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[caracter]);
}

function badgeEstado(estado) {
  const map = {
    pendiente: 'amarillo',
    aprobado: 'verde',
    rechazado: 'rojo',
    retirado: 'rojo',
    activo: 'verde',
    inactivo: 'gris',
    suspendido: 'amarillo',
  };
  return `<span class="badge ${map[estado] || 'azul'}">${escapeHTML(estado)}</span>`;
}

function badgeRoles(roles) {
  if (!roles || roles.length === 0) return '<span class="badge azul">Sin rol</span>';
  return roles
    .map((r) => `<span class="badge azul">${escapeHTML(r)}</span>`)
    .join(' ');
}

function controlEstadoSindical(afiliado) {
  const estado = afiliado.estado_sindical || 'activo';
  const tieneAsignacion = Boolean(afiliado.id_subdirectiva);
  return `<select aria-label="Estado sindical" data-accion-afiliado="estado-sindical"
      data-id-afiliado="${Number(afiliado.id_afiliado)}" ${afiliado.estado === 'aprobado' ? '' : 'disabled'}>
    <option value="activo" ${estado === 'activo' ? 'selected' : ''} ${tieneAsignacion ? '' : 'disabled'}>Activo</option>
    <option value="inactivo" ${estado === 'inactivo' ? 'selected' : ''}>Inactivo</option>
  </select>`;
}

function nombreCompleto(a) {
  return [a.nombre1, a.nombre2, a.apellido1, a.apellido2].filter(Boolean).join(' ');
}

function parametrosFiltros(scope) {
  const parametros = new URLSearchParams();
  const busqueda = document.getElementById(`filtro-${scope}-q`).value.trim();
  const cargo = document.getElementById(`filtro-${scope}-cargo`).value;
  const rol = document.getElementById(`filtro-${scope}-rol`).value;
  const subdirectiva = document.getElementById(`filtro-${scope}-subdirectiva`).value;
  if (busqueda) parametros.set('q', busqueda);
  if (cargo) parametros.set('cargo', cargo);
  if (rol) parametros.set('rol', rol);
  if (subdirectiva) parametros.set('id_subdirectiva', subdirectiva);
  if (scope === 'global') {
    const estado = modoAdministracion === 'pendientes'
      ? 'pendiente'
      : document.getElementById('filtro-global-estado').value;
    const estadoSindical = document.getElementById('filtro-global-sindical').value;
    if (estado) parametros.set('estado', estado);
    if (estadoSindical) parametros.set('estado_sindical', estadoSindical);
  }
  return parametros;
}

function poblarFiltrosAfiliados() {
  for (const scope of ['local', 'global']) {
    const selectorCargo = document.getElementById(`filtro-${scope}-cargo`);
    const selectorRol = document.getElementById(`filtro-${scope}-rol`);
    const selectorSubdirectiva = document.getElementById(`filtro-${scope}-subdirectiva`);
    if (!selectorCargo || !selectorRol || !selectorSubdirectiva) continue;
    selectorCargo.innerHTML = '<option value="">Todos los cargos</option>' + cargosSindicales.map((cargo) =>
      `<option value="${escapeHTML(cargo.nombre)}">${escapeHTML(cargo.nombre)}</option>`
    ).join('');
    selectorRol.innerHTML = '<option value="">Todos los roles educativos</option>' + rolesLaboralesDisponibles.map((rol) =>
      `<option value="${escapeHTML(rol.nombre)}">${escapeHTML(rol.nombre)}</option>`
    ).join('');
    selectorSubdirectiva.innerHTML = '<option value="">Todas las subdirectivas</option>' + subdirectivasDisponibles.map((subdirectiva) =>
      `<option value="${escapeHTML(subdirectiva.id_subdirectiva)}">${escapeHTML(subdirectiva.nombre)}</option>`
    ).join('');
  }
}

function actualizarSeleccion(scope) {
  const toolbar = document.getElementById(`acciones-${scope === 'global' ? 'globales' : 'locales'}`);
  const contador = document.getElementById(`contador-${scope}`);
  if (!toolbar || !contador) return;
  const cantidad = [...afiliadosSeleccionados.values()].filter((seleccion) => seleccion.scope === scope).length;
  toolbar.hidden = cantidad === 0;
  contador.textContent = cantidad
    ? `${cantidad} seleccionados · Se exportarán solo los elegidos`
    : 'Sin selección · Se exportarán todos los resultados filtrados';
  toolbar.querySelectorAll('[data-accion-seleccion="copiar"], [data-accion-seleccion^="correo-"]').forEach((boton) => {
    boton.hidden = cantidad === 0;
  });
}

function limpiarSeleccion(scope) {
  for (const [id, seleccion] of afiliadosSeleccionados) {
    if (seleccion.scope === scope) afiliadosSeleccionados.delete(id);
  }
  const seleccionarTodos = document.querySelector(`.seleccionar-todos[data-scope="${scope}"]`);
  if (seleccionarTodos) seleccionarTodos.checked = false;
  actualizarSeleccion(scope);
}

function renderizarCasilla(afiliado, scope) {
  const id = String(afiliado.id_afiliado);
  const seleccion = afiliadosSeleccionados.get(id);
  return `<input class="selector-afiliado" type="checkbox" data-scope="${scope}" value="${escapeHTML(id)}" aria-label="Seleccionar ${escapeHTML(nombreCompleto(afiliado))}" ${seleccion?.scope === scope ? 'checked' : ''} />`;
}

async function copiarCorreosSeleccionados(scope) {
  const correos = [...new Set([...afiliadosSeleccionados.values()]
    .filter((seleccion) => seleccion.scope === scope)
    .map((seleccion) => seleccion.afiliado.correo)
    .filter(Boolean))];
  if (correos.length === 0) throw new Error('Los afiliados seleccionados no tienen correos registrados');
  await navigator.clipboard.writeText(correos.join('; '));
  return correos.length;
}

function redactarCorreoSeleccionados(scope) {
  const correos = [...new Set([...afiliadosSeleccionados.values()]
    .filter((seleccion) => seleccion.scope === scope)
    .map((seleccion) => seleccion.afiliado.correo)
    .filter(Boolean))];
  if (correos.length === 0) throw new Error('Los afiliados seleccionados no tienen correos registrados');
  if (correos.length > 50) throw new Error('Selecciona como máximo 50 destinatarios para abrir el correo');
  window.location.href = `mailto:?bcc=${encodeURIComponent(correos.join(','))}`;
  return correos.length;
}

async function descargarAfiliados(formato, scope) {
  const ruta = scope === 'global' ? '/api/afiliados/exportar' : '/api/membresia/exportar';
  const seleccionados = [...afiliadosSeleccionados.values()]
    .filter((seleccion) => seleccion.scope === scope)
    .map((seleccion) => String(seleccion.afiliado.id_afiliado));
  const queryString = seleccionados.length ? '' : parametrosFiltros(scope).toString();
  const respuesta = await fetch(`${ruta}?${queryString}${queryString ? '&' : ''}${seleccionados.length ? '' : `formato=${formato}`}`, {
    method: seleccionados.length ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${getToken()}`,
      ...(seleccionados.length ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(seleccionados.length ? { body: JSON.stringify({ ids: seleccionados, formato }) } : {}),
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new Error(error.error || 'No se pudo descargar el archivo');
  }
  const blob = await respuesta.blob();
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `afiliados-sutens.${formato === 'excel' ? 'xlsx' : 'pdf'}`;
  enlace.click();
  URL.revokeObjectURL(url);
}

// ---------- Cargar perfil del usuario ----------
async function cargarPerfil() {
  try {
    const perfil = await apiFetch('/api/auth/me');
    if (perfil.requiere_cambio_contrasena) {
      window.location.href = '/change-password.html';
      return;
    }
    perfilActual = perfil;
    document.getElementById('nombre-usuario').textContent =
      `Hola, ${[perfil.nombre1, perfil.apellido1].filter(Boolean).join(' ')}`;
    document.getElementById('titulo-bienvenida').textContent =
      `Bienvenido, ${[perfil.nombre1, perfil.apellido1].filter(Boolean).join(' ')}`;
    document.getElementById('cuenta-nombre1').value = perfil.nombre1 || '';
    document.getElementById('cuenta-nombre2').value = perfil.nombre2 || '';
    document.getElementById('cuenta-apellido1').value = perfil.apellido1 || '';
    document.getElementById('cuenta-apellido2').value = perfil.apellido2 || '';
    document.getElementById('cuenta-correo').value = perfil.correo || '';
    document.getElementById('btn-guardar-foto').hidden = true;
    actualizarEstadoCuenta();
    document.getElementById('avatar-iniciales').textContent =
      [perfil.nombre1, perfil.apellido1].filter(Boolean).map((parte) => parte[0]).join('').toLocaleUpperCase('es');
    const avatares = [document.getElementById('avatar-topbar'), document.getElementById('avatar-cuenta')].filter(Boolean);
    avatares.forEach((avatar) => {
      if (perfil.foto_perfil_url) {
        avatar.src = perfil.foto_perfil_url;
        avatar.hidden = false;
      } else {
        avatar.removeAttribute('src');
        avatar.hidden = true;
      }
    });
    document.getElementById('avatar-iniciales').hidden = Boolean(perfil.foto_perfil_url);

    esAdmin = perfil.roles.includes('Administrador SUTENS');
    const cargosPrincipales = [
      'Presidente General', 'Vicepresidente General', 'Secretario General', 'Fiscal General', 'Tesorero General',
    ];
    esDirectivaPrincipal = perfil.estado_sindical === 'activo' && cargosPrincipales.includes(perfil.cargo_departamental);
    esSecretarioGeneral = esDirectivaPrincipal && perfil.cargo_departamental === 'Secretario General';
    puedePublicarDocumentos = esAdmin || (
      perfil.estado === 'aprobado' && perfil.estado_sindical === 'activo' && esDirectivaPrincipal
    );
    puedeGestionarAfiliados = esAdmin || esDirectivaPrincipal;
    document.getElementById('filtro-local-subdirectiva').hidden = !puedeGestionarAfiliados;
    puedeCrearEvento = esAdmin || esDirectivaPrincipal || (
      perfil.estado === 'aprobado' && perfil.estado_sindical === 'activo' &&
      ['Presidente', 'Vicepresidente', 'Secretario', 'Fiscal', 'Tesorero'].includes(perfil.cargo_sindical)
    );
    puedeSubirBiblioteca = esAdmin || (
      perfil.estado === 'aprobado' && perfil.estado_sindical === 'activo' &&
      ['Presidente', 'Vicepresidente', 'Secretario', 'Fiscal', 'Presidente General', 'Vicepresidente General', 'Secretario General', 'Fiscal General']
        .some((cargo) => [perfil.cargo_sindical, perfil.cargo_departamental].includes(cargo))
    );
    puedeVerAfiliados = puedeGestionarAfiliados ||
      (perfil.estado_sindical === 'activo' && ['Presidente', 'Vicepresidente', 'Secretario', 'Fiscal'].includes(perfil.cargo_sindical));
    document.getElementById('roles-usuario').innerHTML = badgeRoles(perfil.roles);
    document.getElementById('detalle-bienvenida').textContent = [
      perfil.cargo_departamental,
      perfil.cargo_departamental === perfil.cargo_sindical ? null : perfil.cargo_sindical,
      perfil.rol_laboral,
      perfil.subdirectiva,
      perfil.institucion,
      perfil.sede,
    ].filter(Boolean).join(' · ') || 'Afiliado SUTENS';

    if (esAdmin) document.getElementById('btn-registrar').style.display = 'inline-block';
    if (puedeGestionarAfiliados) cargarPendientesKpi();
    if (esAdmin || esDirectivaPrincipal) {
      document.getElementById('btn-crear-subdirectiva').style.display = 'inline-block';
      document.getElementById('btn-crear-institucion').style.display = 'inline-block';
      document.getElementById('btn-crear-sede').style.display = 'inline-block';
      document.getElementById('menu-crear-estructura').hidden = false;
    }
    document.getElementById('btn-crear-evento').hidden = !puedeCrearEvento;
    document.getElementById('campo-evento-subdirectiva').hidden = !(esAdmin || esDirectivaPrincipal);
    document.getElementById('evento-subdirectiva').required = esAdmin || esDirectivaPrincipal;
    document.getElementById('btn-subir-documento').hidden = !puedeSubirBiblioteca;
    document.getElementById('campo-documento-subdirectiva').hidden = !esAdmin;
    document.getElementById('nav-portada').hidden = !(esAdmin || (
      perfil.cargo_departamental && perfil.estado === 'aprobado' && perfil.estado_sindical === 'activo'
    ));
    document.getElementById('nav-administracion').hidden = !(esAdmin || esDirectivaPrincipal);
    document.getElementById('gestion-catalogos-roles').hidden = !esAdmin;
    if (puedeVerAfiliados) document.getElementById('nav-afiliados').hidden = false;
    renderizarOpcionesInicio();
    InicioUI.pintarHero(perfil, [perfil.nombre1, perfil.apellido1].filter(Boolean).join(' '));
    InicioUI.cargarActividadesYDocumentos();
    document.dispatchEvent(new CustomEvent('sutens:perfil-cargado'));
    if (perfil.estado === 'aprobado') {
      await cargarEstadisticasAfiliacion();
    } else {
      InicioUI.setIndicador('indicador-afiliados', null, { mostrar: false });
      document.getElementById('estadisticas-afiliacion').hidden = true;
    }
  } catch (err) {
    // Token inválido o expirado
    cerrarSesion();
  }
}

document.addEventListener('sutens:perfil-actualizado', () => { void cargarPerfil(); });

async function cargarEstadisticasAfiliacion() {
  const seccion = document.getElementById('estadisticas-afiliacion');
  const contenido = document.getElementById('contenido-estadisticas-afiliacion');
  const mensaje = document.getElementById('mensaje-estadisticas-afiliacion');
  const reintentar = document.getElementById('btn-reintentar-estadisticas');
  seccion.hidden = false;
  mensaje.textContent = '';
  mensaje.className = 'mensaje';
  if (reintentar) reintentar.hidden = true;
  contenido.setAttribute('aria-busy', 'true');
  contenido.innerHTML = `
    <div class="paneles-estadisticas">
      <div class="panel-grafica">
        <div class="panel-grafica__cabecera">
          <h3 class="panel-grafica__titulo">Afiliados por subdirectiva</h3>
        </div>
        <div class="panel-grafica__cuerpo"><span class="skeleton bloque"></span></div>
      </div>
      <div class="panel-grafica">
        <div class="panel-grafica__cabecera">
          <h3 class="panel-grafica__titulo">Crecimiento de los últimos 6 meses</h3>
        </div>
        <div class="panel-grafica__cuerpo"><span class="skeleton bloque"></span></div>
      </div>
    </div>`;

  try {
    const estadisticas = await apiFetch('/api/membresia/estadisticas');
    document.getElementById('titulo-estadisticas-afiliacion').textContent =
      estadisticas.alcance === 'departamental' ? 'Afiliación departamental' : estadisticas.nombre_subdirectiva;
    InicioUI.setIndicador('indicador-afiliados', estadisticas.total_afiliados, { mostrar: true });

    if (estadisticas.alcance !== 'departamental') {
      InicioUI.setIndicador('indicador-altas', null, { mostrar: false });
      InicioUI.setIndicador('indicador-subdirectivas', null, { mostrar: false });
      contenido.innerHTML = `
        <article class="estadistica-panel estadistica-resumen">
          <span class="sobrelinea">AFILIADOS APROBADOS</span>
          <strong>${Number(estadisticas.total_afiliados).toLocaleString('es-CO')}</strong>
          <p>${escapeHTML(estadisticas.nombre_subdirectiva || 'Tu subdirectiva')}</p>
        </article>`;
      return;
    }

    const subdirectivas = Array.isArray(estadisticas.subdirectivas) ? estadisticas.subdirectivas : [];
    const crecimiento = Array.isArray(estadisticas.crecimiento) ? estadisticas.crecimiento : [];
    const ultimoMes = crecimiento[crecimiento.length - 1];
    InicioUI.setIndicador('indicador-subdirectivas', subdirectivas.length, { mostrar: true });
    InicioUI.setIndicador('indicador-altas', ultimoMes ? ultimoMes.nuevas_altas : null, { mostrar: Boolean(ultimoMes) });

    const barras = subdirectivas.length
      ? Graficas.barrasHorizontales(
        subdirectivas.map((subdirectiva) => ({
          etiqueta: subdirectiva.nombre,
          valor: subdirectiva.total_afiliados,
        })),
        {
          titulo: 'Afiliados por subdirectiva',
          descripcion: subdirectivas
            .map((subdirectiva) => `${subdirectiva.nombre}: ${Number(subdirectiva.total_afiliados).toLocaleString('es-CO')} afiliados`)
            .join('. '),
        },
      )
      : UI.estadoVacio({ icono: 'red', mensaje: 'Aún no hay subdirectivas registradas.' });

    const linea = crecimiento.length
      ? Graficas.lineaCrecimiento(
        crecimiento.map((mes) => ({
          etiqueta: mes.etiqueta,
          valor: mes.nuevas_altas,
        })),
        {
          titulo: 'Crecimiento de los últimos 6 meses',
          descripcion: crecimiento
            .map((mes) => `${mes.etiqueta}: ${Number(mes.nuevas_altas).toLocaleString('es-CO')} altas`)
            .join('. '),
        },
      )
      : UI.estadoVacio({ icono: 'calendario', mensaje: 'Aún no hay altas registradas en este periodo.' });

    const notaCrecimiento = ultimoMes
      ? `${Number(ultimoMes.nuevas_altas).toLocaleString('es-CO')} altas este mes`
      : 'Sin altas este mes';

    contenido.innerHTML = `
      <div class="paneles-estadisticas">
        <article class="panel-grafica">
          <div class="panel-grafica__cabecera">
            <h3 class="panel-grafica__titulo">Afiliados por subdirectiva</h3>
            <span class="panel-grafica__nota">${subdirectivas.length} subdirectivas</span>
          </div>
          <div class="panel-grafica__cuerpo">${barras}</div>
        </article>
        <article class="panel-grafica">
          <div class="panel-grafica__cabecera">
            <h3 class="panel-grafica__titulo">Crecimiento de los últimos 6 meses</h3>
            <span class="panel-grafica__nota">${escapeHTML(notaCrecimiento)}</span>
          </div>
          <div class="panel-grafica__cuerpo">${linea}</div>
        </article>
      </div>`;
  } catch (error) {
    contenido.replaceChildren();
    mensaje.textContent = error.message;
    mensaje.className = 'mensaje error visible';
    if (reintentar) reintentar.hidden = false;
    InicioUI.setIndicador('indicador-afiliados', null, { mostrar: true });
    InicioUI.setIndicador('indicador-altas', null, { mostrar: false });
    InicioUI.setIndicador('indicador-subdirectivas', null, { mostrar: false });
  } finally {
    contenido.setAttribute('aria-busy', 'false');
    document.getElementById('hero-indicadores')?.setAttribute('aria-busy', 'false');
  }
}

async function cargarPendientesKpi() {
  try {
    const pendientes = await apiFetch('/api/afiliados?estado=pendiente');
    InicioUI.setIndicador(
      'indicador-pendientes',
      Array.isArray(pendientes) ? pendientes.length : null,
      { mostrar: true },
    );
  } catch {
    InicioUI.setIndicador('indicador-pendientes', null, { mostrar: false });
  }
}

function renderizarOpcionesInicio() {
  const opciones = [
    { vista: 'vista-directorio', titulo: 'Estructura sindical', detalle: 'Subdirectivas, instituciones y sedes' },
    { vista: 'vista-calendario', titulo: 'Calendario', detalle: 'Próximas actividades sindicales' },
    { vista: 'vista-biblioteca', titulo: 'Biblioteca sindical', detalle: 'Actas, permisos, decretos y más' },
  ];
  if (esAdmin || esDirectivaPrincipal || puedeVerAfiliados) {
    opciones.push({
      vista: 'vista-afiliados',
      titulo: esAdmin || esDirectivaPrincipal ? 'Afiliados' : 'Afiliados de mi subdirectiva',
      detalle: esAdmin || esDirectivaPrincipal ? 'Consulta el padrón general' : perfilActual?.subdirectiva || 'Consulta tu subdirectiva',
    });
  }
  if (esAdmin || esDirectivaPrincipal) {
    opciones.push({ vista: 'vista-administracion', titulo: 'Administración', detalle: 'Gestión sindical' });
  }

  document.getElementById('opciones-inicio').dataset.total = String(opciones.length);
  document.getElementById('opciones-inicio').innerHTML = opciones
    .map((opcion, indice) => InicioUI.featureCard(opcion, indice)).join('');
  document.querySelectorAll('#opciones-inicio [data-vista]').forEach((boton) => {
    boton.addEventListener('click', () => mostrarVista(boton.dataset.vista));
  });
}

async function mostrarVista(idVista) {
  document.querySelectorAll('.vista').forEach((vista) => {
    vista.hidden = vista.id !== idVista;
  });
  document.querySelectorAll('.nav-vista').forEach((boton) => {
    const esActivo = boton.dataset.vista === idVista;
    boton.classList.toggle('activo', esActivo);
    if (esActivo) {
      boton.setAttribute('aria-current', 'page');
    } else {
      boton.removeAttribute('aria-current');
    }
  });
  cerrarSidebarMovil(true);

  if (idVista === 'vista-portada' && !document.getElementById('nav-portada').hidden) await cargarEditorPortada();
  if (idVista === 'vista-directorio') await cargarDirectorio();
  if (idVista === 'vista-calendario') await cargarEventos();
  if (idVista === 'vista-biblioteca') await cargarBiblioteca();
  if (idVista === 'vista-biblioteca-educativa') await cargarBibliotecaEducativa();
  if (idVista === 'vista-afiliados') await cargarAfiliadosVisibles();
  if (idVista === 'vista-administracion' && puedeGestionarAfiliados) await cargarUsuarios();
}

window.SUTENSChatbotDashboard = {
  navegarA: (destino) => {
    const vistas = {
      inicio: 'vista-inicio',
      calendario: 'vista-calendario',
      'mi-cuenta': 'vista-cuenta',
      estructura: 'vista-directorio',
      biblioteca: 'vista-biblioteca',
      'biblioteca-educativa': 'vista-biblioteca-educativa',
      afiliados: 'vista-afiliados',
      administracion: 'vista-administracion',
    };
    if (!Object.hasOwn(vistas, destino)) return false;
    if (destino === 'afiliados' && !puedeVerAfiliados) return false;
    if (destino === 'administracion' && !puedeGestionarAfiliados) return false;
    void mostrarVista(vistas[destino]);
    return true;
  },
  obtenerCapacidades: () => perfilActual?.chatbot_capacidades || {},
  obtenerDatosPropios: () => {
    if (!perfilActual) return null;
    return {
      nombre: [perfilActual.nombre1, perfilActual.nombre2, perfilActual.apellido1, perfilActual.apellido2]
        .filter(Boolean).join(' '),
      correo: perfilActual.correo,
      nombre1: perfilActual.nombre1 || '',
      nombre2: perfilActual.nombre2 || '',
      apellido1: perfilActual.apellido1 || '',
      apellido2: perfilActual.apellido2 || '',
      estadoAfiliacion: perfilActual.estado,
      estadoSindical: perfilActual.estado_sindical,
      subdirectiva: perfilActual.subdirectiva,
      institucion: perfilActual.institucion,
      sede: perfilActual.sede,
      cargo: perfilActual.cargo_departamental || perfilActual.cargo_sindical,
    };
  },
  iaDisponible: () => perfilActual?.chatbot_ia_disponible,
  chatbotHabilitado: () => perfilActual?.chatbot_habilitado === true,
};

function puedeMarcarEventoRealizado(evento) {
  if (esAdmin || esDirectivaPrincipal) return true;
  return puedeCrearEvento && !evento.es_principal &&
    String(perfilActual?.id_subdirectiva) === String(evento.id_subdirectiva);
}

async function cargarEventos() {
  const lista = document.getElementById('lista-eventos');
  const mensaje = document.getElementById('mensaje-calendario');
  mensaje.className = 'mensaje';
  lista.innerHTML = UI.skeletonTarjetas(3);
  try {
    eventosActuales = await apiFetch('/api/calendario/eventos');
    const siguiente = eventosActuales.find((evento) =>
      evento.estado === 'programado' && new Date(evento.fecha_inicio) >= new Date()
    );
    const recordatorio = document.getElementById('recordatorio-evento');
    recordatorio.hidden = !siguiente;
    if (siguiente) {
      recordatorio.dataset.idEvento = String(siguiente.id_evento);
      document.getElementById('recordatorio-titulo').textContent = siguiente.titulo;
      document.getElementById('recordatorio-detalle').textContent =
        `${new Date(siguiente.fecha_inicio).toLocaleString('es-CO')} · ${siguiente.subdirectiva || 'Directiva Departamental'}`;
    }

    pintarEventos();
  } catch (err) {
    lista.innerHTML = '';
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
    document.getElementById('recordatorio-evento').hidden = true;
  }
}

function pintarEventos() {
  const lista = document.getElementById('lista-eventos');
  const mensaje = document.getElementById('mensaje-calendario');
  try {
    CalendarioUI.resumir(eventosActuales);
    if (eventosActuales.length === 0) {
      lista.innerHTML = UI.estadoVacio({
        icono: 'calendario',
        mensaje: 'No hay actividades programadas para tu alcance.',
        accion: document.getElementById('btn-crear-evento').hidden ? null : { id: 'btn-crear-evento', texto: '+ Crear actividad' },
      });
      return;
    }
    const visibles = CalendarioUI.filtrar(eventosActuales);
    if (visibles.length === 0) {
      lista.innerHTML = UI.estadoVacio({
        icono: 'calendario',
        mensaje: 'No hay actividades con este filtro.',
        accion: { id: 'cal-estado-todos', texto: 'Ver todas' },
      });
      return;
    }
    lista.innerHTML = visibles.map((evento, indice) => {
      const fechaInicio = new Date(evento.fecha_inicio);
      const fechaFin = evento.fecha_fin ? new Date(evento.fecha_fin) : null;
      const inicioPasado = fechaInicio <= new Date();
      const finConfirmacion = fechaFin || new Date(fechaInicio.getTime() + 3 * 3600 * 1000);
      const puedeConfirmar = perfilActual?.estado === 'aprobado' &&
        evento.estado === 'programado' && new Date() < finConfirmacion;
      const puedeEliminar = esAdmin || esDirectivaPrincipal;
      const puedeCompletar = evento.estado === 'programado' && inicioPasado && puedeMarcarEventoRealizado(evento);
      const puedeCancelar = evento.estado === 'programado' && !inicioPasado && puedeMarcarEventoRealizado(evento);
      const etiquetasEstado = {
        programado: ['amarillo', 'Programada'],
        realizado: ['verde', 'Realizada'],
        cancelado: ['rojo', 'Cancelada'],
      };
      const [claseEstado, textoEstado] = etiquetasEstado[evento.estado] || etiquetasEstado.programado;
      return `
        <article id="evento-${Number(evento.id_evento)}" class="evento-item estado-${escapeHTML(evento.estado || 'programado')}" tabindex="-1" style="--i:${Math.min(indice, 8)}">
          <div class="evento-fecha">
            <span>${escapeHTML(fechaInicio.toLocaleDateString('es-CO', { weekday: 'short' }))}</span>
            <strong>${escapeHTML(fechaInicio.toLocaleDateString('es-CO', { day: '2-digit' }))}</strong>
            <span class="evento-mes">${escapeHTML(fechaInicio.toLocaleDateString('es-CO', { month: 'short' }).replace('.', ''))}</span>
            <time datetime="${escapeHTML(fechaInicio.toISOString())}">${escapeHTML(fechaInicio.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }))}</time>
          </div>
          <div class="evento-contenido">
            <div class="evento-titulo">
              <h3>${escapeHTML(evento.titulo)}</h3>
              <span class="badge azul">${escapeHTML(evento.tipo)}</span>
              <span class="badge ${claseEstado}">${textoEstado}</span>
            </div>
            <p>${escapeHTML(evento.descripcion || 'Sin detalles adicionales')}</p>
            <span class="evento-metadata">${escapeHTML(evento.subdirectiva || 'Directiva Departamental')}${evento.lugar ? ` · ${escapeHTML(evento.lugar)}` : ''}${fechaFin ? ` · Hasta ${escapeHTML(fechaFin.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }))}` : ''}</span>
            ${evento.motivo_cancelacion ? `<p class="motivo-cancelacion">Motivo de cancelación: ${escapeHTML(evento.motivo_cancelacion)}</p>` : ''}
            <div class="evento-acciones">
              <div class="evento-confirmados">
                ${UI.avatares((evento.asistentes || []).map((asistente) => asistente.nombre), Number(evento.asistentes_confirmados) || 0)}
                <span class="evento-asistencia">${Number(evento.asistentes_confirmados) || 0} asistencia${Number(evento.asistentes_confirmados) === 1 ? '' : 's'} confirmada${Number(evento.asistentes_confirmados) === 1 ? '' : 's'}</span>
              </div>
              <div class="evento-botones">
                ${evento.estado === 'realizado' && evento.mi_asistencia ? '<span class="badge verde">Asistencia confirmada</span>' : ''}
                ${puedeConfirmar ? `<button class="btn ${evento.mi_asistencia ? 'btn-secundario' : 'btn-primario'} btn-sm btn-asistencia" type="button" data-id-evento="${Number(evento.id_evento)}" data-confirmada="${!evento.mi_asistencia}">${evento.mi_asistencia ? 'Cancelar asistencia' : 'Confirmar asistencia'}</button>` : ''}
                ${puedeCompletar ? `<button class="btn btn-primario btn-sm btn-evento-realizado" type="button" data-id-evento="${Number(evento.id_evento)}">Marcar como realizada</button>` : ''}
                ${puedeMarcarEventoRealizado(evento) && Number(evento.asistentes_confirmados) > 0 ? `
                  <details class="menu-acciones">
                    <summary class="btn btn-secundario btn-sm">Descargar ${UI.svg(UI.iconos.abajo, 14)}</summary>
                    <div class="menu-acciones__lista">
                      <button class="btn-menu btn-exportar-asistentes" type="button" data-id-evento="${Number(evento.id_evento)}" data-formato="excel">Descargar Excel</button>
                      <button class="btn-menu btn-exportar-asistentes" type="button" data-id-evento="${Number(evento.id_evento)}" data-formato="pdf">Descargar PDF</button>
                    </div>
                  </details>` : ''}
                ${puedeCancelar || puedeEliminar ? `
                  <details class="menu-acciones menu-mas">
                    <summary class="btn-icono" aria-label="Más acciones" title="Más acciones">${UI.svg(UI.iconos.mas, 18)}</summary>
                    <div class="menu-acciones__lista">
                      ${puedeCancelar ? `<button class="btn-menu btn-evento-cancelar" type="button" data-id-evento="${Number(evento.id_evento)}">Cancelar actividad</button>` : ''}
                      ${puedeEliminar ? `<button class="btn-menu btn-menu--peligro btn-evento-eliminar" type="button" data-id-evento="${Number(evento.id_evento)}">Eliminar</button>` : ''}
                    </div>
                  </details>` : ''}
              </div>
              ${Array.isArray(evento.asistentes) ? `<details class="evento-asistentes">
                <summary>Ver quiénes confirmaron (${Number(evento.asistentes_confirmados) || 0})</summary>
                ${evento.asistentes?.length
                  ? `<ul>${evento.asistentes.map((asistente) => `<li>${escapeHTML(asistente.nombre)}</li>`).join('')}</ul>`
                  : '<p>Aún no hay confirmaciones.</p>'}
              </details>` : ''}
            </div>
          </div>
        </article>
      `;
    }).join('');
    document.querySelectorAll('.btn-asistencia').forEach((boton) => {
      boton.addEventListener('click', () => cambiarAsistenciaEvento(boton));
    });
    document.querySelectorAll('.btn-evento-realizado').forEach((boton) => {
      boton.addEventListener('click', () => completarEvento(boton));
    });
    document.querySelectorAll('.btn-exportar-asistentes').forEach((boton) => {
      boton.addEventListener('click', () => descargarAsistentes(boton));
    });
    document.querySelectorAll('.btn-evento-eliminar').forEach((boton) => {
      boton.addEventListener('click', () => eliminarEventoCalendario(boton));
    });
    document.querySelectorAll('.btn-evento-cancelar').forEach((boton) => {
      boton.addEventListener('click', () => cancelarEventoCalendario(boton));
    });
  } catch (err) {
    lista.innerHTML = '';
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
    document.getElementById('recordatorio-evento').hidden = true;
  }
}

async function abrirEventoRecordado() {
  const idEvento = document.getElementById('recordatorio-evento').dataset.idEvento;
  if (idEvento) await abrirEvento(idEvento);
}

async function abrirEvento(idEvento) {
  await mostrarVista('vista-calendario');
  let tarjeta = document.getElementById(`evento-${Number(idEvento)}`);
  if (!tarjeta) {
    CalendarioUI.mostrarTodo();
    tarjeta = document.getElementById(`evento-${Number(idEvento)}`);
  }
  if (!tarjeta) return;

  tarjeta.classList.remove('evento-destacado');
  void tarjeta.offsetWidth;
  tarjeta.classList.add('evento-destacado');
  tarjeta.scrollIntoView({ behavior: 'smooth', block: 'center' });
  tarjeta.focus({ preventScroll: true });
}

async function eliminarEventoCalendario(boton) {
  const confirmado = await UI.confirmar({
    titulo: 'Eliminar actividad',
    descripcion: '¿Eliminar esta actividad? Dejará de mostrarse a todos los afiliados.',
    variante: 'peligro',
    textoConfirmar: 'Eliminar actividad',
  });
  if (!confirmado) return;
  const mensaje = document.getElementById('mensaje-calendario');
  boton.disabled = true;
  try {
    const resultado = await apiFetch(`/api/calendario/eventos/${boton.dataset.idEvento}`, { method: 'DELETE' });
    await cargarEventos();
    await cargarNotificaciones();
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
    boton.disabled = false;
  }
}

async function descargarAsistentes(boton) {
  const mensaje = document.getElementById('mensaje-calendario');
  const { idEvento, formato } = boton.dataset;
  boton.disabled = true;
  try {
    const respuesta = await fetch(`/api/calendario/eventos/${idEvento}/asistentes/exportar?formato=${formato}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!respuesta.ok) {
      const error = await respuesta.json().catch(() => ({}));
      throw new Error(error.error || 'No se pudo descargar la lista de asistentes');
    }
    const url = URL.createObjectURL(await respuesta.blob());
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `asistentes-evento-${idEvento}.${formato === 'excel' ? 'xlsx' : 'pdf'}`;
    enlace.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  } finally {
    boton.disabled = false;
  }
}

// ---------- Notificaciones de actividades ----------
async function cargarNotificaciones() {
  const contador = document.getElementById('contador-notificaciones');
  const lista = document.getElementById('lista-notificaciones');
  try {
    const notificaciones = await apiFetch('/api/calendario/notificaciones');
    contador.textContent = notificaciones.length > 9 ? '9+' : String(notificaciones.length);
    contador.hidden = notificaciones.length === 0;
    document.getElementById('btn-leer-notificaciones').hidden = notificaciones.length === 0;
    lista.innerHTML = notificaciones.length === 0
      ? '<li class="sin-notificaciones">No tienes actividades pendientes por revisar.</li>'
      : notificaciones.map((notificacion) => `
        <li>
          <button type="button" data-id-evento="${Number(notificacion.id_evento)}">
            <strong>${escapeHTML(notificacion.titulo)}</strong>
            <span>${escapeHTML(new Date(notificacion.fecha_inicio).toLocaleString('es-CO'))} · ${escapeHTML(notificacion.subdirectiva || 'Directiva Departamental')}</span>
          </button>
        </li>`).join('');
  } catch {
    // Un fallo de red no debe interrumpir el panel.
  }
}

function alternarPanelNotificaciones(abrir) {
  const panel = document.getElementById('panel-notificaciones');
  const boton = document.getElementById('btn-notificaciones');
  panel.hidden = !abrir;
  boton.setAttribute('aria-expanded', String(abrir));
  if (abrir) cargarNotificaciones();
}

async function marcarNotificacionesLeidas(idEvento) {
  await apiFetch('/api/calendario/notificaciones/leer', {
    method: 'PATCH',
    body: JSON.stringify(idEvento ? { id_evento: idEvento } : {}),
  });
  await cargarNotificaciones();
}

document.getElementById('btn-notificaciones').addEventListener('click', (event) => {
  event.stopPropagation();
  alternarPanelNotificaciones(document.getElementById('panel-notificaciones').hidden);
});
document.getElementById('btn-leer-notificaciones').addEventListener('click', () => marcarNotificacionesLeidas());
document.getElementById('lista-notificaciones').addEventListener('click', async (event) => {
  const boton = event.target.closest('button[data-id-evento]');
  if (!boton) return;
  alternarPanelNotificaciones(false);
  await marcarNotificacionesLeidas(boton.dataset.idEvento).catch(() => {});
  await abrirEvento(boton.dataset.idEvento);
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.notificaciones')) alternarPanelNotificaciones(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') alternarPanelNotificaciones(false);
});
setInterval(() => {
  if (document.visibilityState === 'visible') cargarNotificaciones();
}, 60000);

async function cambiarAsistenciaEvento(boton) {
  const mensaje = document.getElementById('mensaje-calendario');
  boton.disabled = true;
  try {
    const resultado = await apiFetch(`/api/calendario/eventos/${boton.dataset.idEvento}/asistencia`, {
      method: 'PATCH',
      body: JSON.stringify({ confirmada: boton.dataset.confirmada === 'true' }),
    });
    await cargarEventos();
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
    boton.disabled = false;
  }
}

async function completarEvento(boton) {
  const mensaje = document.getElementById('mensaje-calendario');
  boton.disabled = true;
  try {
    const resultado = await apiFetch(`/api/calendario/eventos/${boton.dataset.idEvento}/realizado`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    await cargarEventos();
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
    boton.disabled = false;
  }
}

async function cancelarEventoCalendario(boton) {
  const confirmado = await UI.confirmar({
    titulo: 'Cancelar actividad',
    descripcion: '¿Cancelar esta actividad? Las personas que pueden verla verán el estado cancelado.',
    variante: 'aviso',
    textoConfirmar: 'Cancelar actividad',
    textoCancelar: 'Volver',
  });
  if (!confirmado) return;
  const mensaje = document.getElementById('mensaje-calendario');
  boton.disabled = true;
  try {
    const resultado = await apiFetch(`/api/calendario/eventos/${boton.dataset.idEvento}/cancelar`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    await cargarEventos();
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
    boton.disabled = false;
  }
}

async function cargarCategoriasBiblioteca() {
  const categorias = await apiFetch('/api/biblioteca/categorias');
  const opciones = categorias.map((categoria) =>
    `<option value="${escapeHTML(categoria.nombre)}">${escapeHTML(categoria.nombre)}</option>`
  ).join('');
  document.getElementById('documento-categoria').innerHTML = categorias.map((categoria) =>
    `<option value="${escapeHTML(categoria.id_categoria)}">${escapeHTML(categoria.nombre)}</option>`
  ).join('');
  document.getElementById('filtro-biblioteca-categoria').innerHTML =
    '<option value="">Todas las categorías</option>' + opciones;
  UI.chipsDesdeSelect('filtro-biblioteca-categoria', 'chips-biblioteca-categoria');
}

async function descargarDocumento(idDocumento, titulo) {
  const respuesta = await fetch(`/api/biblioteca/${idDocumento}/archivo`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new Error(error.error || 'No se pudo descargar el documento');
  }
  const archivo = await respuesta.blob();
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `${titulo.replace(/[\\/:*?"<>|]/g, '_')}.pdf`;
  enlace.click();
  URL.revokeObjectURL(url);
}

async function cargarBiblioteca() {
  const lista = document.getElementById('lista-biblioteca');
  const mensaje = document.getElementById('mensaje-biblioteca');
  mensaje.className = 'mensaje';
  if (!lista.children.length) lista.innerHTML = UI.skeletonTarjetas(3);
  try {
    const documentos = await apiFetch('/api/biblioteca');
    documentosBibliotecaActuales = documentos;
    UI.setResumen('vista-biblioteca', [
      { valor: documentos.length, etiqueta: 'Documentos' },
      { valor: new Set(documentos.map((documento) => documento.categoria)).size, etiqueta: 'Categorías' },
      { valor: documentos.filter((documento) => documento.es_publico).length, etiqueta: 'En Comunicaciones' },
    ]);
    UI.chipsDesdeSelect('filtro-biblioteca-categoria', 'chips-biblioteca-categoria');
    const consulta = document.getElementById('filtro-biblioteca-q').value.trim().toLocaleLowerCase('es');
    const categoria = document.getElementById('filtro-biblioteca-categoria').value;
    const visibles = documentos.filter((documento) => {
      const coincideCategoria = !categoria || documento.categoria === categoria;
      const texto = `${documento.titulo} ${documento.descripcion || ''} ${documento.categoria}`.toLocaleLowerCase('es');
      return coincideCategoria && (!consulta || texto.includes(consulta));
    });
    if (visibles.length === 0) {
      lista.innerHTML = UI.estadoVacio({
        icono: 'libro',
        mensaje: 'No hay documentos que coincidan con la búsqueda.',
        accion: consulta || categoria ? { id: 'btn-limpiar-biblioteca', texto: 'Limpiar filtros' } : null,
      });
      return;
    }
    lista.innerHTML = visibles.map((documento, indice) => {
      const extension = documento.archivo_url
        ? `.${documento.archivo_url.split('.').pop().toLocaleLowerCase('en')}`
        : '';
      return `
        <article class="documento-item" style="--i:${Math.min(indice, 8)}">
          ${UI.iconoArchivo(extension)}
          <div class="documento-contenido">
            <div class="documento-titulo">
              <h3>${escapeHTML(documento.titulo)}</h3>
              <span class="badge azul">${escapeHTML(documento.categoria)}</span>
            </div>
            <p>${escapeHTML(documento.descripcion || 'Sin descripción adicional')}</p>
            <span class="evento-metadata">${escapeHTML(documento.subdirectiva || 'Sindicato')}
              · ${escapeHTML(new Date(documento.fecha_publicacion).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }))}
              ${documento.cargado_por ? `· Cargado por ${escapeHTML(documento.cargado_por)}` : ''}</span>
          </div>
          <div class="documento-acciones">
            ${documento.puede_publicar ? `
              <label class="toggle">
                <input class="toggle-publicacion-documento" type="checkbox" role="switch"
                  data-id-documento="${Number(documento.id_documento)}" ${documento.es_publico ? 'checked' : ''} />
                <span class="toggle__pista" aria-hidden="true"></span>
                <span class="toggle__texto">${documento.es_publico ? 'Visible en Comunicaciones' : 'Oculta en Comunicaciones'}</span>
              </label>
            ` : ''}
            <div class="documento-botones">
              ${extension === '.pdf' ? `<button class="btn-icono btn-previa-documento" type="button" data-id-documento="${Number(documento.id_documento)}" data-titulo="${escapeHTML(documento.titulo)}" aria-label="Vista previa de ${escapeHTML(documento.titulo)}" title="Vista previa">${UI.svg(UI.iconos.ojo, 18)}</button>` : ''}
              ${documento.puede_editar ? `
                <button class="btn btn-secundario btn-sm btn-editar-documento" type="button" data-id-documento="${Number(documento.id_documento)}">Editar</button>
                <button class="btn-icono btn-eliminar-documento peligro-suave" type="button" data-id-documento="${Number(documento.id_documento)}" aria-label="Eliminar ${escapeHTML(documento.titulo)}" title="Eliminar">${UI.svg(UI.iconos.papelera, 18)}</button>
              ` : ''}
              ${extension ? `<button class="btn btn-primario btn-sm btn-descargar-documento" type="button"
                data-id-documento="${Number(documento.id_documento)}"
                data-titulo="${escapeHTML(documento.titulo)}" data-extension="${escapeHTML(extension)}">${UI.svg(UI.iconos.descargar, 16)} Descargar</button>` : '<span class="ayuda-campo">Sin archivo adjunto</span>'}
            </div>
          </div>
        </article>
      `;
    }).join('');
    lista.querySelectorAll('.btn-previa-documento').forEach((boton) => {
      boton.addEventListener('click', () => UI.vistaPrevia(`/api/biblioteca/${boton.dataset.idDocumento}/archivo`, boton.dataset.titulo));
    });
    lista.querySelectorAll('.btn-descargar-documento').forEach((boton) => {
      boton.addEventListener('click', async () => {
        boton.disabled = true;
        try {
          await descargarDocumento(boton.dataset.idDocumento, boton.dataset.titulo);
        } catch (err) {
          mensaje.textContent = err.message;
          mensaje.className = 'mensaje error';
        } finally {
          boton.disabled = false;
        }
      });
    });
    lista.querySelectorAll('.btn-editar-documento').forEach((boton) => {
      boton.addEventListener('click', () => prepararEdicionDocumento(boton.dataset.idDocumento));
    });
    lista.querySelectorAll('.btn-eliminar-documento').forEach((boton) => {
      boton.addEventListener('click', () => eliminarDocumentoBiblioteca(boton.dataset.idDocumento));
    });
    lista.querySelectorAll('.toggle-publicacion-documento').forEach((control) => {
      control.addEventListener('change', async () => {
        const estadoSolicitado = control.checked;
        control.disabled = true;
        try {
          const resultado = await apiFetch(`/api/biblioteca/${control.dataset.idDocumento}/publicacion`, {
            method: 'PATCH',
            body: JSON.stringify({ publico: estadoSolicitado }),
          });
          mensaje.textContent = resultado.mensaje;
          mensaje.className = 'mensaje exito';
          await cargarBiblioteca();
        } catch (err) {
          control.checked = !estadoSolicitado;
          mensaje.textContent = err.message;
          mensaje.className = 'mensaje error';
        } finally {
          control.disabled = false;
        }
      });
    });
  } catch (err) {
    lista.innerHTML = '';
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
}

async function cargarMateriasEducativas() {
  if (materiasEducativas.length > 0) return;
  materiasEducativas = await apiFetch('/api/biblioteca/educativa/materias');
  document.getElementById('material-educativo-materia').innerHTML = materiasEducativas
    .map((materia) => `<option value="${Number(materia.id_materia)}">${escapeHTML(materia.nombre)}</option>`)
    .join('');
}

async function descargarMaterialEducativo(idDocumento, titulo) {
  const respuesta = await fetch(`/api/biblioteca/educativa/${idDocumento}/archivo`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new Error(error.error || 'No se pudo descargar el material educativo');
  }
  const archivo = await respuesta.blob();
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `${titulo.replace(/[\\/:*?"<>|]/g, '_')}.pdf`;
  enlace.click();
  URL.revokeObjectURL(url);
}

function crearTarjetaMaterialEducativo(documento, indice = 0) {
  const extension = documento.archivo_url
    ? `.${documento.archivo_url.split('.').pop().toLocaleLowerCase('en')}`
    : '';
  const id = Number(documento.id_documento);
  return `
    <article class="documento-item material-educativo-item" style="--i:${Math.min(indice, 8)}">
      ${UI.iconoArchivo(extension)}
      <div class="documento-contenido">
        <div class="documento-titulo">
          <h4>${escapeHTML(documento.titulo)}</h4>
          <span class="badge verde">${documento.tipo_recurso === 'guia' ? 'Guía' : 'Metodología de apoyo'}</span>
          ${documento.grado ? `<span class="badge azul">${escapeHTML(documento.grado)}</span>` : ''}
        </div>
        ${documento.materia ? `<p class="material-educativo-materia">${escapeHTML(documento.materia)}</p>` : ''}
        <p>${escapeHTML(documento.descripcion || 'Sin descripción adicional')}</p>
        <span class="evento-metadata">
          ${documento.cargado_por ? `Compartido por ${escapeHTML(documento.cargado_por)} · ` : ''}
          ${escapeHTML(new Date(documento.fecha_publicacion).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }))}
        </span>
      </div>
      <div class="documento-acciones">
        <div class="documento-botones">
          ${extension === '.pdf' ? `<button class="btn-icono btn-previa-material" type="button" data-id-documento="${id}" data-titulo="${escapeHTML(documento.titulo)}" aria-label="Vista previa de ${escapeHTML(documento.titulo)}" title="Vista previa">${UI.svg(UI.iconos.ojo, 18)}</button>` : ''}
          ${documento.puede_eliminar ? `<button class="btn-icono btn-eliminar-material peligro-suave"
            type="button" data-id-documento="${id}" aria-label="Eliminar ${escapeHTML(documento.titulo)}" title="Eliminar">${UI.svg(UI.iconos.papelera, 18)}</button>` : ''}
          ${extension ? `<button class="btn btn-primario btn-sm btn-descargar-material" type="button"
            data-id-documento="${id}"
            data-titulo="${escapeHTML(documento.titulo)}" data-extension="${escapeHTML(extension)}">${UI.svg(UI.iconos.descargar, 16)} Descargar</button>` : ''}
        </div>
      </div>
    </article>
  `;
}

let documentosEducativos = [];

async function cargarBibliotecaEducativa() {
  const mensaje = document.getElementById('mensaje-biblioteca-educativa');
  const contenedor = document.getElementById('lista-biblioteca-educativa');
  mensaje.className = 'mensaje';
  if (!contenedor.children.length) contenedor.innerHTML = UI.skeletonTarjetas(3);
  try {
    await cargarMateriasEducativas();
    documentosEducativos = await apiFetch('/api/biblioteca/educativa');
    UI.setResumen('vista-biblioteca-educativa', [
      { valor: documentosEducativos.length, etiqueta: 'Materiales' },
      { valor: documentosEducativos.filter((doc) => doc.tipo_recurso === 'guia').length, etiqueta: 'Guías' },
      { valor: documentosEducativos.filter((doc) => doc.tipo_recurso !== 'guia').length, etiqueta: 'Metodologías' },
    ]);
    actualizarFiltrosEducativos();
  } catch (error) {
    document.getElementById('lista-biblioteca-educativa').replaceChildren();
    mensaje.textContent = error.message;
    mensaje.className = 'mensaje error';
    return;
  }
  renderizarBibliotecaEducativa();
}

function normalizarBusqueda(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
}

function actualizarFiltrosEducativos() {
  const selectMateria = document.getElementById('filtro-educativa-materia');
  const selectGrado = document.getElementById('filtro-educativa-grado');
  const materiaActual = selectMateria.value;
  const gradoActual = selectGrado.value;
  selectMateria.innerHTML = '<option value="">Todas las materias</option>'
    + materiasEducativas.map((materia) =>
      `<option value="${Number(materia.id_materia)}">${escapeHTML(materia.nombre)}</option>`).join('');
  const grados = [...new Set(documentosEducativos.map((documento) => documento.grado).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  selectGrado.innerHTML = '<option value="">Todos los grados</option>'
    + grados.map((grado) => `<option value="${escapeHTML(grado)}">${escapeHTML(grado)}</option>`).join('');
  selectMateria.value = materiaActual;
  selectGrado.value = grados.includes(gradoActual) ? gradoActual : '';
  UI.chipsDesdeSelect('filtro-educativa-materia', 'chips-educativa-materia');
}

function renderizarBibliotecaEducativa() {
  const lista = document.getElementById('lista-biblioteca-educativa');
  const mensaje = document.getElementById('mensaje-biblioteca-educativa');
  const texto = normalizarBusqueda(document.getElementById('filtro-educativa-q').value.trim());
  const idMateria = document.getElementById('filtro-educativa-materia').value;
  const grado = document.getElementById('filtro-educativa-grado').value;
  const materiaFiltro = materiasEducativas.find((materia) => String(materia.id_materia) === idMateria);
  const filtrando = Boolean(texto || idMateria || grado);
  const documentos = documentosEducativos.filter((documento) => {
    if (texto && !normalizarBusqueda(`${documento.titulo} ${documento.descripcion || ''} ${documento.materia || ''} ${documento.grado || ''}`).includes(texto)) return false;
    if (grado && documento.grado !== grado) return false;
    if (idMateria) {
      // Las metodologías de apoyo son material pedagógico y no tienen materia propia
      const esPedagogia = normalizarBusqueda(materiaFiltro?.nombre) === 'pedagogia';
      const coincide = String(documento.id_materia) === idMateria
        || (esPedagogia && documento.tipo_recurso === 'metodologia_apoyo' && !grado);
      if (!coincide) return false;
    }
    return true;
  });
  try {
    lista.replaceChildren();
    const guias = documentos.filter((documento) => documento.tipo_recurso === 'guia');
    const metodologias = documentos.filter((documento) => documento.tipo_recurso === 'metodologia_apoyo');

    if (guias.length === 0 && metodologias.length === 0) {
      const subir = document.getElementById('btn-subir-material-educativo');
      lista.innerHTML = UI.estadoVacio({
        icono: 'libro',
        mensaje: filtrando
          ? 'No hay materiales que coincidan con la búsqueda.'
          : 'Todavía no hay materiales educativos. Comparte una guía o una metodología de apoyo.',
        accion: filtrando
          ? { id: 'btn-limpiar-educativa', texto: 'Limpiar filtros' }
          : (subir && !subir.hidden ? { id: 'btn-subir-material-educativo', texto: 'Compartir material' } : null),
      });
      return;
    }

    const gruposGrado = new Map();
    guias.forEach((guia) => {
      const grado = guia.grado || 'Sin grado especificado';
      if (!gruposGrado.has(grado)) gruposGrado.set(grado, new Map());
      const gruposMateria = gruposGrado.get(grado);
      if (!gruposMateria.has(guia.materia || 'Sin materia')) gruposMateria.set(guia.materia || 'Sin materia', []);
      gruposMateria.get(guia.materia || 'Sin materia').push(guia);
    });

    for (const [grado, gruposMateria] of gruposGrado) {
      const seccionGrado = document.createElement('section');
      seccionGrado.className = 'grupo-biblioteca-educativa';
      const tituloGrado = document.createElement('h3');
      tituloGrado.textContent = `Grado ${grado}`;
      seccionGrado.append(tituloGrado);
      for (const [materia, recursos] of gruposMateria) {
        const grupoMateria = document.createElement('section');
        grupoMateria.className = 'subgrupo-biblioteca-educativa';
        const tituloMateria = document.createElement('h4');
        tituloMateria.textContent = materia;
        const listaGuias = document.createElement('div');
        listaGuias.className = 'lista-documentos';
        listaGuias.innerHTML = recursos.map(crearTarjetaMaterialEducativo).join('');
        grupoMateria.append(tituloMateria, listaGuias);
        seccionGrado.append(grupoMateria);
      }
      lista.append(seccionGrado);
    }

    if (metodologias.length > 0) {
      const seccionMetodologias = document.createElement('section');
      seccionMetodologias.className = 'grupo-biblioteca-educativa';
      const tituloMetodologias = document.createElement('h3');
      tituloMetodologias.textContent = 'Metodologías de apoyo para docentes';
      const listaMetodologias = document.createElement('div');
      listaMetodologias.className = 'lista-documentos';
      listaMetodologias.innerHTML = metodologias.map(crearTarjetaMaterialEducativo).join('');
      seccionMetodologias.append(tituloMetodologias, listaMetodologias);
      lista.append(seccionMetodologias);
    }

    lista.querySelectorAll('.btn-previa-material').forEach((boton) => {
      boton.addEventListener('click', () => UI.vistaPrevia(`/api/biblioteca/educativa/${boton.dataset.idDocumento}/archivo`, boton.dataset.titulo));
    });
    lista.querySelectorAll('.btn-descargar-material').forEach((boton) => {
      boton.addEventListener('click', async () => {
        boton.disabled = true;
        try {
          await descargarMaterialEducativo(boton.dataset.idDocumento, boton.dataset.titulo);
        } catch (error) {
          mensaje.textContent = error.message;
          mensaje.className = 'mensaje error';
        } finally {
          boton.disabled = false;
        }
      });
    });
    lista.querySelectorAll('.btn-eliminar-material').forEach((boton) => {
      boton.addEventListener('click', async () => {
        const confirmado = await UI.confirmar({
          titulo: 'Eliminar material',
          descripcion: '¿Eliminar este material de la biblioteca educativa?',
          variante: 'peligro',
          textoConfirmar: 'Eliminar material',
        });
        if (!confirmado) return;
        boton.disabled = true;
        try {
          const resultado = await apiFetch(`/api/biblioteca/educativa/${boton.dataset.idDocumento}`, { method: 'DELETE' });
          mensaje.textContent = resultado.mensaje;
          mensaje.className = 'mensaje exito';
          await cargarBibliotecaEducativa();
        } catch (error) {
          mensaje.textContent = error.message;
          mensaje.className = 'mensaje error';
        } finally {
          boton.disabled = false;
        }
      });
    });
  } catch (error) {
    lista.replaceChildren();
    mensaje.textContent = error.message;
    mensaje.className = 'mensaje error';
  }
}

function actualizarCamposClasificacionEducativa() {
  const guia = document.getElementById('material-educativo-tipo').value === 'guia';
  document.getElementById('campos-clasificacion-guia').hidden = !guia;
  document.getElementById('material-educativo-grado').required = guia;
  document.getElementById('material-educativo-materia').required = guia;
}

function configurarFormularioBiblioteca(modo) {
  const formulario = document.getElementById('form-biblioteca');
  const archivo = document.getElementById('documento-archivo');
  const editando = modo === 'editar';
  document.getElementById('titulo-form-biblioteca').textContent = editando
    ? 'Editar documento sindical'
    : 'Agregar documento sindical';
  document.getElementById('btn-guardar-documento').textContent = editando
    ? 'Guardar cambios'
    : 'Publicar documento';
  document.getElementById('label-documento-archivo').textContent = editando
    ? 'Reemplazar archivo (opcional)'
    : 'Archivo PDF o Word *';
  document.getElementById('ayuda-documento-archivo').textContent = editando
    ? 'Deja vacío para conservar el archivo actual. PDF, DOC o DOCX, máximo 5 MB.'
    : 'PDF, DOC o DOCX, máximo 5 MB';
  archivo.required = !editando;
  document.getElementById('campo-documento-subdirectiva').hidden = editando || !esAdmin;
  actualizarControlPublicacionDocumento();
  formulario.hidden = false;
}

function actualizarControlPublicacionDocumento() {
  const contenedor = document.getElementById('campo-documento-publico');
  contenedor.hidden = !puedePublicarDocumentos;
}

function ocultarFormularioBiblioteca() {
  const formulario = document.getElementById('form-biblioteca');
  formulario.reset();
  document.getElementById('documento-id').value = '';
  document.getElementById('documento-archivo').required = true;
  document.getElementById('titulo-form-biblioteca').textContent = 'Agregar documento sindical';
  document.getElementById('btn-guardar-documento').textContent = 'Publicar documento';
  document.getElementById('label-documento-archivo').textContent = 'Archivo PDF o Word *';
  document.getElementById('ayuda-documento-archivo').textContent = 'PDF, DOC o DOCX, máximo 5 MB';
  document.getElementById('documento-publico').checked = false;
  document.getElementById('campo-documento-publico').hidden = true;
  document.getElementById('campo-documento-subdirectiva').hidden = !esAdmin;
  formulario.hidden = true;
}

function prepararNuevoDocumento() {
  const formulario = document.getElementById('form-biblioteca');
  formulario.reset();
  document.getElementById('documento-id').value = '';
  configurarFormularioBiblioteca('nuevo');
}

function prepararEdicionDocumento(idDocumento) {
  const documento = documentosBibliotecaActuales.find((item) => String(item.id_documento) === String(idDocumento));
  if (!documento || !documento.puede_editar) return;
  const formulario = document.getElementById('form-biblioteca');
  formulario.reset();
  document.getElementById('documento-id').value = documento.id_documento;
  document.getElementById('documento-titulo').value = documento.titulo;
  document.getElementById('documento-descripcion').value = documento.descripcion || '';
  document.getElementById('documento-categoria').value = String(documento.id_categoria);
  document.getElementById('documento-publico').checked = Boolean(documento.es_publico);
  configurarFormularioBiblioteca('editar');
  formulario.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function eliminarDocumentoBiblioteca(idDocumento) {
  const documento = documentosBibliotecaActuales.find((item) => String(item.id_documento) === String(idDocumento));
  if (!documento?.puede_editar) return;
  const confirmado = await UI.confirmar({
    titulo: 'Eliminar documento',
    descripcion: `¿Eliminar “${documento.titulo}” de la biblioteca?`,
    variante: 'peligro',
    textoConfirmar: 'Eliminar documento',
  });
  if (!confirmado) return;
  const mensaje = document.getElementById('mensaje-biblioteca');
  mensaje.className = 'mensaje';
  try {
    const resultado = await apiFetch(`/api/biblioteca/${idDocumento}`, { method: 'DELETE' });
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
    await cargarBiblioteca();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
}

const etiquetasEstructura = { subdirectiva: 'subdirectiva', institucion: 'institución', sede: 'sede' };

function botonEditarEstructura(tipo, id, nombre) {
  return `<button class="boton-icono-editar" type="button" data-renombrar="${tipo}" data-id="${escapeHTML(id)}" data-nombre="${escapeHTML(nombre)}" aria-label="Editar nombre de ${escapeHTML(nombre)}" title="Editar ${etiquetasEstructura[tipo]}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button>`;
}

function botonEliminarEstructura(tipo, id, nombre) {
  return `<button class="boton-icono-editar boton-icono-eliminar" type="button" data-eliminar="${tipo}" data-id="${escapeHTML(id)}" data-nombre="${escapeHTML(nombre)}" aria-label="Eliminar ${escapeHTML(nombre)}" title="Eliminar ${etiquetasEstructura[tipo]}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/></svg></button>`;
}

let estructuraActual = [];
let afiliadosPorSubdirectiva = {};
const estructuraAbiertas = new Set();

const esInstitucionPorClasificar = (nombre) => /por clasificar/i.test(nombre || '');

function pintarEstructura() {
  const contenedor = document.getElementById('cuerpo-directorio');
  const consulta = document.getElementById('filtro-estructura-q').value.trim().toLocaleLowerCase('es');
  const coincide = (texto) => String(texto || '').toLocaleLowerCase('es').includes(consulta);
  const filtradas = estructuraActual.map((sub) => {
    if (!consulta || coincide(sub.nombre)) return { sub, instituciones: sub.instituciones };
    const instituciones = sub.instituciones
      .map((inst) => (coincide(inst.nombre) ? inst : { ...inst, sedes: inst.sedes.filter((sede) => coincide(sede.nombre)) }))
      .filter((inst) => coincide(inst.nombre) || inst.sedes.length);
    return instituciones.length ? { sub, instituciones } : null;
  }).filter(Boolean);
  if (!filtradas.length) {
    contenedor.innerHTML = UI.estadoVacio({
      icono: 'usuarios',
      mensaje: consulta ? 'No hay resultados para la búsqueda.' : 'Aún no hay subdirectivas registradas.',
      accion: consulta ? { id: 'btn-limpiar-estructura', texto: 'Limpiar búsqueda' } : null,
    });
    return;
  }
  const gestiona = puedeGestionarAfiliados;
  contenedor.innerHTML = filtradas.map(({ sub, instituciones }, indice) => {
    const sedesTotal = instituciones.reduce((suma, inst) => suma + inst.sedes.length, 0);
    const sinClasificar = instituciones.filter((inst) => esInstitucionPorClasificar(inst.nombre)).length;
    const abierto = Boolean(consulta) || estructuraAbiertas.has(String(sub.id_subdirectiva));
    const afiliados = afiliadosPorSubdirectiva[sub.nombre];
    return `
      <section class="nodo-estructura" style="--i:${Math.min(indice, 8)}">
        <header class="nodo-estructura__cab">
          <button type="button" class="nodo-estructura__toggle" data-toggle-nodo="${escapeHTML(sub.id_subdirectiva)}" aria-expanded="${abierto}">
            <span class="nodo-estructura__flecha" aria-hidden="true">${UI.svg(UI.iconos.derecha, 18)}</span>
            <span class="nodo-estructura__nombre">${escapeHTML(sub.nombre)}</span>
            ${sub.es_principal ? '<span class="badge azul">Principal</span>' : ''}
            ${sinClasificar ? `<span class="badge amarillo">${sinClasificar} por clasificar</span>` : ''}
          </button>
          <div class="nodo-estructura__contadores">
            <span><strong>${instituciones.length}</strong> instituciones</span>
            <span><strong>${sedesTotal}</strong> sedes</span>
            ${afiliados !== undefined ? `<span><strong>${Number(afiliados)}</strong> afiliados</span>` : ''}
          </div>
          ${gestiona ? `<div class="acciones-hover">
            <button class="boton-agregar-estructura" type="button" data-crear="institucion" data-id="${escapeHTML(sub.id_subdirectiva)}">+ Institución</button>
            ${botonEditarEstructura('subdirectiva', sub.id_subdirectiva, sub.nombre)}${sub.es_principal ? '' : botonEliminarEstructura('subdirectiva', sub.id_subdirectiva, sub.nombre)}
          </div>` : ''}
        </header>
        <div class="nodo-estructura__cuerpo" ${abierto ? '' : 'hidden'}>
          ${instituciones.length ? instituciones.map((inst) => `
            <div class="institucion-directorio${esInstitucionPorClasificar(inst.nombre) ? ' por-clasificar' : ''}">
              <div class="nombre-institucion-directorio">
                <strong>${escapeHTML(inst.nombre)}</strong>
                ${esInstitucionPorClasificar(inst.nombre) ? '<span class="badge amarillo">Por clasificar</span>' : ''}
                <span class="ayuda-campo">${inst.sedes.length} ${inst.sedes.length === 1 ? 'sede' : 'sedes'}</span>
                ${gestiona ? `<div class="acciones-hover">
                  ${esInstitucionPorClasificar(inst.nombre) ? `<button class="btn btn-secundario btn-sm" type="button" data-renombrar="institucion" data-id="${escapeHTML(inst.id_institucion)}" data-nombre="${escapeHTML(inst.nombre)}">Clasificar</button>` : ''}
                  <button class="boton-agregar-estructura" type="button" data-crear="sede" data-id="${escapeHTML(inst.id_institucion)}">+ Sede</button>
                  ${botonEditarEstructura('institucion', inst.id_institucion, inst.nombre)}${botonEliminarEstructura('institucion', inst.id_institucion, inst.nombre)}
                </div>` : ''}
              </div>
              <div class="sedes-directorio">${inst.sedes.length
                ? inst.sedes.map((sede) => `<span class="sede-directorio"><span class="sede-etiqueta">${escapeHTML(sede.nombre)}</span>${gestiona ? `<span class="acciones-hover">${botonEditarEstructura('sede', sede.id_sede, sede.nombre)}${botonEliminarEstructura('sede', sede.id_sede, sede.nombre)}</span>` : ''}</span>`).join('')
                : '<span class="ayuda-campo">Sin sedes registradas</span>'}</div>
            </div>`).join('') : '<p class="ayuda-campo">Sin instituciones educativas registradas</p>'}
        </div>
      </section>`;
  }).join('');
}

async function cargarDirectorio() {
  const tbody = document.getElementById('cuerpo-directorio');
  const mensaje = document.getElementById('mensaje-directorio');
  mensaje.className = 'mensaje';
  if (!estructuraActual.length) tbody.innerHTML = UI.skeletonTarjetas(3);
  try {
    const subdirectivas = await apiFetch('/api/subdirectivas');
    estructuraActual = subdirectivas;
    try {
      const estadisticas = await apiFetch('/api/membresia/estadisticas');
      afiliadosPorSubdirectiva = Object.fromEntries((estadisticas.por_subdirectiva || []).map((fila) => [fila.nombre, fila.total]));
    } catch (err) {
      afiliadosPorSubdirectiva = {};
    }
    const sedes = subdirectivas.reduce((suma, sub) => suma + sub.instituciones.reduce((s, inst) => s + inst.sedes.length, 0), 0);
    UI.setResumen('vista-directorio', [
      { valor: subdirectivas.length, etiqueta: 'Subdirectivas' },
      { valor: subdirectivas.reduce((suma, sub) => suma + sub.instituciones.length, 0), etiqueta: 'Instituciones' },
      { valor: sedes, etiqueta: 'Sedes' },
    ]);
    pintarEstructura();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
    tbody.innerHTML = '';
  }
}

async function cargarAfiliadosVisibles() {
  const tbody = document.getElementById('cuerpo-afiliados');
  const mensaje = document.getElementById('mensaje-afiliados');
  actualizarSeleccion('local');
  document.getElementById('titulo-afiliados').textContent = esAdmin || esDirectivaPrincipal
    ? 'Afiliados del sindicato'
    : `Afiliados de ${perfilActual?.subdirectiva || 'mi subdirectiva'}`;
  mensaje.className = 'mensaje';
  tbody.innerHTML = UI.skeletonFilas(7, 5);
  try {
    const queryString = parametrosFiltros('local').toString();
    const afiliados = await apiFetch(`/api/membresia/afiliados?${queryString}`);
    afiliadosVisiblesActuales = afiliados;
    UI.setResumen('vista-afiliados', [
      { valor: afiliados.length, etiqueta: 'Afiliados' },
      { valor: afiliados.filter((a) => a.estado_sindical === 'activo').length, etiqueta: 'Activos' },
      { valor: new Set(afiliados.map((a) => a.institucion).filter(Boolean)).size, etiqueta: 'Instituciones' },
    ]);
    if (afiliados.length === 0) {
      tbody.innerHTML = `<tr class="fila-vacia"><td colspan="7">${UI.estadoVacio({
        icono: 'usuarios',
        mensaje: 'No hay afiliados que coincidan con los filtros.',
        accion: { id: 'btn-limpiar-local', texto: 'Limpiar' },
      })}</td></tr>`;
      return;
    }
    tbody.innerHTML = afiliados.map((afiliado) => `
      <tr>
        <td data-label="Seleccionar">${renderizarCasilla(afiliado, 'local')}</td>
        <td data-label="Nombre" class="celda-persona">
          ${UI.avatar(nombreCompleto(afiliado))}
          <div class="persona-texto">
            <strong>${escapeHTML(nombreCompleto(afiliado))}</strong>
            <span>C.C. ${escapeHTML(afiliado.cedula)}</span>
            <span>${escapeHTML(afiliado.correo || '—')}</span>
          </div>
        </td>
        <td data-label="Cargo sindical">${escapeHTML(afiliado.cargo_sindical || 'Sin cargo local')}</td>
        <td data-label="Institución educativa">${escapeHTML(afiliado.institucion || '—')}</td>
        <td data-label="Sede">${escapeHTML(afiliado.sede || '—')}</td>
        <td data-label="Rol en sede">${escapeHTML(afiliado.rol_laboral || 'Sin asignar')}</td>
        <td data-label="Estado sindical">${badgeEstado(afiliado.estado_sindical)}</td>
      </tr>
    `).join('');
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
    tbody.innerHTML = '';
  }
}

// ---------- Cargar lista de usuarios ----------
async function cargarUsuarios() {
  const tbody = document.getElementById('cuerpo-tabla');
  const busqueda = document.getElementById('filtro-global-q').value.trim();
  limpiarSeleccion('global');

  if (modoAdministracion === 'busqueda' && !busqueda) {
    usuariosActuales = [];
    tbody.innerHTML = '<tr><td colspan="14">Escribe un nombre o número de cédula para buscar un afiliado y actualizar sus datos.</td></tr>';
    return;
  }

  try {
    tbody.innerHTML = `<tr class="fila-vacia"><td colspan="14">${UI.skeletonTarjetas(2)}</td></tr>`;
    const queryString = parametrosFiltros('global').toString();
    const usuarios = await apiFetch(`/api/afiliados?${queryString}`);
    usuariosActuales = usuarios;
    UI.setResumen('vista-administracion', [
      { valor: usuarios.length, etiqueta: 'Resultados' },
      { valor: usuarios.filter((a) => a.estado === 'pendiente').length, etiqueta: 'Pendientes' },
      { valor: usuarios.filter((a) => a.estado === 'aprobado').length, etiqueta: 'Aprobados' },
    ]);

    if (usuarios.length === 0) {
      tbody.innerHTML = `<tr class="fila-vacia"><td colspan="14">${UI.estadoVacio({
        icono: 'usuarios',
        mensaje: 'No hay afiliados que coincidan con los filtros.',
        accion: { id: 'btn-limpiar-global', texto: 'Limpiar' },
      })}</td></tr>`;
      return;
    }

    tbody.innerHTML = usuarios.map((a) => {
      const puedeAprobar = puedeGestionarAfiliados;
      const puedeRechazar = esAdmin || esSecretarioGeneral;
      const acciones = puedeGestionarAfiliados
        ? `<div class="acciones">
         ${a.estado === 'aprobado' ? `<button type="button" class="btn btn-secundario btn-sm" data-accion-afiliado="asignacion" data-id-afiliado="${Number(a.id_afiliado)}">Asignación</button>` : ''}
         ${esAdmin && a.usuario ? `<button type="button" class="btn btn-secundario btn-sm" data-accion-afiliado="roles" data-id-afiliado="${Number(a.id_afiliado)}">Actualizar roles</button>` : ''}
         ${esAdmin && a.usuario && String(a.id_afiliado) !== String(perfilActual?.id_afiliado) ? `<button type="button" class="btn btn-secundario btn-sm" data-accion-afiliado="restablecer-contrasena" data-id-afiliado="${Number(a.id_afiliado)}">Restablecer contraseña</button>` : ''}
         ${esAdmin && String(a.id_afiliado) !== String(perfilActual?.id_afiliado) ? `<button class="btn-icono peligro-suave" type="button" data-accion-afiliado="eliminar" data-id-afiliado="${Number(a.id_afiliado)}" aria-label="Eliminar a ${escapeHTML(nombreCompleto(a))}" title="Eliminar">${UI.svg(UI.iconos.papelera, 18)}</button>` : ''}
         ${a.estado === 'pendiente' && puedeRechazar ? `<button type="button" class="btn btn-rojo btn-sm" data-accion-afiliado="estado" data-id-afiliado="${Number(a.id_afiliado)}" data-estado="rechazado">Rechazar</button>` : ''}
         ${a.estado === 'pendiente' && puedeAprobar ? `<button type="button" class="btn btn-primario btn-sm" data-accion-afiliado="estado" data-id-afiliado="${Number(a.id_afiliado)}" data-estado="aprobado">Aprobar</button>` : ''}
           </div>`
        : '—';

      return `<tr>
        <td data-label="Seleccionar">${renderizarCasilla(a, 'global')}</td>
        <td data-label="Nombre"><div class="celda-persona">${UI.avatar(nombreCompleto(a))}<strong>${escapeHTML(nombreCompleto(a))}</strong></div></td>
        <td data-label="Cédula">${escapeHTML(a.cedula)}</td>
        <td data-label="Correo">${escapeHTML(a.correo || '—')}</td>
        <td data-label="Usuario">${escapeHTML(a.usuario || '—')}</td>
        <td data-label="Roles">${badgeRoles(a.roles)}</td>
        <td data-label="Subdirectiva">${escapeHTML(a.subdirectiva || '—')}</td>
        <td data-label="Cargo sindical">${escapeHTML(a.cargo_sindical || (a.cargo_departamental ? 'Sin cargo local' : '—'))}
          ${a.cargo_departamental ? `<small>Directiva Departamental: ${escapeHTML(a.cargo_departamental)}</small>` : ''}
        </td>
        <td data-label="Institución educativa">${escapeHTML(a.institucion || '—')}</td>
        <td data-label="Sede">${escapeHTML(a.sede || '—')}</td>
        <td data-label="Rol en sede">${escapeHTML(a.rol_laboral || 'Sin asignar')}</td>
        <td data-label="Solicitud">${badgeEstado(a.estado)}</td>
        <td data-label="Estado sindical">${controlEstadoSindical(a)}</td>
        <td data-label="Acciones">${acciones}</td>
      </tr>`;
    }).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="14" style="text-align:center; color:#991b1b;">${escapeHTML(err.message)}</td></tr>`;
  }
}

document.getElementById('cuerpo-tabla').addEventListener('click', (event) => {
  const boton = event.target.closest('[data-accion-afiliado]');
  if (!boton) return;

  const idAfiliado = Number(boton.dataset.idAfiliado);
  switch (boton.dataset.accionAfiliado) {
    case 'asignacion':
      abrirModalAsignacion(idAfiliado);
      break;
    case 'roles':
      abrirModalRoles(idAfiliado);
      break;
    case 'restablecer-contrasena':
      void restablecerContrasenaTemporal(idAfiliado);
      break;
    case 'eliminar':
      void eliminarAfiliado(idAfiliado);
      break;
    case 'estado':
      void cambiarEstado(idAfiliado, boton.dataset.estado);
      break;
  }
});

document.getElementById('cuerpo-tabla').addEventListener('change', (event) => {
  const control = event.target;
  if (control.matches('[data-accion-afiliado="estado-sindical"]')) {
    void cambiarEstadoSindical(Number(control.dataset.idAfiliado), control.value);
  }
});

document.addEventListener('sutens:afiliados-actualizados', () => { void cargarUsuarios(); });

function cambiarModoAdministracion(modo) {
  modoAdministracion = modo;
  const esBusqueda = modo === 'busqueda';
  const filtroEstado = document.getElementById('filtro-global-estado');
  const campoBusqueda = document.getElementById('filtro-global-q');
  const botonPendientes = document.getElementById('btn-modo-pendientes');
  const botonBusqueda = document.getElementById('btn-modo-busqueda');

  botonPendientes.classList.toggle('activo', !esBusqueda);
  botonPendientes.setAttribute('aria-pressed', String(!esBusqueda));
  botonBusqueda.classList.toggle('activo', esBusqueda);
  botonBusqueda.setAttribute('aria-pressed', String(esBusqueda));
  filtroEstado.hidden = !esBusqueda;
  filtroEstado.value = esBusqueda ? '' : 'pendiente';
  campoBusqueda.value = '';
  campoBusqueda.placeholder = esBusqueda
    ? 'Nombre o número de cédula'
    : 'Filtrar pendientes por nombre o cédula';
  document.getElementById('btn-buscar-global').textContent = esBusqueda
    ? 'Buscar afiliado'
    : 'Buscar solicitudes';
  document.getElementById('mensaje').className = 'mensaje';
  usuariosActuales = [];
  limpiarSeleccion('global');
  document.getElementById('cuerpo-tabla').innerHTML = esBusqueda
    ? '<tr><td colspan="14">Escribe un nombre o número de cédula para buscar un afiliado y actualizar sus datos.</td></tr>'
    : '<tr><td colspan="14">Carga las solicitudes pendientes para revisarlas.</td></tr>';
  if (!esBusqueda) cargarUsuarios();
}

async function cargarEstructuraSindical() {
  const [subdirectivas, cargos, rolesLaborales] = await Promise.all([
    apiFetch('/api/subdirectivas'),
    apiFetch('/api/subdirectivas/cargos'),
    apiFetch('/api/subdirectivas/roles-laborales'),
  ]);
  subdirectivasDisponibles = subdirectivas;
  cargosSindicales = cargos;
  rolesLaboralesDisponibles = rolesLaborales;
  poblarFiltrosAfiliados();
  poblarSelectSubdirectivas('asignacion-subdirectiva');
  const selectorEvento = document.getElementById('evento-subdirectiva');
  selectorEvento.innerHTML = subdirectivasDisponibles.map((subdirectiva) =>
    `<option value="${escapeHTML(subdirectiva.id_subdirectiva)}">${escapeHTML(subdirectiva.nombre)}</option>`
  ).join('');
  const subdirectivaInicial = esAdmin
    ? subdirectivasDisponibles.find((subdirectiva) => subdirectiva.es_principal)
    : subdirectivasDisponibles.find((subdirectiva) => String(subdirectiva.id_subdirectiva) === String(perfilActual?.id_subdirectiva));
  if (subdirectivaInicial) selectorEvento.value = String(subdirectivaInicial.id_subdirectiva);
}

function poblarSelectSubdirectivas(idSelect, seleccionado = '') {
  const select = document.getElementById(idSelect);
  select.innerHTML = '<option value="">Selecciona una subdirectiva...</option>' +
    subdirectivasDisponibles.map((subdirectiva) =>
      `<option value="${escapeHTML(subdirectiva.id_subdirectiva)}" ${String(subdirectiva.id_subdirectiva) === String(seleccionado) ? 'selected' : ''}>${escapeHTML(subdirectiva.nombre)}</option>`
    ).join('');
}

function sedesDeSubdirectiva(subdirectiva) {
  return (subdirectiva?.instituciones || []).flatMap((institucion) =>
    institucion.sedes.map((sede) => ({ ...sede, institucion: institucion.nombre }))
  );
}

function poblarSelectInstituciones(idSelect) {
  const select = document.getElementById(idSelect);
  const instituciones = subdirectivasDisponibles.flatMap((subdirectiva) =>
    subdirectiva.instituciones.map((institucion) =>
      `<option value="${escapeHTML(institucion.id_institucion)}">${escapeHTML(subdirectiva.nombre)} · ${escapeHTML(institucion.nombre)}</option>`
    ));
  select.innerHTML = '<option value="">Selecciona una institución educativa...</option>' + instituciones.join('');
  select.disabled = instituciones.length === 0;
  return instituciones.length;
}

function actualizarSedesAsignacion(idSede = '') {
  const idSubdirectiva = document.getElementById('asignacion-subdirectiva').value;
  const subdirectiva = subdirectivasDisponibles.find((item) => String(item.id_subdirectiva) === idSubdirectiva);
  const select = document.getElementById('asignacion-sede');
  const sedes = sedesDeSubdirectiva(subdirectiva);
  select.innerHTML = '<option value="">Sin sede asignada...</option>' +
    sedes.map((sede) =>
      `<option value="${escapeHTML(sede.id_sede)}" ${String(sede.id_sede) === String(idSede) ? 'selected' : ''}>${escapeHTML(sede.institucion)} · ${escapeHTML(sede.nombre)}</option>`
    ).join('');
  select.disabled = false;
}

function actualizarCargosAsignacion(idCargo = '') {
  const idSubdirectiva = document.getElementById('asignacion-subdirectiva').value;
  const subdirectiva = subdirectivasDisponibles.find((item) => String(item.id_subdirectiva) === idSubdirectiva);
  const cargos = cargosSindicales.filter((cargo) => {
    return subdirectiva?.es_principal
      ? cargo.es_departamental || cargo.nombre === 'Afiliado'
      : !cargo.es_departamental && cargo.nombre !== 'Afiliado';
  });
  const selectorCargo = document.getElementById('asignacion-cargo');
  selectorCargo.innerHTML = `<option value="">${subdirectiva?.es_principal ? 'Selecciona un cargo...' : 'Sin cargo en esta subdirectiva'}</option>` +
    cargos.map((cargo) =>
      `<option value="${escapeHTML(cargo.id_cargo_sindical)}" ${String(cargo.id_cargo_sindical) === String(idCargo) ? 'selected' : ''}>${escapeHTML(cargo.nombre)}</option>`
    ).join('');
  selectorCargo.required = Boolean(subdirectiva?.es_principal);
}

function abrirModalAsignacion(idAfiliado) {
  if (!puedeGestionarAfiliados) return;
  const afiliado = usuariosActuales.find((item) => Number(item.id_afiliado) === idAfiliado);
  if (!afiliado) return;

  document.getElementById('id-afiliado-asignacion').value = idAfiliado;
  document.getElementById('nombre-afiliado-asignacion').textContent = nombreCompleto(afiliado);
  document.getElementById('mensaje-asignacion').className = 'mensaje';
  poblarSelectSubdirectivas('asignacion-subdirectiva', afiliado.id_subdirectiva);
  actualizarSedesAsignacion(afiliado.id_sede);
  actualizarCargosAsignacion(afiliado.id_cargo_sindical);
  document.getElementById('asignacion-rol-laboral').innerHTML = '<option value="">Sin rol laboral asignado...</option>' +
    rolesLaboralesDisponibles.map((rol) =>
      `<option value="${escapeHTML(rol.id_rol_laboral)}" ${rol.nombre === afiliado.rol_laboral ? 'selected' : ''}>${escapeHTML(rol.nombre)}</option>`
    ).join('');
  document.getElementById('modal-asignacion').classList.add('visible');
}

async function cambiarEstadoSindical(idAfiliado, estado) {
  try {
    await apiFetch(`/api/afiliados/${idAfiliado}/estado-sindical`, {
      method: 'PATCH',
      body: JSON.stringify({ estado_sindical: estado }),
    });
    await cargarUsuarios();
  } catch (err) {
    UI.toast.error(err.message);
    await cargarUsuarios();
  }
}

function cerrarModalPanel(idModal) {
  document.getElementById(idModal).classList.remove('visible');
  document.querySelector(`#${idModal} form`)?.reset();
}

async function cargarRolesDisponibles() {
  rolesDisponibles = await apiFetch('/api/afiliados/roles');
}

function abrirModalRoles(idAfiliado) {
  if (!esAdmin) return;

  const afiliado = usuariosActuales.find((usuario) => Number(usuario.id_afiliado) === idAfiliado);
  if (!afiliado) return;

  document.getElementById('id-afiliado-roles').value = idAfiliado;
  document.getElementById('nombre-afiliado-roles').textContent = nombreCompleto(afiliado);
  document.getElementById('mensaje-roles').className = 'mensaje';
  document.getElementById('opciones-roles').innerHTML = rolesDisponibles.map((rol) => `
    <label class="opcion-rol">
      <input type="checkbox" value="${escapeHTML(rol.nombre)}" ${afiliado.roles.includes(rol.nombre) ? 'checked' : ''} />
      <span>${escapeHTML(rol.nombre)}</span>
    </label>
  `).join('');
  document.getElementById('modal-roles').classList.add('visible');
}

function cerrarModalRoles() {
  document.getElementById('modal-roles').classList.remove('visible');
  document.getElementById('form-roles').reset();
}

// ---------- Aprobar / rechazar ----------
async function cambiarEstado(id, estado) {
  try {
    await apiFetch(`/api/afiliados/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ estado }),
    });
    cargarUsuarios();
  } catch (err) {
    UI.toast.error(err.message);
  }
}

async function eliminarAfiliado(id) {
  const afiliado = usuariosActuales.find((usuario) => Number(usuario.id_afiliado) === id);
  if (!esAdmin || !afiliado) return;
  const confirmado = await UI.confirmar({
    titulo: 'Eliminar afiliado',
    descripcion: `¿Eliminar permanentemente a ${nombreCompleto(afiliado)}? Se borrarán su cuenta, afiliación y asignaciones. Esta acción no se puede deshacer.`,
    variante: 'peligro',
    textoConfirmar: 'Eliminar afiliado',
    critico: true,
    requiereTexto: true,
  });
  if (!confirmado) return;

  const mensaje = document.getElementById('mensaje');
  try {
    const resultado = await apiFetch(`/api/afiliados/${id}`, { method: 'DELETE' });
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
    await cargarUsuarios();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
}

async function restablecerContrasenaTemporal(id) {
  const afiliado = usuariosActuales.find((usuario) => Number(usuario.id_afiliado) === id);
  if (!esAdmin || !afiliado?.usuario) return;
  const confirmado = await UI.confirmar({
    titulo: 'Generar contraseña temporal',
    descripcion: `¿Generar una contraseña temporal para ${nombreCompleto(afiliado)}? La contraseña actual dejará de funcionar.`,
    variante: 'aviso',
    textoConfirmar: 'Generar contraseña',
  });
  if (!confirmado) return;

  const mensaje = document.getElementById('mensaje');
  try {
    const resultado = await apiFetch(`/api/afiliados/${id}/contrasena-temporal`, { method: 'POST' });
    await UI.mostrarContrasenaTemporal({
      nombre: nombreCompleto(afiliado),
      contrasena: resultado.contrasenaTemporal,
    });
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
}

// ---------- Modal de registro (admin) ----------
function abrirModal() {
  document.getElementById('modal-registrar').classList.add('visible');
}

function cerrarModal() {
  document.getElementById('modal-registrar').classList.remove('visible');
  document.getElementById('mensaje-modal').className = 'mensaje';
  document.getElementById('form-registrar-admin').reset();
}

document.getElementById('btn-registrar').addEventListener('click', abrirModal);
document.getElementById('btn-cancelar-registro').addEventListener('click', cerrarModal);

document.getElementById('form-registrar-admin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const mensaje = document.getElementById('mensaje-modal');
  mensaje.className = 'mensaje';

  const datos = {
    nombre1: document.getElementById('r-nombre1').value.trim(),
    nombre2: document.getElementById('r-nombre2').value.trim(),
    apellido1: document.getElementById('r-apellido1').value.trim(),
    apellido2: document.getElementById('r-apellido2').value.trim(),
    cedula: document.getElementById('r-cedula').value.trim(),
    fecha_nacimiento: document.getElementById('r-fecha_nacimiento').value,
    correo: document.getElementById('r-correo').value.trim(),
    celular: document.getElementById('r-celular').value.trim(),
    usuario: document.getElementById('r-usuario').value.trim(),
    password: document.getElementById('r-password').value,
    rol: document.getElementById('r-rol').value,
    autorizo_tratamiento: document.getElementById('r-autorizo-tratamiento').checked,
  };

  try {
    const data = await apiFetch('/api/afiliados', {
      method: 'POST',
      body: JSON.stringify(datos),
    });

    mensaje.textContent = `${data.mensaje}. Radicado: ${data.radicado}.`;
    mensaje.className = 'mensaje exito';
    cargarUsuarios();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

document.getElementById('form-roles').addEventListener('submit', async (e) => {
  e.preventDefault();
  const idAfiliado = document.getElementById('id-afiliado-roles').value;
  const roles = [...document.querySelectorAll('#opciones-roles input:checked')].map((input) => input.value);
  const mensaje = document.getElementById('mensaje-roles');
  mensaje.className = 'mensaje';

  try {
    const respuesta = await apiFetch(`/api/afiliados/${idAfiliado}/roles`, {
      method: 'PATCH',
      body: JSON.stringify({ roles }),
    });
    mensaje.textContent = respuesta.mensaje;
    mensaje.className = 'mensaje exito';
    setTimeout(async () => {
      cerrarModalRoles();
      await cargarUsuarios();
    }, 600);
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

document.getElementById('form-cargo-sindical').addEventListener('submit', async (event) => {
  event.preventDefault();
  const mensaje = document.getElementById('mensaje-cargo-sindical');
  mensaje.className = 'mensaje';
  try {
    await apiFetch('/api/subdirectivas/cargos', {
      method: 'POST',
      body: JSON.stringify({
        nombre: document.getElementById('nuevo-cargo-sindical').value.trim(),
        es_repetible: document.getElementById('nuevo-cargo-repetible').checked,
        es_departamental: document.getElementById('nuevo-cargo-departamental').checked,
      }),
    });
    document.getElementById('form-cargo-sindical').reset();
    mensaje.textContent = 'Cargo sindical agregado.';
    mensaje.className = 'mensaje exito';
    await cargarEstructuraSindical();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

document.getElementById('form-rol-laboral').addEventListener('submit', async (event) => {
  event.preventDefault();
  const mensaje = document.getElementById('mensaje-rol-laboral');
  mensaje.className = 'mensaje';
  try {
    await apiFetch('/api/subdirectivas/roles-laborales', {
      method: 'POST',
      body: JSON.stringify({ nombre: document.getElementById('nuevo-rol-laboral').value.trim() }),
    });
    document.getElementById('form-rol-laboral').reset();
    mensaje.textContent = 'Rol docente agregado.';
    mensaje.className = 'mensaje exito';
    await cargarEstructuraSindical();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

document.getElementById('btn-recargar-biblioteca').addEventListener('click', cargarBiblioteca);
document.getElementById('filtro-biblioteca-q').addEventListener('input', cargarBiblioteca);
['filtro-educativa-q', 'filtro-educativa-materia', 'filtro-educativa-grado'].forEach((id) => {
  document.getElementById(id).addEventListener(id.endsWith('-q') ? 'input' : 'change', renderizarBibliotecaEducativa);
});
document.getElementById('btn-limpiar-educativa').addEventListener('click', () => {
  document.getElementById('filtro-educativa-q').value = '';
  document.getElementById('filtro-educativa-materia').value = '';
  document.getElementById('filtro-educativa-grado').value = '';
  UI.chipsDesdeSelect('filtro-educativa-materia', 'chips-educativa-materia');
  renderizarBibliotecaEducativa();
});
document.getElementById('filtro-biblioteca-categoria').addEventListener('change', cargarBiblioteca);
document.getElementById('btn-limpiar-biblioteca').addEventListener('click', () => {
  document.getElementById('filtro-biblioteca-q').value = '';
  document.getElementById('filtro-biblioteca-categoria').value = '';
  cargarBiblioteca();
});
document.getElementById('btn-recargar-material-educativo').addEventListener('click', cargarBibliotecaEducativa);
document.getElementById('btn-subir-material-educativo').addEventListener('click', async () => {
  const formulario = document.getElementById('form-material-educativo');
  try {
    await cargarMateriasEducativas();
    formulario.reset();
    actualizarCamposClasificacionEducativa();
    formulario.hidden = false;
    formulario.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    const mensaje = document.getElementById('mensaje-biblioteca-educativa');
    mensaje.textContent = error.message;
    mensaje.className = 'mensaje error';
  }
});
document.getElementById('btn-cancelar-material-educativo').addEventListener('click', () => {
  const formulario = document.getElementById('form-material-educativo');
  formulario.reset();
  formulario.hidden = true;
  actualizarCamposClasificacionEducativa();
});
document.getElementById('material-educativo-tipo').addEventListener('change', actualizarCamposClasificacionEducativa);
document.getElementById('form-material-educativo').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formulario = event.currentTarget;
  const boton = formulario.querySelector('[type="submit"]');
  const mensaje = document.getElementById('mensaje-biblioteca-educativa');
  mensaje.className = 'mensaje';
  boton.disabled = true;
  try {
    const resultado = await apiFetch('/api/biblioteca/educativa', {
      method: 'POST',
      body: new FormData(formulario),
    });
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
    formulario.reset();
    formulario.hidden = true;
    actualizarCamposClasificacionEducativa();
    await cargarBibliotecaEducativa();
  } catch (error) {
    mensaje.textContent = error.message;
    mensaje.className = 'mensaje error';
  } finally {
    boton.disabled = false;
  }
});
document.getElementById('documento-categoria').addEventListener('change', actualizarControlPublicacionDocumento);
document.getElementById('btn-subir-documento').addEventListener('click', prepararNuevoDocumento);
document.getElementById('btn-cancelar-documento').addEventListener('click', ocultarFormularioBiblioteca);
document.getElementById('form-biblioteca').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formulario = event.currentTarget;
  const idDocumento = document.getElementById('documento-id').value;
  const mensaje = document.getElementById('mensaje-biblioteca');
  const boton = formulario.querySelector('[type="submit"]');
  mensaje.className = 'mensaje';
  boton.disabled = true;
  try {
    const respuesta = await apiFetch(idDocumento ? `/api/biblioteca/${idDocumento}` : '/api/biblioteca', {
      method: idDocumento ? 'PATCH' : 'POST',
      body: (() => {
        const datos = new FormData(formulario);
        if (puedePublicarDocumentos) {
          datos.set('publico', document.getElementById('documento-publico').checked ? 'true' : 'false');
        }
        return datos;
      })(),
    });
    mensaje.textContent = respuesta.mensaje;
    mensaje.className = 'mensaje exito';
    ocultarFormularioBiblioteca();
    await cargarBiblioteca();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  } finally {
    boton.disabled = false;
  }
});

document.getElementById('asignacion-subdirectiva').addEventListener('change', () => {
  actualizarSedesAsignacion();
  actualizarCargosAsignacion();
});
document.getElementById('btn-crear-subdirectiva').addEventListener('click', () => {
  document.getElementById('mensaje-subdirectiva').className = 'mensaje';
  document.getElementById('modal-subdirectiva').classList.add('visible');
});
document.getElementById('btn-crear-institucion').addEventListener('click', () => abrirModalCrearInstitucion());
document.getElementById('btn-crear-sede').addEventListener('click', () => abrirModalCrearSede());

document.getElementById('form-asignacion').addEventListener('submit', async (e) => {
  e.preventDefault();
  const idAfiliado = document.getElementById('id-afiliado-asignacion').value;
  const mensaje = document.getElementById('mensaje-asignacion');
  mensaje.className = 'mensaje';
  const idSede = document.getElementById('asignacion-sede').value;
  const idRolLaboral = document.getElementById('asignacion-rol-laboral').value;
  if (Boolean(idSede) !== Boolean(idRolLaboral)) {
    mensaje.textContent = 'Selecciona juntos la sede y el rol laboral, o déjalos ambos sin asignar.';
    mensaje.className = 'mensaje error';
    return;
  }
  try {
    const resultado = await apiFetch(`/api/afiliados/${idAfiliado}/asignacion`, {
      method: 'PATCH',
      body: JSON.stringify({
        id_subdirectiva: document.getElementById('asignacion-subdirectiva').value,
        id_sede: idSede,
        id_cargo_sindical: document.getElementById('asignacion-cargo').value,
        id_rol_laboral: idRolLaboral,
      }),
    });
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
    setTimeout(async () => {
      cerrarModalPanel('modal-asignacion');
      await cargarUsuarios();
    }, 600);
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

document.getElementById('form-subdirectiva').addEventListener('submit', async (e) => {
  e.preventDefault();
  const mensaje = document.getElementById('mensaje-subdirectiva');
  try {
    await apiFetch('/api/subdirectivas', {
      method: 'POST',
      body: JSON.stringify({ nombre: document.getElementById('nombre-subdirectiva').value.trim() }),
    });
    cerrarModalPanel('modal-subdirectiva');
    await cargarEstructuraSindical();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

document.getElementById('form-institucion').addEventListener('submit', async (e) => {
  e.preventDefault();
  const mensaje = document.getElementById('mensaje-institucion');
  const idSubdirectiva = document.getElementById('institucion-subdirectiva').value;
  try {
    await apiFetch(`/api/subdirectivas/${idSubdirectiva}/instituciones`, {
      method: 'POST',
      body: JSON.stringify({ nombre: document.getElementById('nombre-institucion').value.trim() }),
    });
    cerrarModalPanel('modal-institucion');
    await cargarEstructuraSindical();
    await cargarDirectorio();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

document.getElementById('form-sede').addEventListener('submit', async (e) => {
  e.preventDefault();
  const mensaje = document.getElementById('mensaje-sede');
  const idInstitucion = document.getElementById('sede-institucion').value;
  try {
    await apiFetch(`/api/subdirectivas/instituciones/${idInstitucion}/sedes`, {
      method: 'POST',
      body: JSON.stringify({ nombre: document.getElementById('nombre-sede').value.trim() }),
    });
    cerrarModalPanel('modal-sede');
    await cargarEstructuraSindical();
    await cargarDirectorio();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

function abrirModalRenombrarEstructura(tipo, id, nombre) {
  const etiquetas = {
    subdirectiva: 'subdirectiva',
    institucion: 'institución educativa',
    sede: 'sede',
  };
  const maximaLongitud = tipo === 'institucion' ? 150 : 100;
  document.getElementById('renombrar-tipo').value = tipo;
  document.getElementById('renombrar-id').value = id;
  document.getElementById('renombrar-nombre').value = nombre;
  document.getElementById('renombrar-nombre').maxLength = maximaLongitud;
  document.getElementById('titulo-renombrar-estructura').textContent =
    `Cambiar nombre de ${etiquetas[tipo]}`;
  document.getElementById('mensaje-renombrar-estructura').className = 'mensaje';
  document.getElementById('modal-renombrar-estructura').classList.add('visible');
}

function abrirModalCrearInstitucion(idSubdirectiva = '') {
  document.getElementById('mensaje-institucion').className = 'mensaje';
  document.getElementById('form-institucion').reset();
  poblarSelectSubdirectivas('institucion-subdirectiva', idSubdirectiva);
  document.getElementById('modal-institucion').classList.add('visible');
  document.getElementById('nombre-institucion').focus();
}

function abrirModalCrearSede(idInstitucion = '') {
  const mensaje = document.getElementById('mensaje-sede');
  mensaje.className = 'mensaje';
  document.getElementById('form-sede').reset();
  const cantidadInstituciones = poblarSelectInstituciones('sede-institucion');
  if (idInstitucion) document.getElementById('sede-institucion').value = String(idInstitucion);
  document.querySelector('#form-sede [type="submit"]').disabled = cantidadInstituciones === 0;
  if (cantidadInstituciones === 0) {
    mensaje.textContent = 'Primero crea una institución educativa para poder registrar sus sedes.';
    mensaje.className = 'mensaje error';
  }
  document.getElementById('modal-sede').classList.add('visible');
  document.getElementById('nombre-sede').focus();
}

async function eliminarEstructura(tipo, id, nombre) {
  const advertencias = {
    subdirectiva: `¿Eliminar la subdirectiva "${nombre}" junto con sus instituciones y sedes? Esta acción no se puede deshacer.`,
    institucion: `¿Eliminar la institución "${nombre}" junto con todas sus sedes? Esta acción no se puede deshacer.`,
    sede: `¿Eliminar la sede "${nombre}"? Esta acción no se puede deshacer.`,
  };
  const textos = {
    subdirectiva: { titulo: 'Eliminar subdirectiva', accion: 'Eliminar subdirectiva' },
    institucion: { titulo: 'Eliminar institución', accion: 'Eliminar institución' },
    sede: { titulo: 'Eliminar sede', accion: 'Eliminar sede' },
  };
  const critico = tipo === 'subdirectiva' || tipo === 'institucion';
  const confirmado = await UI.confirmar({
    titulo: textos[tipo]?.titulo || 'Eliminar estructura',
    descripcion: advertencias[tipo] || '¿Eliminar este elemento? Esta acción no se puede deshacer.',
    variante: 'peligro',
    textoConfirmar: textos[tipo]?.accion || 'Eliminar',
    critico,
    requiereTexto: critico,
  });
  if (!confirmado) return;
  const rutas = {
    subdirectiva: `/api/subdirectivas/${id}`,
    institucion: `/api/subdirectivas/instituciones/${id}`,
    sede: `/api/subdirectivas/sedes/${id}`,
  };
  const mensaje = document.getElementById('mensaje-directorio');
  try {
    const resultado = await apiFetch(rutas[tipo], { method: 'DELETE' });
    await cargarEstructuraSindical();
    await cargarDirectorio();
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
}

document.getElementById('cuerpo-directorio').addEventListener('click', (event) => {
  const alternar = event.target.closest('[data-toggle-nodo]');
  if (!alternar) return;
  const id = alternar.dataset.toggleNodo;
  const abierto = alternar.getAttribute('aria-expanded') !== 'true';
  if (abierto) estructuraAbiertas.add(id); else estructuraAbiertas.delete(id);
  alternar.setAttribute('aria-expanded', String(abierto));
  alternar.closest('.nodo-estructura').querySelector('.nodo-estructura__cuerpo').hidden = !abierto;
});

document.getElementById('filtro-estructura-q').addEventListener('input', pintarEstructura);
document.getElementById('btn-expandir-estructura').addEventListener('click', () => {
  estructuraActual.forEach((sub) => estructuraAbiertas.add(String(sub.id_subdirectiva)));
  pintarEstructura();
});
document.getElementById('btn-contraer-estructura').addEventListener('click', () => {
  estructuraAbiertas.clear();
  pintarEstructura();
});
document.getElementById('menu-crear-estructura').addEventListener('click', (event) => {
  const opcion = event.target.closest('[data-dispara]');
  if (opcion) document.getElementById(opcion.dataset.dispara).click();
});
document.getElementById('btn-limpiar-estructura').addEventListener('click', () => {
  document.getElementById('filtro-estructura-q').value = '';
  pintarEstructura();
});

document.getElementById('cuerpo-directorio').addEventListener('click', (event) => {
  if (!puedeGestionarAfiliados) return;
  const boton = event.target.closest('[data-renombrar], [data-eliminar], [data-crear]');
  if (!boton) return;
  if (boton.dataset.renombrar) {
    abrirModalRenombrarEstructura(boton.dataset.renombrar, boton.dataset.id, boton.dataset.nombre);
  } else if (boton.dataset.eliminar) {
    eliminarEstructura(boton.dataset.eliminar, boton.dataset.id, boton.dataset.nombre);
  } else if (boton.dataset.crear === 'institucion') {
    abrirModalCrearInstitucion(boton.dataset.id);
  } else if (boton.dataset.crear === 'sede') {
    abrirModalCrearSede(boton.dataset.id);
  }
});

document.getElementById('form-renombrar-estructura').addEventListener('submit', async (event) => {
  event.preventDefault();
  const tipo = document.getElementById('renombrar-tipo').value;
  const id = document.getElementById('renombrar-id').value;
  const nombre = document.getElementById('renombrar-nombre').value.trim();
  const rutas = {
    subdirectiva: `/api/subdirectivas/${id}`,
    institucion: `/api/subdirectivas/instituciones/${id}`,
    sede: `/api/subdirectivas/sedes/${id}`,
  };
  const mensaje = document.getElementById('mensaje-renombrar-estructura');
  mensaje.className = 'mensaje';
  try {
    await apiFetch(rutas[tipo], { method: 'PATCH', body: JSON.stringify({ nombre }) });
    cerrarModalPanel('modal-renombrar-estructura');
    await cargarEstructuraSindical();
    await cargarDirectorio();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});

function limpiarFiltros(scope) {
  document.getElementById(`filtro-${scope}-q`).value = '';
  document.getElementById(`filtro-${scope}-cargo`).value = '';
  document.getElementById(`filtro-${scope}-rol`).value = '';
  document.getElementById(`filtro-${scope}-subdirectiva`).value = '';
  if (scope === 'global') {
    document.getElementById('filtro-global-estado').value = modoAdministracion === 'pendientes' ? 'pendiente' : '';
    document.getElementById('filtro-global-sindical').value = '';
    cargarUsuarios();
  } else {
    cargarAfiliadosVisibles();
  }
}

document.getElementById('btn-buscar-local').addEventListener('click', cargarAfiliadosVisibles);
document.getElementById('btn-limpiar-local').addEventListener('click', () => limpiarFiltros('local'));
document.getElementById('btn-buscar-global').addEventListener('click', cargarUsuarios);
document.getElementById('btn-limpiar-global').addEventListener('click', () => limpiarFiltros('global'));
document.getElementById('btn-modo-pendientes').addEventListener('click', () => cambiarModoAdministracion('pendientes'));
document.getElementById('btn-modo-busqueda').addEventListener('click', () => cambiarModoAdministracion('busqueda'));
document.getElementById('filtro-global-q').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    cargarUsuarios();
  }
});

document.addEventListener('change', (event) => {
  const control = event.target;
  if (control.matches('.selector-afiliado')) {
    const scope = control.dataset.scope;
    const lista = scope === 'global' ? usuariosActuales : afiliadosVisiblesActuales;
    const afiliado = lista.find((item) => String(item.id_afiliado) === control.value);
    if (control.checked && afiliado) {
      afiliadosSeleccionados.set(control.value, { afiliado, scope });
    } else if (afiliadosSeleccionados.get(control.value)?.scope === scope) {
      afiliadosSeleccionados.delete(control.value);
    }
    actualizarSeleccion(scope);
  }

  if (control.matches('.seleccionar-todos')) {
    const scope = control.dataset.scope;
    const lista = scope === 'global' ? usuariosActuales : afiliadosVisiblesActuales;
    for (const afiliado of lista) {
      const id = String(afiliado.id_afiliado);
      if (control.checked) afiliadosSeleccionados.set(id, { afiliado, scope });
      else if (afiliadosSeleccionados.get(id)?.scope === scope) afiliadosSeleccionados.delete(id);
    }
    document.querySelectorAll(`.selector-afiliado[data-scope="${scope}"]`).forEach((checkbox) => {
      checkbox.checked = control.checked;
    });
    actualizarSeleccion(scope);
  }
});

document.querySelectorAll('[data-accion-seleccion]').forEach((boton) => {
  boton.addEventListener('click', async () => {
    const scope = boton.closest('.seleccion-afiliados').id === 'acciones-globales' ? 'global' : 'local';
    const mensaje = document.getElementById(scope === 'global' ? 'mensaje' : 'mensaje-afiliados');
    const accion = boton.dataset.accionSeleccion;
    mensaje.className = 'mensaje';
    try {
      if (accion === 'copiar') {
        const cantidad = await copiarCorreosSeleccionados(scope);
        mensaje.textContent = `Se copiaron ${cantidad} correos.`;
        mensaje.className = 'mensaje exito';
      } else if (accion.startsWith('correo-')) {
        const cantidad = redactarCorreoSeleccionados(scope);
        mensaje.textContent = `Se abrió el correo con ${cantidad} destinatarios en CCO.`;
        mensaje.className = 'mensaje exito';
      } else {
        await descargarAfiliados(accion.startsWith('xlsx-') ? 'excel' : 'pdf', scope);
      }
    } catch (err) {
      mensaje.textContent = err.message;
      mensaje.className = 'mensaje error';
    }
  });
});

const SIDEBAR_CLAVE = 'sutens-sidebar-colapsada';
const sidebar = document.getElementById('sidebar');
const sidebarOverlay = document.getElementById('sidebar-overlay');
const sidebarTooltip = document.getElementById('sidebar-tooltip');
const btnColapsarSidebar = document.getElementById('btn-colapsar-sidebar');
const btnMenuMovil = document.getElementById('btn-menu-movil');
const consultaMovil = window.matchMedia('(max-width: 1023.98px)');

function esSidebarColapsada() {
  return document.documentElement.classList.contains('sidebar-colapsada');
}

function ocultarTooltipSidebar() {
  sidebarTooltip.hidden = true;
  sidebarTooltip.textContent = '';
}

function actualizarBotonColapsar() {
  const colapsada = esSidebarColapsada();
  const etiqueta = colapsada ? 'Expandir menú lateral' : 'Colapsar menú lateral';
  btnColapsarSidebar.setAttribute('aria-expanded', String(!colapsada));
  btnColapsarSidebar.setAttribute('aria-label', etiqueta);
  btnColapsarSidebar.title = etiqueta;
}

function aplicarEstadoSidebar(colapsada) {
  document.documentElement.classList.toggle('sidebar-colapsada', colapsada);
  actualizarBotonColapsar();
  if (colapsada) ocultarTooltipSidebar();
}

function guardarEstadoSidebar(colapsada) {
  try {
    localStorage.setItem(SIDEBAR_CLAVE, colapsada ? '1' : '0');
  } catch (error) {}
}

function mostrarTooltipSidebar(item) {
  if (!esSidebarColapsada() || consultaMovil.matches) {
    ocultarTooltipSidebar();
    return;
  }
  const texto = item.dataset.tooltip;
  if (!texto) return;
  const rect = item.getBoundingClientRect();
  sidebarTooltip.textContent = texto;
  sidebarTooltip.hidden = false;
  const alto = sidebarTooltip.offsetHeight;
  const centro = Math.min(
    Math.max(rect.top + rect.height / 2, alto / 2 + 8),
    window.innerHeight - alto / 2 - 8
  );
  sidebarTooltip.style.top = `${centro}px`;
  sidebarTooltip.style.left = `${rect.right + 10}px`;
}

function abrirSidebarMovil() {
  if (!consultaMovil.matches) return;
  sidebar.classList.add('abierta');
  sidebarOverlay.hidden = false;
  document.body.classList.add('drawer-abierto');
  btnMenuMovil.setAttribute('aria-expanded', 'true');
  btnMenuMovil.setAttribute('aria-label', 'Cerrar menú de navegación');
  const primerItem = sidebar.querySelector('.nav-vista:not([hidden])');
  if (primerItem) primerItem.focus({ preventScroll: true });
}

function cerrarSidebarMovil(devolverFoco = false) {
  const estabaAbierta = sidebar.classList.contains('abierta');
  sidebar.classList.remove('abierta');
  sidebarOverlay.hidden = true;
  document.body.classList.remove('drawer-abierto');
  btnMenuMovil.setAttribute('aria-expanded', 'false');
  btnMenuMovil.setAttribute('aria-label', 'Abrir menú de navegación');
  ocultarTooltipSidebar();
  if (devolverFoco && estabaAbierta) btnMenuMovil.focus({ preventScroll: true });
}

document.querySelectorAll('.nav-vista').forEach((boton) => {
  boton.addEventListener('click', () => mostrarVista(boton.dataset.vista));
});

document.querySelectorAll('#sidebar .nav-vista').forEach((item) => {
  item.addEventListener('mouseenter', () => mostrarTooltipSidebar(item));
  item.addEventListener('mouseleave', ocultarTooltipSidebar);
  item.addEventListener('focus', () => mostrarTooltipSidebar(item));
  item.addEventListener('blur', ocultarTooltipSidebar);
});

btnColapsarSidebar.addEventListener('click', () => {
  const colapsada = !esSidebarColapsada();
  aplicarEstadoSidebar(colapsada);
  guardarEstadoSidebar(colapsada);
});

btnMenuMovil.addEventListener('click', () => {
  if (sidebar.classList.contains('abierta')) {
    cerrarSidebarMovil();
  } else {
    abrirSidebarMovil();
  }
});

sidebarOverlay.addEventListener('click', () => cerrarSidebarMovil(true));

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && sidebar.classList.contains('abierta')) {
    cerrarSidebarMovil(true);
  }
});

consultaMovil.addEventListener('change', (event) => {
  if (!event.matches) cerrarSidebarMovil();
});

window.addEventListener('resize', ocultarTooltipSidebar);
actualizarBotonColapsar();

document.getElementById('btn-recargar-directorio').addEventListener('click', cargarDirectorio);
document.getElementById('btn-recargar-afiliados').addEventListener('click', cargarAfiliadosVisibles);
document.getElementById('btn-recargar-calendario').addEventListener('click', cargarEventos);
document.getElementById('btn-reintentar-estadisticas').addEventListener('click', cargarEstadisticasAfiliacion);
document.querySelector('[data-abrir-calendario]').addEventListener('click', abrirEventoRecordado);
document.getElementById('btn-crear-evento').addEventListener('click', () => {
  const formulario = document.getElementById('form-crear-evento');
  const selector = document.getElementById('evento-subdirectiva');
  if (esAdmin && !selector.value) {
    const principal = subdirectivasDisponibles.find((subdirectiva) => subdirectiva.es_principal);
    if (principal) selector.value = String(principal.id_subdirectiva);
  }
  const ahora = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  document.getElementById('evento-inicio').value = ahora.toISOString().slice(0, 16);
  formulario.hidden = false;
});
document.getElementById('btn-cancelar-evento').addEventListener('click', () => {
  document.getElementById('form-crear-evento').reset();
  document.getElementById('form-crear-evento').hidden = true;
});
document.getElementById('form-crear-evento').addEventListener('submit', async (event) => {
  event.preventDefault();
  const mensaje = document.getElementById('mensaje-calendario');
  mensaje.className = 'mensaje';
  const selectorSubdirectiva = document.getElementById('evento-subdirectiva');
  const fechaFin = document.getElementById('evento-fin').value;
  try {
    const resultado = await apiFetch('/api/calendario/eventos', {
      method: 'POST',
      body: JSON.stringify({
        titulo: document.getElementById('evento-titulo').value.trim(),
        tipo: document.getElementById('evento-tipo').value,
        fecha_inicio: new Date(document.getElementById('evento-inicio').value).toISOString(),
        fecha_fin: fechaFin ? new Date(fechaFin).toISOString() : null,
        lugar: document.getElementById('evento-lugar').value.trim(),
        descripcion: document.getElementById('evento-descripcion').value.trim(),
        id_subdirectiva: esAdmin || esDirectivaPrincipal
          ? selectorSubdirectiva.value
          : perfilActual.id_subdirectiva,
      }),
    });
    mensaje.textContent = resultado.mensaje;
    mensaje.className = 'mensaje exito';
    document.getElementById('form-crear-evento').reset();
    document.getElementById('form-crear-evento').hidden = true;
    await cargarEventos();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
});
const camposCuenta = ['nombre1', 'nombre2', 'apellido1', 'apellido2', 'correo'];

// El botón "Guardar cambios" solo se habilita si algún campo difiere del perfil cargado
function actualizarEstadoCuenta() {
  const valor = (id) => document.getElementById(id).value;
  const hayCambios = Boolean(perfilActual) && (
    camposCuenta.some((campo) => valor(`cuenta-${campo}`) !== (perfilActual[campo] || ''))
    || valor('cuenta-contrasena-actual') !== ''
    || valor('cuenta-contrasena-nueva') !== ''
    || document.getElementById('foto-perfil').files.length > 0
  );
  document.getElementById('btn-guardar-cuenta').disabled = !hayCambios;
  document.getElementById('aviso-cambios').textContent = hayCambios ? 'Tienes cambios sin guardar.' : 'No hay cambios por guardar.';
  const { nivel, texto } = evaluarFortaleza(valor('cuenta-contrasena-nueva'));
  const indicador = document.getElementById('fortaleza-clave');
  indicador.dataset.nivel = String(nivel);
  indicador.querySelector('.fortaleza-clave__texto').textContent = texto;
}

function evaluarFortaleza(clave) {
  if (!clave) return { nivel: 0, texto: '' };
  const puntos = [clave.length >= 8, /[a-z]/.test(clave) && /[A-Z]/.test(clave), /\d/.test(clave), /[^A-Za-z0-9]/.test(clave)]
    .filter(Boolean).length;
  return { nivel: Math.max(1, puntos), texto: ['', 'Débil', 'Regular', 'Buena', 'Fuerte'][Math.max(1, puntos)] };
}

document.getElementById('form-cuenta').addEventListener('input', actualizarEstadoCuenta);
document.getElementById('form-cuenta').addEventListener('click', (event) => {
  const ver = event.target.closest('[data-ver-clave]');
  if (ver) {
    const campo = document.getElementById(ver.dataset.verClave);
    const mostrar = campo.type === 'password';
    campo.type = mostrar ? 'text' : 'password';
    ver.setAttribute('aria-pressed', String(mostrar));
    ver.setAttribute('aria-label', mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña');
    ver.title = mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña';
    ver.classList.toggle('visible', mostrar);
  }
  if (event.target.closest('[data-elegir-foto]')) document.getElementById('foto-perfil').click();
});

document.getElementById('foto-perfil').addEventListener('change', (event) => {
  actualizarEstadoCuenta();
  const archivo = event.target.files[0];
  if (!archivo) return;
  const urlTemporal = URL.createObjectURL(archivo);
  const avatar = document.getElementById('avatar-cuenta');
  avatar.src = urlTemporal;
  avatar.hidden = false;
  document.getElementById('avatar-iniciales').hidden = true;
  document.getElementById('btn-guardar-foto').hidden = false;
});
document.getElementById('btn-guardar-foto').addEventListener('click', () => {
  document.getElementById('form-cuenta').requestSubmit();
});

document.getElementById('form-cuenta').addEventListener('submit', async (event) => {
  event.preventDefault();
  const mensaje = document.getElementById('mensaje-cuenta');
  const boton = event.currentTarget.querySelector('[type="submit"]');
  mensaje.className = 'mensaje';
  boton.disabled = true;
  try {
    const respuesta = await apiFetch('/api/auth/me', {
      method: 'PATCH',
      body: new FormData(event.currentTarget),
    });
    if (respuesta.token) setToken(respuesta.token);
    mensaje.textContent = respuesta.mensaje;
    mensaje.className = 'mensaje exito';
    UI.toast.exito(respuesta.mensaje);
    document.getElementById('cuenta-contrasena-actual').value = '';
    document.getElementById('cuenta-contrasena-nueva').value = '';
    document.getElementById('foto-perfil').value = '';
    await cargarPerfil();
  } catch (err) {
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  } finally {
    actualizarEstadoCuenta();
  }
});

// ---------- Inicialización ----------
async function inicializarPanel() {
  await cargarPerfil();
  try {
    await cargarCategoriasBiblioteca();
  } catch (err) {
    const mensaje = document.getElementById('mensaje-biblioteca');
    mensaje.textContent = err.message;
    mensaje.className = 'mensaje error';
  }
  if (puedeVerAfiliados || puedeCrearEvento) {
    try {
      if (esAdmin) await cargarRolesDisponibles();
      await cargarEstructuraSindical();
    } catch (err) {
      const mensaje = document.getElementById('mensaje');
      mensaje.textContent = err.message;
      mensaje.className = 'mensaje error';
    }
  }
  await cargarEventos();
  await cargarNotificaciones();
  await mostrarVista('vista-inicio');
}

document.getElementById('cerrar-sesion-panel').addEventListener('click', cerrarSesion);
inicializarPanel();
