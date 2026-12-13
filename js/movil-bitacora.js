// ============================================================================
// MÓDULO MÓVIL: BITÁCORA Y RUTA EN TERRENO - ICPS SpA
// ============================================================================

(function () {
  const sesion = inicializarShellMovil({
    paginaActual: 'bitacora',
    permisoRequerido: 'movil_bitacora',
    tituloModulo: 'Bitácora y Ruta'
  });

  if (!sesion) return;

  const OPCIONES_INICIALES_FALLBACK = [
    { value: 'Salida / Inicio Traslado', label: 'Salida / Inicio Traslado' },
    { value: 'Inicio / Asistencia', label: 'Inicio / Asistencia' }
  ];

  const OPCIONES_JORNADA_ABIERTA = [
    { value: 'Punto de Trabajo', label: 'Punto de Trabajo' },
    { value: 'Cierre', label: 'Cierre / Finalizar' }
  ];

  let proyectosCache = [];
  let vehiculosCache = [];
  let trabajadoresCache = [];
  let cuadrillaSeleccionada = [];
  let puntosJornada = [];
  let bitacoraIdActiva = null;
  let fechaBitacoraActiva = null;
  let bitacoraPendienteAdmin = null;
  let coordsActuales = { lat: null, lng: null, accuracy: null };
  let opcionesInicialesCapturadas = null;

  function escBitMovil(valor) {
    if (typeof escaparHtml === 'function') return escaparHtml(valor);
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parsearArregloSeguro(val) {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string' && val.trim()) {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }
    return [];
  }

  function normalizarFechaIso(fechaRaw) {
    const s = String(fechaRaw || '').trim();
    const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : s.slice(0, 10);
  }

  function obtenerCodigoProyMovil(p) {
    return String(
      p?.codigo_proyecto || p?.codigo || p?.cod_proyecto || p?.id_proyecto || p?.id || ''
    ).trim().toUpperCase();
  }

  function obtenerNombreProyMovil(p) {
    return String(
      p?.nombre_proyecto || p?.nombre || p?.titulo || p?.descripcion || p?.obra || ''
    ).trim();
  }

  function esTipoPuntoTrabajo(tipo) {
    const t = String(tipo || '').trim().toLowerCase();
    return (
      t === 'punto de trabajo' ||
      t === 'punto trabajo' ||
      /^punto de trabajo(\s+#?\d+)?$/i.test(t) ||
      /^punto trabajo(\s+#?\d+)?$/i.test(t)
    );
  }

  function formatearTipoMarcaMovil(tipoHito, puntosPrevios) {
    if (esTipoPuntoTrabajo(tipoHito)) {
      const nro = parsearArregloSeguro(puntosPrevios).filter((p) => esTipoPuntoTrabajo(p?.tipo)).length + 1;
      return `Punto de Trabajo #${nro}`;
    }
    const limp = String(tipoHito || 'Punto de Trabajo').trim();
    if (limp.toLowerCase().includes('cierre') || limp.toLowerCase().includes('finaliz')) {
      return 'Cierre';
    }
    return limp;
  }

  function capturarOpcionesInicialesSelect() {
    if (opcionesInicialesCapturadas) return opcionesInicialesCapturadas;
    const sel = document.getElementById('bit-tipo-hito');
    if (!sel || !sel.options.length) {
      opcionesInicialesCapturadas = [...OPCIONES_INICIALES_FALLBACK];
      return opcionesInicialesCapturadas;
    }

    const filtradas = Array.from(sel.options)
      .map((opt) => ({
        value: String(opt.value || '').trim(),
        label: String(opt.textContent || opt.value || '').trim()
      }))
      .filter((o) => {
        const low = `${o.value} ${o.label}`.toLowerCase();
        return o.value && !low.includes('llegada') && !low.includes('cambio de obra');
      });

    opcionesInicialesCapturadas = filtradas.length ? filtradas : [...OPCIONES_INICIALES_FALLBACK];
    return opcionesInicialesCapturadas;
  }

  function sincronizarSelectorTipoMarca() {
    const sel = document.getElementById('bit-tipo-hito');
    if (!sel) return;

    const iniciales = capturarOpcionesInicialesSelect();
    const tieneBitacoraAbierta = Boolean(bitacoraIdActiva) || puntosJornada.length > 0;

    if (tieneBitacoraAbierta) {
      sel.innerHTML = OPCIONES_JORNADA_ABIERTA.map(
        (o) => `<option value="${escBitMovil(o.value)}">${escBitMovil(o.label)}</option>`
      ).join('');
      sel.value = 'Punto de Trabajo';
      if (sel.selectedIndex < 0 && sel.options.length > 0) {
        sel.selectedIndex = 0;
      }
    } else {
      sel.innerHTML = iniciales.map(
        (o) => `<option value="${escBitMovil(o.value)}">${escBitMovil(o.label)}</option>`
      ).join('');
      if (sel.options.length > 0 && sel.selectedIndex < 0) {
        sel.selectedIndex = 0;
      }
    }
  }

  function mostrarMensajeBit(texto, tipo = 'ok') {
    const el = document.getElementById('bit-mensaje');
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

  function bloquearCamposGps(latTexto = 'Sin GPS', lngTexto = 'Sin GPS') {
    const latEl = document.getElementById('bit-lat');
    const lngEl = document.getElementById('bit-lng');
    const mapEl = document.getElementById('bit-maps-link');
    if (latEl) {
      latEl.readOnly = true;
      latEl.disabled = true;
      latEl.value = latTexto;
    }
    if (lngEl) {
      lngEl.readOnly = true;
      lngEl.disabled = true;
      lngEl.value = lngTexto;
    }
    if (mapEl) {
      mapEl.classList.add('hidden');
      mapEl.removeAttribute('href');
    }
  }

  function capturarGps() {
    const latEl = document.getElementById('bit-lat');
    const lngEl = document.getElementById('bit-lng');
    const precEl = document.getElementById('bit-gps-precision');
    const mapEl = document.getElementById('bit-maps-link');

    coordsActuales = { lat: null, lng: null, accuracy: null };
    bloquearCamposGps('Capturando GPS...', 'Capturando GPS...');

    if (!navigator.geolocation) {
      bloquearCamposGps('No disponible', 'No disponible');
      if (precEl) precEl.textContent = 'GPS no soportado (puedes guardar igual sin coordenadas)';
      return;
    }

    if (precEl) precEl.textContent = 'Solicitando ubicación GPS...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos?.coords?.latitude);
        const lng = Number(pos?.coords?.longitude);
        const acc = Math.round(Number(pos?.coords?.accuracy || 0));

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          coordsActuales = { lat: null, lng: null, accuracy: null };
          bloquearCamposGps('Sin señal válida', 'Sin señal válida');
          if (precEl) precEl.textContent = 'Sin coordenada válida (puedes guardar igual sin GPS)';
          return;
        }

        coordsActuales = {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          accuracy: acc
        };

        bloquearCamposGps(String(coordsActuales.lat), String(coordsActuales.lng));
        if (latEl) latEl.value = String(coordsActuales.lat);
        if (lngEl) lngEl.value = String(coordsActuales.lng);
        if (precEl) precEl.textContent = `GPS fijado · Precisión: ±${coordsActuales.accuracy} m`;
        if (mapEl) {
          mapEl.href = `https://www.google.com/maps?q=${coordsActuales.lat},${coordsActuales.lng}`;
          mapEl.classList.remove('hidden');
        }
      },
      (err) => {
        coordsActuales = { lat: null, lng: null, accuracy: null };
        if (err && err.code === 1) {
          bloquearCamposGps('No autorizado', 'No autorizado');
          if (precEl) precEl.textContent = 'GPS no autorizado: se guardará sin coordenadas (o habilita y toca "Actualizar GPS")';
        } else {
          bloquearCamposGps('Sin señal GPS', 'Sin señal GPS');
          if (precEl) precEl.textContent = 'Sin señal GPS: se guardará sin coordenadas';
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function renderCuadrillaChips() {
    const cont = document.getElementById('bit-cuadrilla-chips');
    if (!cont) return;
    if (!cuadrillaSeleccionada.length) {
      cont.innerHTML = '<span class="text-[11px] text-gray-500">Solo el usuario en sesión (puedes agregar más integrantes).</span>';
      return;
    }
    cont.innerHTML = cuadrillaSeleccionada.map((m, idx) => `
      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-800 border border-gray-700 text-[11px] text-white">
        <span>${escBitMovil(m.nombre || m.rut)}${m.rut ? ` (${escBitMovil(formatearRutChileno(m.rut))})` : ''}</span>
        <button type="button" data-del="${idx}" class="text-red-400 font-bold hover:text-red-300">×</button>
      </span>
    `).join('');

    cont.querySelectorAll('button[data-del]').forEach((b) => {
      b.addEventListener('click', () => {
        cuadrillaSeleccionada.splice(Number(b.getAttribute('data-del')), 1);
        renderCuadrillaChips();
      });
    });
  }

  function agregarIntegranteCuadrilla(persona) {
    if (!persona) return;
    const rutLimpio = persona.rut ? limpiarRutBase(persona.rut) : '';
    const nombreLimpio = String(persona.nombre || '').trim();
    if (!rutLimpio && !nombreLimpio) return;

    const yaExiste = cuadrillaSeleccionada.some((x) => {
      const xRut = x.rut ? limpiarRutBase(x.rut) : '';
      const xNom = String(x.nombre || '').trim().toLowerCase();
      return (rutLimpio && xRut === rutLimpio) || (nombreLimpio && xNom === nombreLimpio.toLowerCase());
    });
    if (yaExiste) return;

    cuadrillaSeleccionada.push({
      rut: rutLimpio ? formatearRutChileno(rutLimpio) : '',
      nombre: nombreLimpio || formatearRutChileno(rutLimpio)
    });
    renderCuadrillaChips();

    const inpRut = document.getElementById('bit-cuadrilla-rut');
    const inpNom = document.getElementById('bit-cuadrilla-nombre');
    if (inpRut) inpRut.value = '';
    if (inpNom) inpNom.value = '';
    document.getElementById('bit-sugerencias-cuadrilla')?.classList.add('hidden');
  }

  function calcularHorasDesdePuntos(puntos) {
    const lista = parsearArregloSeguro(puntos);
    if (lista.length < 2) return 0;
    const aMin = (hhmm) => {
      const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/);
      if (!m) return null;
      const h = Number(m[1]);
      const min = Number(m[2]);
      if (Number.isNaN(h) || Number.isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
      return h * 60 + min;
    };
    let totalMin = 0;
    for (let i = 1; i < lista.length; i += 1) {
      const mPrev = aMin(lista[i - 1].hora);
      const mCurr = aMin(lista[i].hora);
      if (mPrev !== null && mCurr !== null) {
        let diff = mCurr - mPrev;
        if (diff < 0) diff += 24 * 60;
        totalMin += diff;
      }
    }
    return Number((totalMin / 60).toFixed(2));
  }

  function renderPuntosJornada() {
    const lista = document.getElementById('bit-lista-puntos');
    const cnt = document.getElementById('bit-contador-puntos');
    const horasEl = document.getElementById('bit-horas-calculadas');
    if (cnt) cnt.textContent = `${puntosJornada.length} marcas`;
    if (horasEl) horasEl.textContent = `${calcularHorasDesdePuntos(puntosJornada).toFixed(2)} h`;

    if (!lista) return;
    if (!puntosJornada.length) {
      lista.innerHTML = 'Sin marcas registradas aún.';
      return;
    }

    lista.innerHTML = puntosJornada.map((p, i) => {
      const latNum = Number(p?.latitud);
      const lngNum = Number(p?.longitud);
      const tieneGps =
        p?.latitud !== null &&
        p?.latitud !== undefined &&
        String(p?.latitud).trim() !== '' &&
        p?.longitud !== null &&
        p?.longitud !== undefined &&
        String(p?.longitud).trim() !== '' &&
        Number.isFinite(latNum) &&
        Number.isFinite(lngNum);

      return `
        <div class="p-2.5 rounded-xl bg-gray-900/90 border border-gray-800 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold text-white truncate">#${i + 1} · ${escBitMovil(p?.tipo || 'Marca')} · <span class="font-mono text-icps-cyan">${escBitMovil(p?.hora || '--:--')}</span></div>
            <div class="text-[11px] text-gray-400 truncate">${escBitMovil(p?.lugar || 'Terreno')}${p?.actividad ? ` — ${escBitMovil(p.actividad)}` : ''}</div>
            <div class="text-[10px] font-mono ${tieneGps ? 'text-gray-500' : 'text-amber-400/80'}">
              ${tieneGps ? `GPS: ${escBitMovil(latNum.toFixed(6))}, ${escBitMovil(lngNum.toFixed(6))}` : 'GPS: Sin coordenadas'}
            </div>
          </div>
          ${tieneGps ? `
            <a href="https://www.google.com/maps?q=${latNum},${lngNum}" target="_blank" rel="noopener"
              class="px-2.5 py-1 rounded-lg bg-icps-cyan/15 text-icps-cyan text-[11px] font-bold shrink-0">Mapa</a>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  function esBitacoraConcluidaAdmin(bit) {
    if (!bit) return true;
    const estado = String(bit.estado_jornada || '').trim().toLowerCase();
    if (estado === 'cerrada') return true;
    const hito = String(bit.tipo_hito || bit.ultimo_estado || '').trim().toLowerCase();
    if (hito.includes('cierre') || hito.includes('término') || hito.includes('termino')) {
      return true;
    }
    const pts = parsearArregloSeguro(bit.puntos_json);
    const ultimoPt = pts.length ? pts[pts.length - 1] : null;
    const tipoUltimoPt = String(ultimoPt?.tipo || '').trim().toLowerCase();
    return tipoUltimoPt.includes('cierre') || tipoUltimoPt.includes('término') || tipoUltimoPt.includes('termino');
  }

  function yaFueLiberadaParaNuevaJornada(bit) {
    if (!bit) return false;
    if (String(bit.ultimo_estado || '').toLowerCase().includes('liberada')) return true;
    const pts = parsearArregloSeguro(bit.puntos_json);
    return pts.some((p) => String(p?.tipo || '').toLowerCase().includes('liberada'));
  }

  function mostrarAvisoPendienteAnterior(bit) {
    bitacoraPendienteAdmin = bit;
    const boxAviso = document.getElementById('bit-aviso-pendiente');
    const detEl = document.getElementById('bit-detalle-pendiente');
    const estEl = document.getElementById('bit-estado-texto');
    const titPts = document.getElementById('bit-titulo-puntos');

    const fechaBit = normalizarFechaIso(bit.fecha) || '—';
    const codProy = String(bit.codigo_proyecto || '').trim().toUpperCase();
    const proyObj = proyectosCache.find((p) => {
      const codP = obtenerCodigoProyMovil(p);
      return (codProy && codP === codProy) ||
        (bit.proyecto_id !== null && bit.proyecto_id !== undefined && String(p.id || '') === String(bit.proyecto_id));
    });
    const nomProy = obtenerNombreProyMovil(proyObj);
    const pat = normalizarPatenteChilena(bit.patente || '');
    const pts = parsearArregloSeguro(bit.puntos_json);
    const resumenPts = pts.length
      ? pts.map((p, idx) => `#${idx + 1} ${p.tipo || 'Marca'} (${p.hora || '--:--'}${p.lugar ? ` · ${p.lugar}` : ''})`).join(' → ')
      : (bit.ubicacion_texto || 'Sin puntos detallados');

    if (boxAviso) boxAviso.classList.remove('hidden');
    if (detEl) {
      detEl.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span>Estado: <span class="text-amber-300 font-bold">${escBitMovil(bit.estado_jornada || 'En Curso')} (Abierta)</span></span>
          <span>Fecha: <span class="text-white font-bold">${escBitMovil(fechaBit)}</span></span>
        </div>
        <div>Obra: <span class="text-white font-bold">${escBitMovil(codProy || bit.proyecto_id || '—')}</span>${nomProy ? ` · <span class="font-sans text-gray-300">${escBitMovil(nomProy)}</span>` : ''}</div>
        <div>Patente: <span class="text-icps-cyan font-bold">${escBitMovil(pat || '—')}</span> · Responsable: <span class="text-gray-200">${escBitMovil(bit.responsable_nombre || sesion.nombre)}</span></div>
        <div class="pt-1 border-t border-amber-900/60 text-[11px] font-sans text-amber-100/95">
          <strong>Puntos abiertos (${pts.length}):</strong> ${escBitMovil(resumenPts)}
        </div>
      `;
    }

    if (estEl) {
      estEl.textContent = `ABIERTA del ${fechaBit} · ${pts.length} marcas · Libera para nueva bitácora`;
    }
    if (titPts) {
      titPts.textContent = `Puntos de Bitácora Abierta (${fechaBit})`;
    }
  }

  function ocultarAvisoPendienteAnterior() {
    bitacoraPendienteAdmin = null;
    const boxAviso = document.getElementById('bit-aviso-pendiente');
    if (boxAviso) boxAviso.classList.add('hidden');
  }

  function limpiarCamposParaNuevaJornada(conservarVehiculoYCuadrilla = false) {
    bitacoraIdActiva = null;
    fechaBitacoraActiva = null;
    puntosJornada = [];
    if (!conservarVehiculoYCuadrilla) {
      cuadrillaSeleccionada = [];
      const selVeh = document.getElementById('bit-vehiculo-select');
      const patEl = document.getElementById('bit-patente');
      if (selVeh) selVeh.value = '';
      if (patEl) patEl.value = '';
    }
    const selProy = document.getElementById('bit-proyecto');
    const lugEl = document.getElementById('bit-lugar');
    const actEl = document.getElementById('bit-actividad');
    const titPts = document.getElementById('bit-titulo-puntos');
    if (selProy) selProy.value = '';
    if (lugEl) lugEl.value = '';
    if (actEl) actEl.value = '';
    if (titPts) titPts.textContent = 'Puntos Registrados Hoy (Hora Chile)';
    sincronizarSelectorTipoMarca();
    renderCuadrillaChips();
    renderPuntosJornada();
  }

  async function cargarCatalogosYBitacoraActiva() {
    if (!db) {
      mostrarMensajeBit('No hay conexión con el cliente de Supabase en el módulo móvil.', 'error');
      return;
    }

    const [proyRes, vehRes, trabRes, bitRes] = await Promise.all([
      db.from('proyectos').select('*'),
      db.from('vehiculos').select('*'),
      db.from('trabajadores').select('*'),
      db.from('bitacoras').select('*').order('fecha', { ascending: false }).limit(200)
    ]);

    if (proyRes.error) mostrarMensajeBit(`Error leyendo proyectos desde Supabase: ${proyRes.error.message}`, 'error');
    if (vehRes.error) mostrarMensajeBit(`Error leyendo vehículos desde Supabase: ${vehRes.error.message}`, 'error');
    if (trabRes.error) mostrarMensajeBit(`Error leyendo trabajadores desde Supabase: ${trabRes.error.message}`, 'error');
    if (bitRes.error) mostrarMensajeBit(`Error leyendo bitácoras desde Supabase: ${bitRes.error.message}`, 'error');

    proyectosCache = Array.isArray(proyRes.data)
      ? [...proyRes.data].sort((a, b) => obtenerCodigoProyMovil(a).localeCompare(obtenerCodigoProyMovil(b), 'es'))
      : [];
    vehiculosCache = Array.isArray(vehRes.data)
      ? vehRes.data.filter((v) => v && normalizarPatenteChilena(v.patente))
      : [];
    trabajadoresCache = Array.isArray(trabRes.data)
      ? trabRes.data
          .map((t) => ({
            ...t,
            rut: t.rut || t.run || '',
            nombre_completo: t.nombre_completo || t.nombre || '',
            cargo: t.cargo || ''
          }))
          .filter((t) => t.nombre_completo || t.rut)
      : [];

    const selProy = document.getElementById('bit-proyecto');
    if (selProy) {
      selProy.innerHTML = '<option value="">Selecciona obra / proyecto...</option>' + proyectosCache.map((p) => {
        const cod = obtenerCodigoProyMovil(p);
        const nom = obtenerNombreProyMovil(p);
        const val = cod || String(p.id || '');
        return `<option value="${escBitMovil(val)}" data-id="${escBitMovil(p.id || '')}" data-codigo="${escBitMovil(cod)}">${cod ? `${escBitMovil(cod)} — ` : ''}${escBitMovil(nom)}</option>`;
      }).join('');
    }

    const selVeh = document.getElementById('bit-vehiculo-select');
    if (selVeh) {
      selVeh.innerHTML = '<option value="">— Patente externa o manual —</option>' + vehiculosCache.map((v) => {
        const pat = normalizarPatenteChilena(v.patente);
        const desc = [v.tipo_vehiculo, v.marca, v.modelo].filter(Boolean).join(' ');
        return `<option value="${escBitMovil(pat)}">${escBitMovil(pat)}${desc ? ` · ${escBitMovil(desc)}` : ''}</option>`;
      }).join('');
    }

    const hoyChile = obtenerFechaHoraChile().isoDate;
    const rutSesionBase = limpiarRutBase(sesion.rut);
    const nombreSesionNorm = String(sesion.nombre || '').trim().toLowerCase();

    const todasBitacoras = Array.isArray(bitRes.data) ? bitRes.data : [];
    const misBitacoras = todasBitacoras.filter((b) => {
      const rutFila = limpiarRutBase(b.responsable_rut);
      if (rutSesionBase && rutFila) return rutFila === rutSesionBase;
      const nomFila = String(b.responsable_nombre || '').trim().toLowerCase();
      return Boolean(nombreSesionNorm && nomFila && nomFila === nombreSesionNorm);
    });

    const pendienteAtrasada = misBitacoras.find(
      (b) => !esBitacoraConcluidaAdmin(b) && !yaFueLiberadaParaNuevaJornada(b) && normalizarFechaIso(b.fecha) < hoyChile
    );
    const abiertaHoy = misBitacoras.find(
      (b) => !esBitacoraConcluidaAdmin(b) && normalizarFechaIso(b.fecha) === hoyChile
    );

    ocultarAvisoPendienteAnterior();
    bitacoraIdActiva = null;
    fechaBitacoraActiva = null;
    puntosJornada = [];
    cuadrillaSeleccionada = [];

    if (pendienteAtrasada) {
      mostrarAvisoPendienteAnterior(pendienteAtrasada);
      puntosJornada = parsearArregloSeguro(pendienteAtrasada.puntos_json);
      cuadrillaSeleccionada = parsearArregloSeguro(pendienteAtrasada.cuadrilla_json);

      if (selProy) {
        const codPend = String(pendienteAtrasada.codigo_proyecto || '').trim().toUpperCase();
        const optCod = Array.from(selProy.options).find((o) => o.value === codPend || o.getAttribute('data-codigo') === codPend);
        const optId = Array.from(selProy.options).find((o) => o.getAttribute('data-id') === String(pendienteAtrasada.proyecto_id || ''));
        if (optCod) selProy.value = optCod.value;
        else if (optId) selProy.value = optId.value;
      }

      if (pendienteAtrasada.patente) {
        const patNorm = normalizarPatenteChilena(pendienteAtrasada.patente);
        const inpPat = document.getElementById('bit-patente');
        if (inpPat) inpPat.value = patNorm;
        if (selVeh && Array.from(selVeh.options).some((o) => o.value === patNorm)) {
          selVeh.value = patNorm;
        }
      }
    } else if (abiertaHoy) {
      bitacoraIdActiva = abiertaHoy.id;
      fechaBitacoraActiva = normalizarFechaIso(abiertaHoy.fecha) || hoyChile;
      puntosJornada = parsearArregloSeguro(abiertaHoy.puntos_json);
      cuadrillaSeleccionada = parsearArregloSeguro(abiertaHoy.cuadrilla_json);

      if (selProy) {
        const codHoy = String(abiertaHoy.codigo_proyecto || '').trim().toUpperCase();
        const optCod = Array.from(selProy.options).find((o) => o.value === codHoy || o.getAttribute('data-codigo') === codHoy);
        const optId = Array.from(selProy.options).find((o) => o.getAttribute('data-id') === String(abiertaHoy.proyecto_id || ''));
        if (optCod) selProy.value = optCod.value;
        else if (optId) selProy.value = optId.value;
      }

      if (abiertaHoy.patente) {
        const patNorm = normalizarPatenteChilena(abiertaHoy.patente);
        const inpPat = document.getElementById('bit-patente');
        if (inpPat) inpPat.value = patNorm;
        if (selVeh && Array.from(selVeh.options).some((o) => o.value === patNorm)) {
          selVeh.value = patNorm;
        }
      }

      const estEl = document.getElementById('bit-estado-texto');
      if (estEl) estEl.textContent = `Jornada activa (${fechaBitacoraActiva}) · ${puntosJornada.length} marcas`;
    }

    sincronizarSelectorTipoMarca();
    renderCuadrillaChips();
    renderPuntosJornada();
  }

  document.getElementById('btn-liberar-bitacora-anterior')?.addEventListener('click', async () => {
    if (!db || !bitacoraPendienteAdmin) return;
    const btnLib = document.getElementById('btn-liberar-bitacora-anterior');
    const ahoraCL = obtenerFechaHoraChile();
    const ptsActuales = [...parsearArregloSeguro(bitacoraPendienteAdmin.puntos_json)];

    ptsActuales.push({
      tipo: 'Liberada para Nueva Jornada',
      hora: ahoraCL.timeHM,
      fecha_hora_cl: ahoraCL.fullCL,
      lugar: 'Corte operativo en móvil por salida de turno',
      actividad: 'Pendiente conclusión oficial por administrador en escritorio',
      latitud: Number.isFinite(coordsActuales.lat) ? coordsActuales.lat : null,
      longitud: Number.isFinite(coordsActuales.lng) ? coordsActuales.lng : null,
      precision_m: Number.isFinite(coordsActuales.accuracy) ? coordsActuales.accuracy : null,
      gps_autorizado: Number.isFinite(coordsActuales.lat) && Number.isFinite(coordsActuales.lng),
      registrado_por: sesion.nombre
    });

    if (btnLib) {
      btnLib.disabled = true;
      btnLib.textContent = 'Liberando para nueva bitácora...';
    }

    const horasRecalc = calcularHorasDesdePuntos(ptsActuales);
    const { error } = await db
      .from('bitacoras')
      .update({
        puntos_json: ptsActuales,
        horas_calculadas: horasRecalc,
        horas_imputadas: horasRecalc,
        ultimo_estado: 'Liberada (Pendiente Cierre Admin)',
        estado_jornada: 'En Curso',
        actualizado_en: new Date().toISOString()
      })
      .eq('id', bitacoraPendienteAdmin.id);

    if (btnLib) {
      btnLib.disabled = false;
      btnLib.textContent = 'Liberar y Abrir Nueva Bitácora (Queda Pendiente para Admin)';
    }

    if (error) {
      mostrarMensajeBit(`No se pudo liberar la bitácora anterior: ${error.message}`, 'error');
      return;
    }

    ocultarAvisoPendienteAnterior();
    limpiarCamposParaNuevaJornada(false);
    const estEl = document.getElementById('bit-estado-texto');
    if (estEl) estEl.textContent = `Lista para nueva bitácora (${ahoraCL.clDate})`;

    mostrarMensajeBit(
      'Bitácora anterior liberada para abrir una nueva (quedó pendiente de conclusión por administrador en escritorio). Ya puedes marcar tu salida.',
      'warn'
    );
  });

  const inputPatBit = document.getElementById('bit-patente');
  aplicarMascaraPatente(inputPatBit);

  document.getElementById('bit-vehiculo-select')?.addEventListener('change', (e) => {
    const pat = normalizarPatenteChilena(e.target.value);
    if (pat && inputPatBit) inputPatBit.value = pat;
  });

  if (inputPatBit && !document.getElementById('bit-sugerencias-patente')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'relative';
    inputPatBit.parentNode.insertBefore(wrapper, inputPatBit);
    wrapper.appendChild(inputPatBit);
    const boxPat = document.createElement('div');
    boxPat.id = 'bit-sugerencias-patente';
    boxPat.className = 'hidden absolute left-0 right-0 mt-1 rounded-2xl bg-gray-950 border border-icps-cyan/50 shadow-2xl max-h-44 overflow-y-auto z-30';
    wrapper.appendChild(boxPat);
  }

  vincularBuscadorPatente({
    inputPatenteId: 'bit-patente',
    contenedorSugerenciasId: 'bit-sugerencias-patente',
    obtenerVehiculos: () => vehiculosCache,
    onSeleccionar: (veh) => {
      const selVeh = document.getElementById('bit-vehiculo-select');
      if (selVeh && Array.from(selVeh.options).some((o) => o.value === veh.patente)) {
        selVeh.value = veh.patente;
      }
    }
  });

  vincularBuscadorRutNombre({
    inputRutId: 'bit-cuadrilla-rut',
    inputNombreId: 'bit-cuadrilla-nombre',
    contenedorSugerenciasId: 'bit-sugerencias-cuadrilla',
    obtenerLista: () => trabajadoresCache.map((t) => ({
      rut: t.rut,
      nombre: t.nombre_completo || t.nombre || '',
      extra: t.cargo || ''
    })),
    onSeleccionar: (sel) => agregarIntegranteCuadrilla(sel)
  });

  ['bit-cuadrilla-rut', 'bit-cuadrilla-nombre'].forEach((id) => {
    const inp = document.getElementById(id);
    if (!inp) return;
    inp.addEventListener('focus', () => {
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    inp.addEventListener('click', () => {
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const rutVal = (document.getElementById('bit-cuadrilla-rut')?.value || '').trim();
        const nomVal = (document.getElementById('bit-cuadrilla-nombre')?.value || '').trim();
        if (rutVal || nomVal) {
          e.preventDefault();
          const match = trabajadoresCache.find((t) => {
            const mRut = rutVal && limpiarRutBase(t.rut) === limpiarRutBase(rutVal);
            const mNom = nomVal && String(t.nombre_completo || t.nombre || '').trim().toLowerCase() === nomVal.toLowerCase();
            return mRut || mNom;
          });
          agregarIntegranteCuadrilla(
            match
              ? { rut: match.rut, nombre: match.nombre_completo || match.nombre || '' }
              : { rut: rutVal, nombre: nomVal }
          );
        }
      }
    });
  });

  document.getElementById('btn-refrescar-gps')?.addEventListener('click', capturarGps);

  document.getElementById('btn-registrar-hito')?.addEventListener('click', async () => {
    if (!db) {
      mostrarMensajeBit('No hay conexión con el cliente de Supabase para guardar la bitácora.', 'error');
      return;
    }

    const selProy = document.getElementById('bit-proyecto');
    const proyectoVal = selProy?.value || '';
    const optSeleccionada = selProy?.selectedOptions?.[0] || null;
    const codigoProyecto = String(optSeleccionada?.getAttribute('data-codigo') || proyectoVal || '').trim().toUpperCase();
    const proyectoIdAttr = optSeleccionada?.getAttribute('data-id') || proyectoVal;

    const patente = normalizarPatenteChilena(inputPatBit?.value || '');
    const tipoHitoRaw = document.getElementById('bit-tipo-hito')?.value || 'Punto de Trabajo';
    const lugar = (document.getElementById('bit-lugar')?.value || '').trim();
    const actividad = (document.getElementById('bit-actividad')?.value || '').trim();

    if (!proyectoVal) {
      mostrarMensajeBit('Debes seleccionar el código/nombre de obra.', 'error');
      return;
    }
    if (!esPatenteChilenaValida(patente)) {
      mostrarMensajeBit('La patente chilena debe tener 6 caracteres en mayúscula (ej: HKPL41).', 'error');
      return;
    }

    const tieneGps = Number.isFinite(coordsActuales.lat) && Number.isFinite(coordsActuales.lng);
    const ahoraCL = obtenerFechaHoraChile();
    const fechaRegistro = fechaBitacoraActiva || ahoraCL.isoDate;
    const tipoEtiqueta = formatearTipoMarcaMovil(tipoHitoRaw, puntosJornada);

    const nuevoPunto = {
      tipo: tipoEtiqueta,
      hora: ahoraCL.timeHM,
      fecha_hora_cl: ahoraCL.fullCL,
      lugar: lugar || 'Terreno',
      actividad,
      latitud: tieneGps ? coordsActuales.lat : null,
      longitud: tieneGps ? coordsActuales.lng : null,
      precision_m: tieneGps ? coordsActuales.accuracy : null,
      gps_autorizado: tieneGps,
      registrado_por: sesion.nombre
    };

    const puntosActualizados = [...puntosJornada, nuevoPunto];
    const horasTotales = calcularHorasDesdePuntos(puntosActualizados);
    const cuadrillaLista = cuadrillaSeleccionada.length
      ? cuadrillaSeleccionada
      : [{ rut: sesion.rut, nombre: sesion.nombre }];

    const primerPunto = puntosActualizados[0] || {};
    const esCierre = String(tipoHitoRaw || '').toLowerCase().includes('cierre') || String(tipoHitoRaw || '').toLowerCase().includes('finaliz');

    const payload = {
      fecha: fechaRegistro,
      hora_evento: ahoraCL.timeHM,
      tipo_hito: tipoEtiqueta,
      codigo_proyecto: codigoProyecto,
      proyecto_id: proyectoIdAttr ? String(proyectoIdAttr) : null,
      patente,
      responsable_rut: sesion.rut,
      responsable_nombre: sesion.nombre,
      cuadrilla_json: cuadrillaLista,
      puntos_json: puntosActualizados,
      cantidad_cuadrilla: cuadrillaLista.length,
      horas_calculadas: horasTotales,
      horas_imputadas: horasTotales,
      latitud: primerPunto.latitud ?? null,
      longitud: primerPunto.longitud ?? null,
      ubicacion_texto: puntosActualizados.map((p) => [p.hora, p.tipo, p.lugar].filter(Boolean).join(' ')).join(' | '),
      detalle_faena: actividad || null,
      ultimo_estado: tipoEtiqueta,
      estado_jornada: esCierre ? 'Cerrada' : 'En Curso',
      origen: 'Móvil',
      actualizado_en: new Date().toISOString()
    };

    const resp = bitacoraIdActiva
      ? await db.from('bitacoras').update(payload).eq('id', bitacoraIdActiva).select().single()
      : await db.from('bitacoras').insert({ id: `bit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, ...payload }).select().single();

    if (resp.error) {
      mostrarMensajeBit(`Error al guardar en Supabase: ${resp.error.message}`, 'error');
      return;
    }

    const actEl = document.getElementById('bit-actividad');
    if (actEl) actEl.value = '';
    const lugEl = document.getElementById('bit-lugar');
    if (lugEl) lugEl.value = '';

    if (esCierre) {
      limpiarCamposParaNuevaJornada(true);
      const estEl = document.getElementById('bit-estado-texto');
      if (estEl) {
        estEl.textContent = `Jornada cerrada (${ahoraCL.timeHM} CL) · Selecciona nueva obra para nuevo inicio`;
      }
      mostrarMensajeBit(
        `Bitácora cerrada a las ${ahoraCL.timeHM} (hora Chile). Ya puedes elegir otra obra y marcar un nuevo inicio.`,
        'ok'
      );
      return;
    }

    bitacoraIdActiva = resp.data?.id || bitacoraIdActiva;
    fechaBitacoraActiva = fechaRegistro;
    puntosJornada = puntosActualizados;
    sincronizarSelectorTipoMarca();
    renderPuntosJornada();

    const estEl = document.getElementById('bit-estado-texto');
    if (estEl) {
      estEl.textContent = `Última marca: ${tipoEtiqueta} (${ahoraCL.timeHM} CL)`;
    }

    if (tieneGps) {
      mostrarMensajeBit(`Marca "${tipoEtiqueta}" registrada con GPS a las ${ahoraCL.timeHM} (hora Chile).`, 'ok');
    } else {
      mostrarMensajeBit(`Marca "${tipoEtiqueta}" registrada sin coordenadas GPS a las ${ahoraCL.timeHM} (hora Chile).`, 'warn');
    }
  });

  capturarOpcionesInicialesSelect();
  sincronizarSelectorTipoMarca();
  bloquearCamposGps();
  capturarGps();
  cargarCatalogosYBitacoraActiva();
})();