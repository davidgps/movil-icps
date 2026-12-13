// ============================================================================
// MÓDULO MÓVIL: CAJAS CHICAS / RENDICIONES - ICPS SpA
// ============================================================================

(function () {
  const sesion = inicializarShellMovil({
    paginaActual: 'caja',
    permisoRequerido: 'movil_caja_chica',
    tituloModulo: 'Caja Chica'
  });

  if (!sesion) return;

  let cajaVigente = null;
  let rendicionesCache = [];
  let proyectosCache = [];

  function escHtml(valor) {
    if (typeof escaparHtml === 'function') return escaparHtml(valor);
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function mostrarMensajeCaja(texto, tipo = 'ok') {
    const el = document.getElementById('caja-mensaje');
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

  function formatearPesos(val) {
    const num = Math.round(Number(val || 0));
    const signo = num < 0 ? '-' : '';
    return `${signo}$${Math.abs(num).toLocaleString('es-CL')}`;
  }

  function rutCoincide(rutA, rutB) {
    const a = limpiarRutBase(rutA || '');
    const b = limpiarRutBase(rutB || '');
    return Boolean(a && b && a === b);
  }

  function obtenerMontoAsignadoCaja(caja) {
    if (!caja) return 0;
    const base = Number(caja.monto_asignado ?? caja.monto_inicial ?? 0);
    const reembolso = Number(caja.monto_reembolso_exceso ?? 0);
    return base + reembolso;
  }

  function actualizarResumenCaja() {
    const asignadoEl = document.getElementById('caja-saldo-asignado');
    const rendidoEl = document.getElementById('caja-saldo-rendido');
    const disponibleEl = document.getElementById('caja-saldo-disponible');
    const estadoEl = document.getElementById('caja-estado-fondo');

    const montoAsignado = obtenerMontoAsignadoCaja(cajaVigente);
    const totalRendido = rendicionesCache.reduce((acc, r) => acc + Number(r.monto || 0), 0);
    const disponible = montoAsignado - totalRendido;

    if (asignadoEl) asignadoEl.textContent = formatearPesos(montoAsignado);
    if (rendidoEl) rendidoEl.textContent = formatearPesos(totalRendido);
    if (disponibleEl) {
      disponibleEl.textContent = formatearPesos(disponible);
      disponibleEl.classList.toggle('text-red-400', disponible < 0);
      disponibleEl.classList.toggle('text-amber-300', disponible >= 0);
    }

    if (estadoEl) {
      if (!cajaVigente) {
        estadoEl.textContent = `Sin caja vigente asignada en Supabase para RUT ${formatearRutChileno(sesion.rut)}`;
      } else {
        const periodo = cajaVigente.periodo_apertura || cajaVigente.codigo || `Caja #${cajaVigente.id}`;
        const rutResponsable = cajaVigente.responsable_rut || cajaVigente.rut || sesion.rut;
        estadoEl.textContent = `Período ${periodo} · Resp. ${formatearRutChileno(rutResponsable)} · ${cajaVigente.estado || 'Vigente'}`;
      }
    }

    const listaEl = document.getElementById('caja-lista-rendiciones');
    if (listaEl) {
      if (!rendicionesCache.length) {
        listaEl.innerHTML = 'Sin rendiciones registradas en Supabase para este fondo.';
      } else {
        listaEl.innerHTML = rendicionesCache.slice(0, 15).map((r) => {
          const obraLabel = r.codigo_proyecto ? ` · Obra ${r.codigo_proyecto}` : '';
          return `
            <div class="p-2.5 rounded-xl bg-gray-900/90 border border-gray-800 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-white truncate">${escHtml(r.detalle_gasto || 'Rendición')}</div>
                <div class="text-[11px] text-gray-400 font-mono truncate">
                  Boleta: ${escHtml(r.fecha_boleta || '—')} · ${escHtml(r.tipo_documento || 'Doc')}${r.numero_documento ? ` #${escHtml(r.numero_documento)}` : ''}${escHtml(obraLabel)}
                </div>
              </div>
              <span class="font-mono font-bold text-amber-300 shrink-0">${formatearPesos(r.monto)}</span>
            </div>
          `;
        }).join('');
      }
    }
  }

  async function cargarCajaYProyectos() {
    const fechaBoletaEl = document.getElementById('caja-fecha-boleta');
    if (fechaBoletaEl && !fechaBoletaEl.value) {
      fechaBoletaEl.value = obtenerFechaHoraChile().isoDate;
    }

    if (!db) {
      mostrarMensajeCaja('No hay conexión con Supabase en el módulo móvil.', 'error');
      actualizarResumenCaja();
      return;
    }

    const { data: proyData, error: errProy } = await db
      .from('proyectos')
      .select('*')
      .order('codigo_proyecto', { ascending: true });

    if (errProy) {
      mostrarMensajeCaja(`Error al leer obras desde Supabase: ${errProy.message}`, 'error');
    }

    proyectosCache = Array.isArray(proyData) ? proyData : [];
    const selProy = document.getElementById('caja-proyecto');
    if (selProy) {
      selProy.innerHTML =
        '<option value="">Selecciona obra / proyecto...</option>' +
        proyectosCache.map((p) => {
          const cod = p.codigo_proyecto || p.codigo || '';
          const nom = p.nombre_proyecto || p.nombre || '';
          const val = cod || p.id;
          return `<option value="${escHtml(val)}">${cod ? `${escHtml(cod)} — ` : ''}${escHtml(nom)}</option>`;
        }).join('');
    }

    const { data: cajasDb, error: errCajas } = await db.from('caja_chica').select('*');
    if (errCajas) {
      mostrarMensajeCaja(`Error al leer cajas chicas desde Supabase: ${errCajas.message}`, 'error');
      cajaVigente = null;
      rendicionesCache = [];
      actualizarResumenCaja();
      return;
    }

    const listaCajas = (Array.isArray(cajasDb) ? cajasDb : []).filter((c) =>
      rutCoincide(c.responsable_rut || c.rut, sesion.rut)
    );

    cajaVigente =
      listaCajas.find((c) => String(c.estado || '').toLowerCase() === 'vigente') ||
      listaCajas[0] ||
      null;

    let listaRend = [];
    if (cajaVigente) {
      const { data: rendDb, error: errRend } = await db
        .from('rendiciones_caja_chica')
        .select('*')
        .eq('caja_id', cajaVigente.id);

      if (errRend) {
        mostrarMensajeCaja(`Error al leer rendiciones desde Supabase: ${errRend.message}`, 'error');
      } else {
        listaRend = Array.isArray(rendDb) ? rendDb : [];
      }
    }

    rendicionesCache = listaRend.sort((a, b) =>
      String(b.fecha_boleta || '').localeCompare(String(a.fecha_boleta || ''))
    );
    actualizarResumenCaja();
  }

  document.getElementById('form-caja-chica-movil')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!db) {
      mostrarMensajeCaja('No hay conexión con Supabase para guardar la rendición.', 'error');
      return;
    }

    if (!cajaVigente) {
      mostrarMensajeCaja('No tienes una Caja Chica vigente asignada en Supabase. Solicítala en Administración/Escritorio.', 'error');
      return;
    }

    const btn = document.getElementById('btn-guardar-rendicion');
    const codigoProyecto = (document.getElementById('caja-proyecto')?.value || '').trim();
    const fechaBoleta = document.getElementById('caja-fecha-boleta')?.value || obtenerFechaHoraChile().isoDate;
    const tipoDoc = document.getElementById('caja-tipo-doc')?.value || 'Boleta';
    const numDoc = (document.getElementById('caja-num-doc')?.value || '').trim();
    const monto = Math.round(Number(document.getElementById('caja-monto')?.value));
    const detalle = (document.getElementById('caja-detalle')?.value || '').trim();

    if (!codigoProyecto) {
      mostrarMensajeCaja('Debes seleccionar la obra o proyecto a imputar.', 'error');
      return;
    }
    if (!detalle) {
      mostrarMensajeCaja('Ingresa el detalle del gasto o compra.', 'error');
      return;
    }
    if (!Number.isFinite(monto) || monto <= 0) {
      mostrarMensajeCaja('Ingresa un monto válido mayor a $0.', 'error');
      return;
    }

    const montoAsignado = obtenerMontoAsignadoCaja(cajaVigente);
    const totalRendido = rendicionesCache.reduce((acc, r) => acc + Number(r.monto || 0), 0);
    const saldoActual = montoAsignado - totalRendido;

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Guardando...';
    }

    const payload = {
      caja_id: cajaVigente.id,
      codigo_proyecto: codigoProyecto,
      fecha_boleta: fechaBoleta,
      periodo_cierre: String(fechaBoleta).slice(0, 7) || cajaVigente.periodo_apertura || '2026-12',
      tipo_documento: tipoDoc,
      numero_documento: numDoc || null,
      origen_combustible: false,
      combustible_ref: null,
      detalle_gasto: detalle,
      monto
    };

    const { data: insertada, error } = await db
      .from('rendiciones_caja_chica')
      .insert(payload)
      .select()
      .single();

    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Registrar Boleta / Rendición';
    }

    if (error) {
      mostrarMensajeCaja(`Error al guardar rendición en Supabase: ${error.message}`, 'error');
      return;
    }

    rendicionesCache.unshift(insertada || payload);
    actualizarResumenCaja();

    const monEl = document.getElementById('caja-monto');
    const numEl = document.getElementById('caja-num-doc');
    const detEl = document.getElementById('caja-detalle');
    if (monEl) monEl.value = '';
    if (numEl) numEl.value = '';
    if (detEl) detEl.value = '';

    if (monto > saldoActual) {
      mostrarMensajeCaja(`Rendición guardada en Supabase por ${formatearPesos(monto)} (supera el saldo disponible previo de ${formatearPesos(saldoActual)}).`, 'warn');
    } else {
      mostrarMensajeCaja(`Rendición guardada en Supabase por ${formatearPesos(monto)} con fecha de boleta ${fechaBoleta}.`, 'ok');
    }
  });

  cargarCajaYProyectos();
})();
```[cite: 6]

Pruébalo con ese movimiento de `$15.000` (`#12151`, `almuerzo`)[cite: 9] y me cuentas si ya graba bien en Supabase o si aparece alguna otra columna distinta. ¡10-4!