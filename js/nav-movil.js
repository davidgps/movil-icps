// ============================================================================
// NAVEGACIÓN, REGLAS CHILENAS (RUT / PATENTE / HORA) Y SESIÓN MÓVIL - ICPS SpA
// ============================================================================

const SESSION_MOVIL_KEY = 'icps_sesion_movil_v1';

const MODULOS_MOVIL = [
  {
    id: 'inicio',
    titulo: 'Inicio',
    href: 'movil.html',
    permiso: null,
    icono: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"/></svg>`
  },
  {
    id: 'bitacora',
    titulo: 'Bitácora',
    href: 'movil-bitacora.html',
    permiso: 'movil_bitacora',
    icono: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>`
  },
  {
    id: 'combustible',
    titulo: 'Combustible',
    href: 'movil-combustible.html',
    permiso: 'movil_combustible',
    icono: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>`
  },
  {
    id: 'caja_chica',
    titulo: 'Caja Chica',
    href: 'movil-caja-chica.html',
    permiso: 'movil_caja_chica',
    icono: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/></svg>`
  }
];

// ----------------------------------------------------------------------------
// 1. HORA Y FECHA DE CHILE (America/Santiago)
// ----------------------------------------------------------------------------
function obtenerFechaHoraChile() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(ahora);

  const map = {};
  partes.forEach((p) => { map[p.type] = p.value; });
  const hh = map.hour === '24' ? '00' : map.hour;

  return {
    isoDate: `${map.year}-${map.month}-${map.day}`,
    clDate: `${map.day}-${map.month}-${map.year}`,
    timeHM: `${hh}:${map.minute}`,
    timeHMS: `${hh}:${map.minute}:${map.second}`,
    fullCL: `${map.day}-${map.month}-${map.year} ${hh}:${map.minute}:${map.second}`
  };
}

function iniciarRelojMovilChile(elementId = 'movil-clock') {
  const actualizar = () => {
    const el = document.getElementById(elementId);
    if (el) el.textContent = obtenerFechaHoraChile().fullCL;
  };
  actualizar();
  setInterval(actualizar, 1000);
}

// ----------------------------------------------------------------------------
// 2. REGLA DE PATENTE CHILENA (6 CARACTERES EN MAYÚSCULAS) + FILTRO EN VIVO
// ----------------------------------------------------------------------------
function normalizarPatenteChilena(valor) {
  return String(valor || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function esPatenteChilenaValida(valor) {
  const limpia = normalizarPatenteChilena(valor);
  return /^[A-Z0-9]{6}$/.test(limpia);
}

function aplicarMascaraPatente(inputEl) {
  if (!inputEl) return;
  inputEl.addEventListener('input', () => {
    inputEl.value = normalizarPatenteChilena(inputEl.value);
  });
}

function vincularBuscadorPatente({
  inputPatenteId,
  contenedorSugerenciasId,
  obtenerVehiculos, // () => [{ patente, marca, modelo, tipo_vehiculo }]
  onSeleccionar
}) {
  const inputPat = document.getElementById(inputPatenteId);
  const box = document.getElementById(contenedorSugerenciasId);
  if (!inputPat || !box) return;

  const esc = (s) => String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const filtrarVehiculos = (terminoRaw) => {
    const lista = typeof obtenerVehiculos === 'function' ? obtenerVehiculos() : [];
    const qPat = normalizarPatenteChilena(terminoRaw);
    const qTexto = String(terminoRaw || '').trim().toLowerCase();

    if (!qPat && !qTexto) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    const matches = lista.filter((v) => {
      const pat = normalizarPatenteChilena(v.patente);
      const desc = `${v.tipo_vehiculo || ''} ${v.marca || ''} ${v.modelo || ''}`.toLowerCase();
      return (qPat && pat.includes(qPat)) || (qTexto && desc.includes(qTexto));
    }).slice(0, 12);

    if (!matches.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    box.innerHTML = matches.map((v, idx) => {
      const pat = normalizarPatenteChilena(v.patente);
      const desc = [v.tipo_vehiculo, v.marca, v.modelo].filter(Boolean).join(' · ') || 'Vehículo';
      return `
        <button type="button" data-idx="${idx}"
          class="w-full text-left px-3.5 py-2.5 hover:bg-gray-800 active:bg-gray-800 flex items-center justify-between gap-2 border-b border-gray-800/80 last:border-b-0">
          <span class="font-mono text-xs font-bold text-icps-cyan shrink-0">${esc(pat)}</span>
          <span class="text-xs text-white truncate text-right">${esc(desc)}</span>
        </button>
      `;
    }).join('');

    box.querySelectorAll('button[data-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sel = matches[Number(btn.getAttribute('data-idx'))];
        if (!sel) return;
        const patLimpia = normalizarPatenteChilena(sel.patente);
        inputPat.value = patLimpia;
        box.classList.add('hidden');
        if (typeof onSeleccionar === 'function') onSeleccionar({ ...sel, patente: patLimpia });
      });
    });

    box.classList.remove('hidden');
  };

  inputPat.addEventListener('input', () => {
    inputPat.value = normalizarPatenteChilena(inputPat.value);
    filtrarVehiculos(inputPat.value);
  });

  inputPat.addEventListener('focus', () => {
    if (inputPat.value.trim()) filtrarVehiculos(inputPat.value);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest(`#${inputPatenteId}`) && !e.target.closest(`#${contenedorSugerenciasId}`)) {
      box.classList.add('hidden');
    }
  });
}

