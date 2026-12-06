// ============================================================================
// DPS SOFTWARE - INTEGRANDO SOLUCIONES
// Configuración base, validaciones y utilidades - Cliente: ICPS SpA
// ============================================================================

const SUPABASE_URL = 'https://chutydbypxaqillqedbk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_CLEdiIJNx-du5P6dZtuMnQ_sWunfB-7';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const SESSION_KEY = 'icps_terreno_user';

function escaparHtml(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function obtenerSesion() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function guardarSesion(trabajador) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(trabajador));
  } catch (_) {}
}

function cerrarSesion(redirectUrl = 'index.html') {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch (_) {}
  window.location.href = redirectUrl;
}

function exigirSesion() {
  const sesion = obtenerSesion();
  if (!sesion || !sesion.id) {
    window.location.href = 'index.html';
    return null;
  }
  return sesion;
}

function limpiarRut(rut) {
  return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase().slice(0, 9);
}

function formatearRut(valor) {
  const limpio = limpiarRut(valor);
  if (limpio.length <= 1) return limpio;
  const dv = limpio.slice(-1);
  let cuerpo = limpio.slice(0, -1);
  cuerpo = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpo}-${dv}`;
}

function calcularDvRut(cuerpoNumeros) {
  let suma = 0;
  let multiplicador = 2;
  for (let i = cuerpoNumeros.length - 1; i >= 0; i--) {
    suma += parseInt(cuerpoNumeros.charAt(i), 10) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return '0';
  if (resto === 10) return 'K';
  return String(resto);
}

function validarRutChileno(rut) {
  const limpio = limpiarRut(rut);
  if (limpio.length < 8 || limpio.length > 9) return false;
  const cuerpo = limpio.slice(0, -1);
  const dvIngresado = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo)) return false;
  return calcularDvRut(cuerpo) === dvIngresado;
}

function limpiarPatente6(valor) {
  return String(valor || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function formatearPatente(valor) {
  const limpia = limpiarPatente6(valor);
  if (limpia.length <= 4) return limpia;
  return `${limpia.slice(0, 4)}-${limpia.slice(4, 6)}`;
}

function validarPatenteChilena(valor) {
  const limpia = limpiarPatente6(valor);
  if (limpia.length !== 6) return false;
  return /^[A-Z]{4}[0-9]{2}$/.test(limpia) || /^[A-Z]{2}[0-9]{4}$/.test(limpia);
}

function formatoPesos(valor) {
  return '$' + Math.round(Number(valor) || 0).toLocaleString('es-CL');
}

function formatearSaldoConSigno(valor) {
  const num = Math.round(Number(valor) || 0);
  if (num < 0) {
    return `-${formatoPesos(Math.abs(num))}`;
  }
  return formatoPesos(num);
}

function obtenerPeriodoMesChile(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit'
  }).formatToParts(fecha);
  const anio = partes.find((p) => p.type === 'year')?.value || '2026';
  const mes = partes.find((p) => p.type === 'month')?.value || '01';
  return `${anio}-${mes}`;
}

function formatearFechaHoraChile(isoString) {
  if (!isoString) return '—';
  const fecha = new Date(isoString);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleString('es-CL', {
    timeZone: 'America/Santiago',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatearHoraChile(isoString) {
  if (!isoString) return '—';
  const fecha = new Date(isoString);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleTimeString('es-CL', {
    timeZone: 'America/Santiago',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function iniciarRelojChile(elementId = 'live-clock') {
  const actualizar = () => {
    const el = document.getElementById(elementId);
    if (el) {
      el.textContent = new Date().toLocaleString('es-CL', {
        timeZone: 'America/Santiago',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    }
  };
  actualizar();
  return setInterval(actualizar, 1000);
}

function mostrarToast(mensaje, tipo = 'ok') {
  let toast = document.getElementById('dps-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'dps-toast';
    document.body.appendChild(toast);
  }
  toast.textContent = mensaje;
  toast.className = `fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-sm px-4 py-3 rounded-xl shadow-2xl text-sm font-semibold text-white transition-all ${
    tipo === 'error' ? 'bg-red-600' : 'bg-emerald-600'
  }`;
  toast.classList.remove('hidden');
  clearTimeout(window.__dpsToastTimer);
  window.__dpsToastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3200);
}

function pintarEncabezadoTerreno(usuario) {
  const nombreEl = document.getElementById('header-user-name');
  if (nombreEl && usuario) {
    nombreEl.textContent = `${usuario.nombre_completo || ''} (${usuario.rut || ''})`;
  }
}