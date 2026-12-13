// ============================================================================
// MÓDULO MÓVIL: CARGAS DE COMBUSTIBLE - ICPS SpA
// ============================================================================

(function () {
  const sesion = inicializarShellMovil({
    paginaActual: 'combustible',
    permisoRequerido: 'movil_combustible',
    tituloModulo: 'Combustible'
  });

  if (!sesion) return;

  let proyectosCache = [];
  let vehiculosCache = [];
  let servicentrosCache = [];
  let cargasCache = [];
  let cajaVigenteUsuario = null;

  function escComb(valor) {
    if (typeof escaparHtml === 'function') return escaparHtml(valor);
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function mostrarMensajeComb(texto, tipo = 'ok') {
    const el = document.getElementById('comb-mensaje');
    if (!el) return;
    el.classList.remove(
      'hidden',
      'text-red-300',
      'bg-red-950/60',
      'border-red-800',
      'text-emerald-300',
      'bg-emerald-950/60',
      'border-emerald-800',
      'text-amber-200',
      'bg-amber-950/60',
      'border-amber-700'
    );
    el.classList.add('border');
    if (tipo === 'error') {
      el.classList.add('text-red-300', 'bg-red-950/60', 'border-red-800');
    } else if (tipo === 'warn') {
      el.classList.add('text-amber-200', 'bg-amber-950/60', 'border-amber-700');
    } else {
      el.classList.add('text-emerald-300', 'bg-emerald-950/60', 'border-emerald-800');
    }
    el.textContent = texto;
  }

  function formatearPesosComb(val) {
    const num = Math.round(Number(val || 0));
    return `$${Math.abs(num).toLocaleString('es-CL')}`;
  }

  function rutCoincideComb(rutA, rutB) {
    const a = limpiarRutBase(rutA || '');
    const b = limpiarRutBase(rutB || '');
    return Boolean(a && b && a === b);
  }

  function obtenerFechaRegistro(c) {
    return String(c?.fecha || c?.fecha_carga || '').trim();
  }

  function obtenerMontoRegistro(c) {
    return Number(c?.valor ?? c?.monto_total ?? c?.monto ?? 0);
  }

  function obtenerKmRegistro(c) {
    return Number(c?.km ?? c?.kilometraje ?? 0);
  }

  function obtenerServicentroNombre(c) {
    return String(c?.nombre_servicentro || c?.servicentro_nombre || c?.servicentro || '').trim();
  }

  function obtenerDocumentoRegistro(c) {
    return String(c?.documento || c?.numero_documento || '').trim();
  }

  function actualizarReferenciaKm(patenteRaw) {
    const refEl = document.getElementById('comb-km-ref');
    if (!refEl) return;
    const pat = normalizarPatenteChilena(patenteRaw);
    if (!pat) {
      refEl.textContent = 'Último KM registrado: —';
      return;
    }

    const cargasPat = cargasCache
      .filter((c) => normalizarPatenteChilena(c.patente) === pat)
      .map(obtenerKmRegistro)
      .filter((n) => Number.isFinite(n) && n > 0);

    const vehObj = vehiculosCache.find((v) => normalizarPatenteChilena(v.patente) === pat);
    const kmVeh = Number(vehObj?.odometro_actual ?? vehObj?.kilometraje_actual ?? vehObj?.kilometraje ?? vehObj?.km ?? 0);

    const maxKm = Math.max(0, ...cargasPat, Number.isFinite(kmVeh) ? kmVeh : 0);
    refEl.textContent = maxKm > 0
      ? `Último KM registrado (${pat}): ${maxKm.toLocaleString('es-CL')} km`
      : `Último KM registrado (${pat}): —`;
  }

  function renderCargasRecientes() {
    const subEl = document.getElementById('comb-subtitulo-recientes');
    const listEl = document.getElementById('comb-lista-recientes');

    if (subEl) {
      subEl.textContent = 'Últimas 4 cargas registradas en sistema';
    }

    if (!listEl) return;

    const ultimas = cargasCache.slice(0, 4);

    if (!ultimas.length) {
      listEl.innerHTML = 'Sin cargas registradas aún en Supabase.';
      return;
    }

    listEl.innerHTML = ultimas.map((c, idx) => {
      const pat = normalizarPatenteChilena(c.patente);
      const fecha = obtenerFechaRegistro(c) || '—';
      const litros = Number(c.litros || 0);
      const monto = obtenerMontoRegistro(c);
      const km = obtenerKmRegistro(c);
      const sc = obtenerServicentroNombre(c);
      const doc = obtenerDocumentoRegistro(c);
      const obra = c.codigo_proyecto ? ` · ${c.codigo_proyecto}` : '';
      const obs = String(c.observacion || '').trim();
      const etiquetaReciente = idx === 0
        ? '<span class="ml-1.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-icps-green/20 text-icps-green">Última</span>'
        : '';

      return `
        <div class="p-3 rounded-xl bg-gray-900/90 border ${idx === 0 ? 'border-icps-green/50' : 'border-gray-800'} flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold text-white truncate">
              <span class="font-mono text-icps-cyan">${escComb(pat || '—')}</span> · ${escComb(c.tipo_combustible || 'Combustible')}${escComb(obra)}${etiquetaReciente}
            </div>
            <div class="text-[11px] text-gray-300 font-mono truncate mt-0.5">
              ${escComb(fecha)} · ${litros.toLocaleString('es-CL', { maximumFractionDigits: 2 })} L · ${km > 0 ? `${km.toLocaleString('es-CL')} km` : 'KM —'}
            </div>
            <div class="text-[10px] text-gray-400 truncate mt-0.5">
              ${sc ? escComb(sc) : 'Servicentro s/i'}${doc ? ` · Doc: ${escComb(doc)}` : ''}${obs ? ` · ${escComb(obs)}` : ''}
            </div>
          </div>
          <span class="font-mono font-bold text-icps-green shrink-0">${formatearPesosComb(monto)}</span>
        </div>
      `;
    }).join('');
  }

  async function cargarDatosCombustible() {
    const fechaEl = document.getElementById('comb-fecha');
    if (fechaEl && !fechaEl.value) {
      fechaEl.value = obtenerFechaHoraChile().isoDate;
    }

    if (!db) {
      mostrarMensajeComb('No hay conexión con Supabase en este módulo.', 'error');
      renderCargasRecientes();
      return;
    }

    const [proyRes, vehRes, scRes, cargasRes, cajasRes] = await Promise.all([
      db.from('proyectos').select('*'),
      db.from('vehiculos').select('*'),
      db.from('servicentros_combustible').select('*'),
      db.from('cargas_combustible').select('*'),
      db.from('caja_chica').select('*')
    ]);

    if (proyRes.error) mostrarMensajeComb(`Error leyendo obras: ${proyRes.error.message}`, 'error');
    if (vehRes.error) mostrarMensajeComb(`Error leyendo vehículos: ${vehRes.error.message}`, 'error');
    if (scRes.error) mostrarMensajeComb(`Error leyendo servicentros: ${scRes.error.message}`, 'error');
    if (cargasRes.error) mostrarMensajeComb(`Error leyendo cargas: ${cargasRes.error.message}`, 'error');

    proyectosCache = Array.isArray(proyRes.data) ? proyRes.data : [];
    vehiculosCache = Array.isArray(vehRes.data) ? vehRes.data : [];
    servicentrosCache = Array.isArray(scRes.data) ? scRes.data : [];

    cargasCache = Array.isArray(cargasRes.data)
      ? [...cargasRes.data].sort((a, b) => {
          const fCmp = obtenerFechaRegistro(b).localeCompare(obtenerFechaRegistro(a));
          if (fCmp !== 0) return fCmp;
          const idCmp = String(b.id || '').localeCompare(String(a.id || ''));
          if (idCmp !== 0) return idCmp;
          return obtenerKmRegistro(b) - obtenerKmRegistro(a);
        })
      : [];

    const cajasLista = Array.isArray(cajasRes.data) ? cajasRes.data : [];
    const cajasUsuario = cajasLista.filter((c) => rutCoincideComb(c.responsable_rut || c.rut, sesion.rut));
    cajaVigenteUsuario =
      cajasUsuario.find((c) => String(c.estado || '').toLowerCase() === 'vigente') ||
      cajasUsuario[0] ||
      null;

    const selProy = document.getElementById('comb-proyecto');
    if (selProy) {
      selProy.innerHTML =
        '<option value="">Selecciona obra / proyecto...</option>' +
        proyectosCache.map((p) => {
          const cod = String(p.codigo_proyecto || p.codigo || '').trim();
          const nom = String(p.nombre_proyecto || p.nombre || '').trim();
          const val = cod || String(p.id || '');
          return `<option value="${escComb(val)}">${cod ? `${escComb(cod)} — ` : ''}${escComb(nom)}</option>`;
        }).join('');
    }

    const selVeh = document.getElementById('comb-vehiculo-select');
    if (selVeh) {
      selVeh.innerHTML =
        '<option value="">— Patente externa —</option>' +
        vehiculosCache
          .filter((v) => normalizarPatenteChilena(v.patente))
          .map((v) => {
            const pat = normalizarPatenteChilena(v.patente);
            const desc = [v.tipo_vehiculo, v.marca, v.modelo].filter(Boolean).join(' ');
            return `<option value="${escComb(pat)}">${escComb(pat)}${desc ? ` · ${escComb(desc)}` : ''}</option>`;
          }).join('');
    }

    renderCargasRecientes();
    actualizarReferenciaKm(document.getElementById('comb-patente')?.value || '');
  }

  const inputPat = document.getElementById('comb-patente');
  aplicarMascaraPatente(inputPat);

  inputPat?.addEventListener('input', () => {
    actualizarReferenciaKm(inputPat.value);
  });

  document.getElementById('comb-vehiculo-select')?.addEventListener('change', (e) => {
    const pat = normalizarPatenteChilena(e.target.value);
    if (inputPat && pat) {
      inputPat.value = pat;
      actualizarReferenciaKm(pat);
    }
  });

  vincularBuscadorPatente({
    inputPatenteId: 'comb-patente',
    contenedorSugerenciasId: 'comb-pat-sugerencias',
    obtenerVehiculos: () => vehiculosCache,
    onSeleccionar: (veh) => {
      const selVeh = document.getElementById('comb-vehiculo-select');
      if (selVeh && Array.from(selVeh.options).some((o) => o.value === veh.patente)) {
        selVeh.value = veh.patente;
      }
      actualizarReferenciaKm(veh.patente);
    }
  });

  vincularBuscadorRutNombre({
    inputRutId: 'comb-sc-rut',
    inputNombreId: 'comb-sc-nombre',
    contenedorSugerenciasId: 'comb-sc-sugerencias',
    obtenerLista: () => servicentrosCache.map((s) => ({
      rut: s.rut || s.rut_servicentro || '',
      nombre: s.nombre || s.razon_social || s.nombre_servicentro || '',
      extra: s.direccion || s.comuna || ''
    }))
  });

  document.getElementById('form-combustible-movil')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!db) {
      mostrarMensajeComb('No hay conexión con Supabase para guardar la carga.', 'error');
      return;
    }

    const codigoProyecto = (document.getElementById('comb-proyecto')?.value || '').trim();
    const patente = normalizarPatenteChilena(inputPat?.value || '');
    const scRutRaw = (document.getElementById('comb-sc-rut')?.value || '').trim();
    const scRut = scRutRaw ? formatearRutChileno(scRutRaw) : '';
    const scNombre = (document.getElementById('comb-sc-nombre')?.value || '').trim();
    const tipoCombustible = document.getElementById('comb-tipo')?.value || 'Petroleo Diesel';
    const km = Math.round(Number(document.getElementById('comb-km')?.value));
    const litros = Number(document.getElementById('comb-litros')?.value);
    const monto = Math.round(Number(document.getElementById('comb-monto')?.value));
    const numBoleta = (document.getElementById('comb-boleta')?.value || '').trim();
    const fechaCarga = document.getElementById('comb-fecha')?.value || obtenerFechaHoraChile().isoDate;
    const pagadoCaja = Boolean(document.getElementById('comb-pagado-caja')?.checked);

    if (!codigoProyecto) {
      mostrarMensajeComb('Debes seleccionar una obra o proyecto.', 'error');
      return;
    }
    if (!esPatenteChilenaValida(patente)) {
      mostrarMensajeComb('La patente chilena debe tener 6 caracteres en mayúscula (ej: HKPL41).', 'error');
      return;
    }
    if (scRut && !validarRutChileno(scRut)) {
      mostrarMensajeComb('El RUT del servicentro no es válido.', 'error');
      return;
    }
    if (!Number.isFinite(km) || km < 0) {
      mostrarMensajeComb('Ingresa un kilometraje válido.', 'error');
      return;
    }
    if (!Number.isFinite(litros) || litros <= 0) {
      mostrarMensajeComb('Ingresa una cantidad de litros mayor a 0.', 'error');
      return;
    }
    if (!Number.isFinite(monto) || monto <= 0) {
      mostrarMensajeComb('Ingresa un monto total mayor a $0.', 'error');
      return;
    }
    if (pagadoCaja && !cajaVigenteUsuario) {
      mostrarMensajeComb('No tienes una Caja Chica vigente asignada para imputar este pago.', 'error');
      return;
    }

    const btn = document.getElementById('btn-guardar-combustible');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Guardando...';
    }

    const ahoraCL = obtenerFechaHoraChile();
    const cargaId = `comb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      id: cargaId,
      fecha: fechaCarga,
      patente,
      codigo_proyecto: codigoProyecto,
      rut_servicentro: scRut || null,
      nombre_servicentro: scNombre || null,
      tipo_combustible: tipoCombustible,
      litros: Number(litros.toFixed(2)),
      valor: monto,
      km,
      documento: numBoleta || null,
      observacion: `Móvil · ${sesion.nombre} (${sesion.rut}) · ${ahoraCL.timeHM}`
    };

    const { error } = await db.from('cargas_combustible').insert(payload);

    if (error) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Guardar Carga de Combustible';
      }
      mostrarMensajeComb(`Error al guardar carga en Supabase: ${error.message}`, 'error');
      return;
    }

    if (pagadoCaja && cajaVigenteUsuario) {
      const { error: errRend } = await db.from('rendiciones_caja_chica').insert({
        caja_id: String(cajaVigenteUsuario.id),
        codigo_proyecto: codigoProyecto,
        responsable_nombre: sesion.nombre,
        fecha_boleta: fechaCarga,
        periodo_cierre: String(fechaCarga).slice(0, 7) || cajaVigenteUsuario.periodo_apertura || '2026-12',
        tipo_documento: 'Boleta Combustible',
        numero_documento: numBoleta || null,
        origen_combustible: true,
        combustible_ref: cargaId,
        detalle_gasto: `Combustible ${patente} (${litros} L · ${tipoCombustible})`,
        monto
      });
      if (errRend) {
        mostrarMensajeComb(`Carga guardada, pero hubo aviso al imputar Caja Chica: ${errRend.message}`, 'warn');
      }
    }

    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Guardar Carga de Combustible';
    }

    ['comb-litros', 'comb-monto', 'comb-boleta'].forEach((id) => {
      const campo = document.getElementById(id);
      if (campo) campo.value = '';
    });
    const chk = document.getElementById('comb-pagado-caja');
    if (chk) chk.checked = false;

    await cargarDatosCombustible();
    mostrarMensajeComb(`Carga de ${litros} L (${formatearPesosComb(monto)}) registrada para patente ${patente}.`, 'ok');
  });

  cargarDatosCombustible();
})();