// ----------------------------------------------------------------------------
// 3. REGLA DE RUT CHILENO (FORMATO XX.XXX.XXX-K + MÓDULO 11 + FILTRO EN VIVO)
// ----------------------------------------------------------------------------
function limpiarRutBase(valor) {
  return String(valor || '').replace(/[^0-9kK]/g, '').toUpperCase();
}

function formatearRutChileno(valor) {
  const limpio = limpiarRutBase(valor);
  if (!limpio) return '';
  if (limpio.length === 1) return limpio;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  const cuerpoConPuntos = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpoConPuntos}-${dv}`;
}

function validarRutChileno(rutTexto) {
  const limpio = limpiarRutBase(rutTexto);
  if (limpio.length < 2) return false;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo)) return false;

  let suma = 0;
  let multiplo = 2;
  for (let i = cuerpo.length - 1; i >= 0; i -= 1) {
    suma += Number(cuerpo[i]) * multiplo;
    multiplo = multiplo === 7 ? 2 : multiplo + 1;
  }
  const resto = 11 - (suma % 11);
  const dvEsperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto);
  return dv === dvEsperado;
}

function aplicarMascaraRut(inputEl) {
  if (!inputEl) return;
  inputEl.addEventListener('input', () => {
    inputEl.value = formatearRutChileno(inputEl.value);
  });
}

/**
 * Vincula búsqueda predictiva en vivo: al ir escribiendo RUT o Nombre,
 * filtra progresivamente y muestra RUT + Nombre para selección inmediata.
 */
function vincularBuscadorRutNombre({
  inputRutId,
  inputNombreId,
  contenedorSugerenciasId,
  obtenerLista, // () => [{ rut, nombre, extra }]
  onSeleccionar
}) {
  const inputRut = document.getElementById(inputRutId);
  const inputNom = inputNombreId ? document.getElementById(inputNombreId) : null;
  const box = document.getElementById(contenedorSugerenciasId);
  if (!inputRut || !box) return;

  const esc = (s) => String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const filtrarYMostrar = (terminoRaw, esDesdeRut) => {
    const lista = typeof obtenerLista === 'function' ? obtenerLista() : [];
    const qTexto = String(terminoRaw || '').trim().toLowerCase();
    const qRut = limpiarRutBase(terminoRaw).toLowerCase();

    if (!qTexto && !qRut) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    const coincidencias = lista.filter((item) => {
      const rutLimpio = limpiarRutBase(item.rut).toLowerCase();
      const nomLimpio = String(item.nombre || '').toLowerCase();
      if (esDesdeRut && qRut) {
        return rutLimpio.includes(qRut) || nomLimpio.includes(qTexto);
      }
      return nomLimpio.includes(qTexto) || (qRut && rutLimpio.includes(qRut));
    }).slice(0, 12);

    if (!coincidencias.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    box.innerHTML = coincidencias.map((item, idx) => `
      <button type="button" data-idx="${idx}"
        class="w-full text-left px-3.5 py-2.5 hover:bg-gray-800 active:bg-gray-800 flex items-center justify-between gap-2 border-b border-gray-800/80 last:border-b-0">
        <div class="min-w-0">
          <div class="text-xs font-bold text-white truncate">${esc(item.nombre)}</div>
          ${item.extra ? `<div class="text-[10px] text-gray-400 truncate">${esc(item.extra)}</div>` : ''}
        </div>
        <span class="font-mono text-xs font-bold text-icps-cyan shrink-0">${esc(formatearRutChileno(item.rut))}</span>
      </button>
    `).join('');

    box.querySelectorAll('button[data-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sel = coincidencias[Number(btn.getAttribute('data-idx'))];
        if (!sel) return;
        inputRut.value = formatearRutChileno(sel.rut);
        if (inputNom) inputNom.value = sel.nombre;
        box.classList.add('hidden');
        if (typeof onSeleccionar === 'function') onSeleccionar(sel);
      });
    });

    box.classList.remove('hidden');
  };

  inputRut.addEventListener('input', () => {
    inputRut.value = formatearRutChileno(inputRut.value);
    const lista = typeof obtenerLista === 'function' ? obtenerLista() : [];
    const exacto = lista.find((i) => limpiarRutBase(i.rut) === limpiarRutBase(inputRut.value));
    if (exacto && inputNom) {
      inputNom.value = exacto.nombre;
      if (typeof onSeleccionar === 'function') onSeleccionar(exacto);
    }
    filtrarYMostrar(inputRut.value, true);
  });

  if (inputNom) {
    inputNom.addEventListener('input', () => {
      filtrarYMostrar(inputNom.value, false);
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest(`#${inputRutId}`) && (!inputNom || !e.target.closest(`#${inputNombreId}`)) && !e.target.closest(`#${contenedorSugerenciasId}`)) {
      box.classList.add('hidden');
    }
  });
}

// ----------------------------------------------------------------------------
// 4. SESIÓN Y PERMISOS MÓVILES
// ----------------------------------------------------------------------------
function guardarSesionMovil(trabajador) {
  const permisos = Array.isArray(trabajador.permisos) ? trabajador.permisos : [];
  const sesion = {
    id: trabajador.id,
    rut: formatearRutChileno(trabajador.rut),
    nombre: trabajador.nombre_completo || trabajador.nombre || 'Trabajador',
    cargo: trabajador.cargo || 'Terreno',
    rol: trabajador.rol || 'Terreno',
    acceso_movil: trabajador.acceso_movil !== false,
    permisos
  };
  localStorage.setItem(SESSION_MOVIL_KEY, JSON.stringify(sesion));
  return sesion;
}

function obtenerSesionMovil() {
  try {
    const raw = localStorage.getItem(SESSION_MOVIL_KEY);
    if (!raw) return null;
    const sesion = JSON.parse(raw);
    if (!sesion || !sesion.rut) return null;
    return sesion;
  } catch (_) {
    return null;
  }
}

function cerrarSesionMovil() {
  localStorage.removeItem(SESSION_MOVIL_KEY);
}

function tienePermisoMovil(permisoClave) {
  if (!permisoClave) return true;
  const sesion = obtenerSesionMovil();
  if (!sesion || sesion.acceso_movil === false) return false;
  if (sesion.rol === 'Administrador') return true;
  const perms = Array.isArray(sesion.permisos) ? sesion.permisos : [];
  if (permisoClave === 'movil_bitacora') {
    return perms.includes('movil_bitacora') || perms.includes('movil_ruta');
  }
  return perms.includes(permisoClave);
}

function obtenerClaseGridBottomNav(cantidad) {
  if (cantidad <= 1) return 'grid-cols-1';
  if (cantidad === 2) return 'grid-cols-2';
  if (cantidad === 3) return 'grid-cols-3';
  return 'grid-cols-4';
}

// ----------------------------------------------------------------------------
// 5. SHELL UNIFORME (HEADER + BARRA INFERIOR + FOOTER) SIN SALTOS DE PÁGINA
// ----------------------------------------------------------------------------
function inicializarShellMovil({ paginaActual = 'inicio', permisoRequerido = null, tituloModulo = 'App Terreno' } = {}) {
  const sesion = obtenerSesionMovil();

  if (paginaActual !== 'inicio' && !sesion) {
    window.location.href = 'movil.html';
    return null;
  }

  const headerSlot = document.getElementById('movil-header-slot');
  if (headerSlot) {
    headerSlot.innerHTML = `
      <header class="sticky top-0 z-40 bg-icps-dark/95 backdrop-blur border-b border-gray-800 px-4 py-3">
        <div class="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <a href="movil.html" class="bg-white/95 rounded-lg px-2 py-1 shrink-0">
              <img src="icps-spa.png" alt="ICPS SpA" class="h-7 w-auto object-contain" />
            </a>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-icps-cyan/15 text-icps-cyan border border-icps-cyan/30">
                  ${tituloModulo}
                </span>
              </div>
              <p class="text-[11px] text-gray-300 font-medium truncate mt-0.5">
                ${sesion ? `${sesion.nombre} · ${sesion.rut}` : 'ICPS SpA · RUT 77.274.394-7'}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span id="movil-clock" class="hidden sm:inline font-mono text-[10px] text-icps-cyan bg-gray-900 border border-gray-800 px-2 py-1 rounded-lg">--:--</span>
            ${sesion ? `
              <button type="button" id="btn-movil-salir"
                class="px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-[11px] font-bold text-red-300 border border-red-500/40">
                Salir
              </button>
            ` : ''}
          </div>
        </div>
      </header>
    `;
    document.getElementById('btn-movil-salir')?.addEventListener('click', () => {
      cerrarSesionMovil();
      window.location.href = 'movil.html';
    });
  }

  iniciarRelojMovilChile('movil-clock');

  const footerSlot = document.getElementById('movil-footer-slot');
  if (footerSlot) {
    footerSlot.innerHTML = `
      <footer class="px-4 pt-3 pb-24 border-t border-gray-800/80 bg-gray-950/60 mt-6">
        <div class="max-w-lg mx-auto flex flex-col items-center gap-2 text-[11px] text-gray-400">
          <span>ICPS SpA · Control Operativo Móvil</span>
          <div class="inline-flex items-center justify-center px-3 py-1 rounded-xl bg-white/95 border border-gray-300">
            <img src="dps-software.png" alt="DPS Software - Integrando Soluciones" class="h-6 w-auto object-contain" />
          </div>
        </div>
      </footer>
    `;
  }

  const navSlot = document.getElementById('movil-bottom-nav-slot');
  if (navSlot && sesion) {
    const itemsHabilitados = MODULOS_MOVIL.filter((m) => tienePermisoMovil(m.permiso));
    const gridClass = obtenerClaseGridBottomNav(itemsHabilitados.length);
    navSlot.innerHTML = `
      <nav class="fixed bottom-0 inset-x-0 z-40 bg-gray-950/95 backdrop-blur border-t border-gray-800 px-2 py-1.5">
        <div class="max-w-lg mx-auto grid ${gridClass} gap-1">
          ${itemsHabilitados.map((m) => {
            const activo = m.id === paginaActual;
            return `
              <a href="${m.href}"
                class="flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[11px] font-bold transition ${
                  activo
                    ? 'bg-icps-cyan/20 text-icps-cyan border border-icps-cyan/40'
                    : 'text-gray-400 hover:text-white'
                }">
                ${m.icono}
                <span class="mt-0.5 truncate">${m.titulo}</span>
              </a>
            `;
          }).join('')}
        </div>
      </nav>
    `;
  }

  if (permisoRequerido && !tienePermisoMovil(permisoRequerido)) {
    const bloqueSin = document.getElementById('movil-sin-permiso');
    const bloqueMain = document.getElementById('movil-contenido');
    if (bloqueMain) bloqueMain.classList.add('hidden');
    if (bloqueSin) bloqueSin.classList.remove('hidden');
    return null;
  }

  return sesion;
}