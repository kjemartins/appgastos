// Pantallas e interacción de Mis Gastos.
import * as db from './db.js';
import { convertirCSV, validarRespaldo } from './importar.js';

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const vista = $('#vista');
const hoja = $('#hoja');
const fondoHoja = $('#fondo-hoja');

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const plata = (n) => pesos.format(n || 0);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const EMOJIS = ['🏠','💡','🔥','💧','📶','📱','🏛️','🐱','🐶','🚗','⛽','🏊','🏋️','📺','🎮','🛒','🍔','☕','💊','🏥','🎓','👕','✈️','🎁','💳','🧾','🔧','🧹','🚌','🍼','💼','🎵'];

const estado = {
  vista: 'inicio',
  mes: db.mesActual(),
  filtros: { mes: 'todos', grupo: 'todos', estado: 'todos', texto: '' },
  periodo: 6,
};

let datos = { grupos: [], categorias: [], gastos: [] };

async function cargar() {
  const [grupos, categorias, gastos] = await Promise.all([db.todos('grupos'), db.todos('categorias'), db.todos('gastos')]);
  grupos.sort((a, b) => a.orden - b.orden);
  categorias.sort((a, b) => a.orden - b.orden);
  datos = { grupos, categorias, gastos };
}

const categoria = (id) => datos.categorias.find(c => c.id === id) || { nombre: 'Sin categoría', icono: '❔', grupoId: '', color: '#8B949E' };
const grupo = (id) => datos.grupos.find(g => g.id === id) || { nombre: 'Otros', color: '#8B949E' };

function nombreMes(mes, conAnio = true) {
  const [a, m] = mes.split('-').map(Number);
  const txt = new Date(a, m - 1, 1).toLocaleDateString('es-AR', conAnio ? { month: 'long', year: 'numeric' } : { month: 'short' });
  return txt.replace(' de ', ' ').replace('.', '');
}

function fechaCorta(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}`;
}

function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => { a.hidden = true; }, 2600);
}

// ---------- Navegación ----------
const VISTAS = { inicio: verInicio, historial: verHistorial, agregar: verAgregar, estadisticas: verEstadisticas, ajustes: verAjustes };

async function ir(nombre) {
  estado.vista = nombre;
  document.querySelectorAll('.barra button').forEach(b => b.classList.toggle('activo', b.dataset.ir === nombre));
  await refrescar();
  window.scrollTo(0, 0);
}

async function refrescar() {
  await cargar();
  respaldoListo = JSON.stringify(await db.exportarTodo(), null, 1);
  await VISTAS[estado.vista]();
}

document.querySelector('.barra').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ir]');
  if (b) ir(b.dataset.ir);
});

// ---------- Componentes ----------
function itemGasto(g) {
  const c = categoria(g.categoriaId);
  const hoy = db.hoyISO();
  const vencido = g.estado === 'pendiente' && g.vencimiento && g.vencimiento < hoy;
  const partes = [];
  if (g.vencimiento) partes.push(`<span class="${vencido ? 'vencido' : ''}">${vencido ? 'Venció' : 'Vence'} ${fechaCorta(g.vencimiento)}</span>`);
  if (g.estado === 'pagado' && g.fechaPago) partes.push(`Pagado ${fechaCorta(g.fechaPago)}`);
  if (g.notas) partes.push(esc(g.notas));
  return `
    <li class="item ${g.estado === 'pagado' ? 'es-pagado' : ''}">
      <button class="check ${g.estado === 'pagado' ? 'pagado' : ''}" data-accion="alternar" data-id="${g.id}"
        aria-label="${g.estado === 'pagado' ? 'Marcar como pendiente' : 'Marcar como pagado'}">✓</button>
      <button class="info" data-accion="editar" data-id="${g.id}">
        <span class="emoji">${c.icono}</span>
        <span class="textos">
          <div class="nombre">${esc(c.nombre)}</div>
          <div class="sub">${partes.join(' · ') || (g.estado === 'pagado' ? 'Pagado' : 'Pendiente')}</div>
        </span>
        <span class="monto">${plata(g.monto)}</span>
      </button>
    </li>`;
}

function selectorMes() {
  const esActual = estado.mes === db.mesActual();
  return `
    <div class="selector-mes">
      <button data-accion="mes" data-n="-1" aria-label="Mes anterior">‹</button>
      <div class="mes">${nombreMes(estado.mes)}${esActual ? '<small>mes en curso</small>' : ''}</div>
      <button data-accion="mes" data-n="1" aria-label="Mes siguiente">›</button>
    </div>`;
}

// ---------- Inicio ----------
async function verInicio() {
  const delMes = datos.gastos.filter(g => g.mes === estado.mes);
  const total = delMes.reduce((s, g) => s + g.monto, 0);
  const pendiente = delMes.filter(g => g.estado === 'pendiente').reduce((s, g) => s + g.monto, 0);
  const pagado = total - pendiente;
  const pct = total ? Math.round((pagado / total) * 100) : 0;
  const nPend = delMes.filter(g => g.estado === 'pendiente').length;

  const ultimo = await db.leerAjuste('ultimoRespaldo');
  const dias = ultimo ? (Date.now() - new Date(ultimo)) / 864e5 : Infinity;
  const banner = datos.gastos.length && dias > 30 ? `
    <div class="banner">💾 <span>${ultimo ? `Hace ${Math.floor(dias)} días que no hacés un respaldo.` : 'Todavía no hiciste ningún respaldo.'}</span>
      <button class="btn chico" data-accion="respaldo">Hacer</button></div>` : '';

  const tarjetasGrupo = datos.grupos.map(gr => {
    const suma = delMes.filter(g => categoria(g.categoriaId).grupoId === gr.id).reduce((s, g) => s + g.monto, 0);
    if (!suma && datos.grupos.length > 2) return '';
    return `<div class="tarjeta" style="--c:${gr.color}"><div class="etiqueta">${esc(gr.nombre)}</div>
      <div class="valor">${plata(suma)}</div><div class="detalle">${total ? Math.round(suma / total * 100) : 0}% del total</div></div>`;
  }).join('');

  const porGrupo = datos.grupos.map(gr => {
    const items = delMes.filter(g => categoria(g.categoriaId).grupoId === gr.id)
      .sort((a, b) => (a.estado === b.estado ? b.monto - a.monto : a.estado === 'pendiente' ? -1 : 1));
    if (!items.length) return '';
    const suma = items.reduce((s, g) => s + g.monto, 0);
    return `<div class="grupo-titulo" style="--c:${gr.color}"><span>${esc(gr.nombre)}</span><span>${plata(suma)}</span></div>
      <ul class="lista">${items.map(itemGasto).join('')}</ul>`;
  }).join('');
  const sinGrupo = delMes.filter(g => !datos.grupos.some(gr => gr.id === categoria(g.categoriaId).grupoId));

  vista.innerHTML = `
    <h1 class="titulo">Mis gastos</h1>
    ${banner}
    ${selectorMes()}
    <div class="tarjetas">
      <div class="tarjeta"><div class="etiqueta">Total del mes</div><div class="valor">${plata(total)}</div>
        <div class="detalle">${delMes.length} ${delMes.length === 1 ? 'gasto' : 'gastos'}</div></div>
      <div class="tarjeta" style="--c:var(--amarillo)"><div class="etiqueta">Pendiente</div><div class="valor">${plata(pendiente)}</div>
        <div class="detalle">${nPend} sin pagar</div></div>
      ${tarjetasGrupo}
    </div>
    <div class="progreso"><div style="width:${pct}%"></div></div>
    <div class="progreso-texto"><span>Pagado ${plata(pagado)}</span><span>${pct}%</span></div>
    ${delMes.length ? porGrupo + (sinGrupo.length ? `<ul class="lista">${sinGrupo.map(itemGasto).join('')}</ul>` : '')
      : `<div class="vacio" style="margin-top:16px">No hay gastos en este mes.<br><br>
          <button class="btn primario" data-accion="ir-agregar">Agregar un gasto</button></div>`}
  `;
}

// ---------- Agregar (botonera) ----------
async function verAgregar() {
  const activas = datos.categorias.filter(c => c.activa);
  vista.innerHTML = `
    <h1 class="titulo">Agregar gasto</h1>
    <p class="subtitulo">Tocá una categoría. Se carga en ${nombreMes(estado.mes)}.</p>
    <div class="botonera">
      ${activas.map(c => `<button class="boton-cat" style="--c:${c.color}" data-accion="nuevo-gasto" data-cat="${c.id}">
        <span class="ico">${c.icono}</span><span class="nom">${esc(c.nombre)}</span></button>`).join('')}
      <button class="boton-cat nueva" data-accion="nueva-categoria"><span class="ico">＋</span><span class="nom">Nueva categoría</span></button>
    </div>`;
}

function formGasto({ gasto = null, categoriaId, mes }) {
  const nuevo = !gasto;
  const g = gasto || { monto: 0, mes, categoriaId, estado: 'pendiente', vencimiento: '', notas: '' };
  if (nuevo) {
    const ultimo = datos.gastos.filter(x => x.categoriaId === categoriaId).sort((a, b) => (a.mes < b.mes ? 1 : -1))[0];
    g.monto = ultimo ? ultimo.monto : (categoria(categoriaId).montoHabitual || 0);
  }
  let digitos = String(g.monto || '');
  let estadoSel = g.estado;
  const c = categoria(g.categoriaId);

  abrirHoja(`
    <h2><span class="emoji">${c.icono}</span>${nuevo ? esc(c.nombre) : 'Editar gasto'}</h2>
    ${nuevo ? '' : `<label class="campo"><span>Categoría</span><select id="f-cat">
      ${datos.categorias.map(x => `<option value="${x.id}" ${x.id === g.categoriaId ? 'selected' : ''}>${x.icono} ${esc(x.nombre)}</option>`).join('')}
    </select></label>`}
    <div class="pantalla-monto" id="f-monto"></div>
    <div class="teclado">
      ${['1','2','3','4','5','6','7','8','9','000','0','⌫'].map(k => `<button type="button" data-k="${k}">${k}</button>`).join('')}
    </div>
    <div class="dos">
      <label class="campo"><span>Mes</span><input type="month" id="f-mes" value="${g.mes}"></label>
      <label class="campo"><span>Vencimiento</span><input type="date" id="f-venc" value="${g.vencimiento || ''}"></label>
    </div>
    <label class="campo"><span>Estado</span>
      <div class="chips" id="f-estado">
        <button type="button" class="chip" data-e="pendiente" style="--c:var(--amarillo)">Pendiente</button>
        <button type="button" class="chip" data-e="pagado" style="--c:var(--verde)">Pagado</button>
      </div></label>
    <label class="campo"><span>Notas</span><input type="text" id="f-notas" value="${esc(g.notas)}" placeholder="Opcional"></label>
    <div class="fila-btn">
      ${nuevo ? '<button class="btn" data-cerrar>Cancelar</button>' : '<button class="btn peligro" id="f-borrar">Borrar</button>'}
      <button class="btn primario" id="f-guardar">Guardar</button>
    </div>`, (h) => {
    const pantalla = $('#f-monto', h);
    const pintar = () => { pantalla.textContent = plata(Number(digitos || 0)); };
    const pintarEstado = () => h.querySelectorAll('#f-estado .chip').forEach(b => b.classList.toggle('activo', b.dataset.e === estadoSel));
    pintar(); pintarEstado();

    $('.teclado', h).addEventListener('click', (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k;
      if (!k) return;
      if (k === '⌫') digitos = digitos.slice(0, -1);
      else if (digitos.length < 11) digitos = (digitos + k).replace(/^0+/, '');
      pintar();
    });
    $('#f-estado', h).addEventListener('click', (e) => {
      const b = e.target.closest('[data-e]');
      if (b) { estadoSel = b.dataset.e; pintarEstado(); }
    });
    $('#f-guardar', h).addEventListener('click', async () => {
      const monto = Number(digitos || 0);
      if (!monto) { avisar('Ingresá un monto'); return; }
      const ahora = new Date().toISOString();
      const registro = {
        ...g, id: g.id || db.uid(), monto,
        categoriaId: nuevo ? g.categoriaId : $('#f-cat', h).value,
        mes: $('#f-mes', h).value || g.mes,
        vencimiento: $('#f-venc', h).value,
        estado: estadoSel,
        fechaPago: estadoSel === 'pagado' ? (g.fechaPago || db.hoyISO()) : '',
        notas: $('#f-notas', h).value.trim(),
        creado: g.creado || ahora, actualizado: ahora,
      };
      await db.guardar('gastos', registro);
      cerrarHoja();
      avisar(nuevo ? 'Gasto agregado' : 'Cambios guardados');
      if (nuevo) { estado.mes = registro.mes; await ir('inicio'); } else await refrescar();
    });
    $('#f-borrar', h)?.addEventListener('click', async () => {
      if (!confirm('¿Borrar este gasto?')) return;
      await db.borrar('gastos', g.id);
      cerrarHoja(); avisar('Gasto borrado'); await refrescar();
    });
  });
}

// ---------- Historial ----------
async function verHistorial() {
  const f = estado.filtros;
  const meses = [...new Set(datos.gastos.map(g => g.mes))].sort().reverse();
  const texto = f.texto.trim().toLowerCase();
  const filtrados = datos.gastos.filter(g => {
    const c = categoria(g.categoriaId);
    return (f.mes === 'todos' || g.mes === f.mes)
      && (f.grupo === 'todos' || c.grupoId === f.grupo)
      && (f.estado === 'todos' || g.estado === f.estado)
      && (!texto || c.nombre.toLowerCase().includes(texto) || (g.notas || '').toLowerCase().includes(texto));
  });
  const mesesFiltrados = [...new Set(filtrados.map(g => g.mes))].sort().reverse();

  vista.innerHTML = `
    <h1 class="titulo">Historial</h1>
    <p class="subtitulo">${datos.gastos.length} gastos en ${meses.length} ${meses.length === 1 ? 'mes' : 'meses'}</p>
    <input type="search" id="h-texto" placeholder="Buscar categoría o nota" value="${esc(f.texto)}">
    <div class="dos" style="margin-top:10px">
      <select id="h-mes"><option value="todos">Todos los meses</option>
        ${meses.map(m => `<option value="${m}" ${f.mes === m ? 'selected' : ''}>${nombreMes(m)}</option>`).join('')}</select>
      <select id="h-estado">
        <option value="todos">Todos los estados</option>
        <option value="pendiente" ${f.estado === 'pendiente' ? 'selected' : ''}>Pendientes</option>
        <option value="pagado" ${f.estado === 'pagado' ? 'selected' : ''}>Pagados</option></select>
    </div>
    <div class="chips" style="margin-top:10px">
      <button class="chip ${f.grupo === 'todos' ? 'activo' : ''}" data-accion="h-grupo" data-g="todos">Todos</button>
      ${datos.grupos.map(gr => `<button class="chip ${f.grupo === gr.id ? 'activo' : ''}" style="--c:${gr.color}" data-accion="h-grupo" data-g="${gr.id}">${esc(gr.nombre)}</button>`).join('')}
    </div>
    ${mesesFiltrados.length ? mesesFiltrados.map(m => {
      const items = filtrados.filter(g => g.mes === m).sort((a, b) => b.monto - a.monto);
      return `<div class="seccion"><span style="text-transform:capitalize">${nombreMes(m)}</span><small>${plata(items.reduce((s, g) => s + g.monto, 0))}</small></div>
        <ul class="lista">${items.map(itemGasto).join('')}</ul>`;
    }).join('') : '<div class="vacio" style="margin-top:16px">No hay gastos con estos filtros.</div>'}
  `;

  const busca = $('#h-texto');
  busca.addEventListener('input', () => {
    f.texto = busca.value;
    clearTimeout(verHistorial.t);
    verHistorial.t = setTimeout(async () => { await verHistorial(); const b = $('#h-texto'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 250);
  });
  $('#h-mes').addEventListener('change', (e) => { f.mes = e.target.value; verHistorial(); });
  $('#h-estado').addEventListener('change', (e) => { f.estado = e.target.value; verHistorial(); });
}

// ---------- Estadísticas ----------
function sumar(lista) { return lista.reduce((s, g) => s + g.monto, 0); }
function pct(actual, previo) { return previo ? ((actual - previo) / previo) * 100 : null; }
function flecha(p) {
  if (p === null) return '<span class="sub">—</span>';
  const r = Math.round(p);
  if (r === 0) return '<span class="sub">=</span>';
  return `<b class="${r > 0 ? 'sube' : 'baja'}">${r > 0 ? '▲' : '▼'} ${Math.abs(r)}%</b>`;
}

async function verEstadisticas() {
  const n = estado.periodo;
  const meses = Array.from({ length: n }, (_, i) => db.sumarMeses(estado.mes, i - (n - 1)));
  const delMesX = (m) => datos.gastos.filter(g => g.mes === m);
  const totalMes = (m, grupoId) => sumar(delMesX(m).filter(g => !grupoId || categoria(g.categoriaId).grupoId === grupoId));
  const maximo = Math.max(1, ...meses.map(m => totalMes(m)));
  const conDatos = meses.filter(m => totalMes(m) > 0);
  const promedio = conDatos.length ? sumar(conDatos.flatMap(delMesX)) / conDatos.length : 0;
  const masCaro = conDatos.reduce((a, m) => (totalMes(m) > totalMes(a) ? m : a), conDatos[0]);

  // Proyección del año del mes elegido
  const anio = estado.mes.slice(0, 4);
  const mesesAnio = Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`);
  const anioConDatos = mesesAnio.filter(m => m <= estado.mes && totalMes(m) > 0);
  const acumulado = sumar(anioConDatos.flatMap(delMesX));
  const restantes = mesesAnio.filter(m => m > estado.mes).length;
  const proyeccion = anioConDatos.length ? acumulado + (acumulado / anioConDatos.length) * restantes : 0;

  const delMes = delMesX(estado.mes);
  const total = sumar(delMes);
  const anterior = db.sumarMeses(estado.mes, -1);
  const haceAnio = db.sumarMeses(estado.mes, -12);
  const varTotal = pct(total, totalMes(anterior));

  // Columnas
  const columnas = meses.map(m => {
    const t = totalMes(m);
    const pilas = datos.grupos.map(gr => {
      const v = totalMes(m, gr.id);
      return v ? `<div style="height:${(v / maximo) * 130}px;background:${gr.color}"></div>` : '';
    }).join('');
    return `<div class="columna ${m === estado.mes ? 'actual' : ''}" data-accion="ver-mes" data-m="${m}">
      <div class="tope">${t ? (t >= 1e6 ? (t / 1e6).toFixed(1).replace('.', ',') + 'M' : Math.round(t / 1000) + 'k') : ''}</div>
      <div class="pila">${pilas}</div><div class="eje">${nombreMes(m, false)}</div></div>`;
  }).join('');
  const lineaProm = promedio ? `<div class="linea-prom" style="bottom:${(promedio / maximo) * 130 + 22}px"><span>prom.</span></div>` : '';

  // Dona por grupo
  let acum = 0;
  const porGrupo = datos.grupos.map(gr => ({ gr, v: totalMes(estado.mes, gr.id) })).filter(x => x.v);
  const segmentos = porGrupo.map(({ gr, v }) => {
    const desde = acum; acum += (v / (total || 1)) * 360;
    return `${gr.color} ${desde}deg ${acum}deg`;
  }).join(', ');

  // Ranking del mes
  const porCat = {};
  delMes.forEach(g => { porCat[g.categoriaId] = (porCat[g.categoriaId] || 0) + g.monto; });
  const ranking = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const maxCat = ranking.length ? ranking[0][1] : 1;

  // Aumentos por categoría
  const montoCat = (m, id) => sumar(delMesX(m).filter(g => g.categoriaId === id));
  const aumentos = ranking.map(([id, v]) => ({ id, v, mes: pct(v, montoCat(anterior, id)), anio: pct(v, montoCat(haceAnio, id)) }));

  // Vencimientos
  const hoy = db.hoyISO();
  const en10 = new Date(); en10.setDate(en10.getDate() + 10);
  const limite = `${en10.getFullYear()}-${String(en10.getMonth() + 1).padStart(2, '0')}-${String(en10.getDate()).padStart(2, '0')}`;
  const pendientesConVto = datos.gastos.filter(g => g.estado === 'pendiente' && g.vencimiento).sort((a, b) => (a.vencimiento < b.vencimiento ? -1 : 1));
  const vencidos = pendientesConVto.filter(g => g.vencimiento < hoy);
  const proximos = pendientesConVto.filter(g => g.vencimiento >= hoy && g.vencimiento <= limite);
  const filaVto = (g, tipo) => {
    const c = categoria(g.categoriaId);
    const dias = Math.round((new Date(g.vencimiento + 'T00:00') - new Date(hoy + 'T00:00')) / 864e5);
    const txt = tipo === 'vencido' ? `Venció hace ${-dias} ${dias === -1 ? 'día' : 'días'}` : dias === 0 ? 'Vence hoy' : `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`;
    return `<div class="fila-ajuste"><span class="emoji">${c.icono}</span><button class="textos" data-accion="editar" data-id="${g.id}">
      <div>${esc(c.nombre)}</div><div class="sub ${tipo === 'vencido' ? 'vencido' : ''}">${txt} · ${fechaCorta(g.vencimiento)}</div></button>
      <b>${plata(g.monto)}</b></div>`;
  };

  vista.innerHTML = `
    <h1 class="titulo">Estadísticas</h1>
    ${selectorMes()}
    <div class="tarjetas">
      <div class="tarjeta"><div class="etiqueta">Total del mes</div><div class="valor">${plata(total)}</div>
        <div class="detalle">${varTotal === null ? 'sin mes anterior' : `${varTotal > 0 ? '+' : ''}${Math.round(varTotal)}% vs. ${nombreMes(anterior, false)}`}</div></div>
      <div class="tarjeta" style="--c:var(--suave)"><div class="etiqueta">Promedio mensual</div><div class="valor">${plata(promedio)}</div>
        <div class="detalle">${conDatos.length} ${conDatos.length === 1 ? 'mes' : 'meses'} con datos</div></div>
      <div class="tarjeta" style="--c:var(--rojo)"><div class="etiqueta">Mes más caro</div><div class="valor">${masCaro ? plata(totalMes(masCaro)) : '—'}</div>
        <div class="detalle" style="text-transform:capitalize">${masCaro ? nombreMes(masCaro) : 'sin datos'}</div></div>
      <div class="tarjeta" style="--c:#A5D6FF"><div class="etiqueta">Proyección ${anio}</div><div class="valor">${plata(proyeccion)}</div>
        <div class="detalle">llevás ${plata(acumulado)}</div></div>
    </div>

    <div class="seccion"><span>Evolución</span>
      <span class="chips">${[6, 12].map(p => `<button class="chip ${n === p ? 'activo' : ''}" data-accion="periodo" data-p="${p}">${p} meses</button>`).join('')}</span></div>
    <div class="grafico"><div class="columnas ${n === 12 ? 'doce' : ''}">${lineaProm}${columnas}</div>
      <div class="leyenda">${datos.grupos.map(gr => `<span style="--c:${gr.color}">${esc(gr.nombre)}</span>`).join('')}<span style="--c:var(--suave)">promedio</span></div></div>

    <div class="seccion">Por grupo <small style="text-transform:capitalize">${nombreMes(estado.mes)}</small></div>
    <div class="grafico dona-caja">${total ? `
      <div class="dona" style="background:conic-gradient(${segmentos})"><div><b>${plata(total)}</b><span>total</span></div></div>
      <div class="dona-leyenda">${porGrupo.map(({ gr, v }) => `<div><span class="punto" style="--c:${gr.color}"></span>
        <span>${esc(gr.nombre)}</span><b>${plata(v)}</b><small>${Math.round(v / total * 100)}%</small></div>`).join('')}</div>`
      : '<div class="subtitulo" style="margin:0">Sin gastos este mes.</div>'}</div>

    <div class="seccion">En qué se fue la plata</div>
    <div class="grafico">${ranking.length ? ranking.map(([id, v]) => {
      const c = categoria(id);
      return `<div class="barra-h" style="--c:${c.color}"><div class="cab"><span>${c.icono} ${esc(c.nombre)}</span>
        <b>${plata(v)} · ${Math.round(v / total * 100)}%</b></div><div class="riel"><div style="width:${(v / maxCat) * 100}%"></div></div></div>`;
    }).join('') : '<div class="subtitulo" style="margin:0">Sin gastos este mes.</div>'}</div>

    <div class="seccion">Cuánto subió cada gasto</div>
    <div class="tarjeta-lista">${aumentos.length ? `
      <div class="fila-ajuste cab-aumentos"><span class="textos sub">Categoría</span><span class="sub">vs. mes ant.</span><span class="sub">vs. 12 meses</span></div>
      ${aumentos.map(x => {
        const c = categoria(x.id);
        return `<div class="fila-ajuste"><span class="emoji">${c.icono}</span><div class="textos"><div>${esc(c.nombre)}</div>
          <div class="sub">${plata(x.v)}</div></div><span class="celda">${flecha(x.mes)}</span><span class="celda">${flecha(x.anio)}</span></div>`;
      }).join('')}` : '<div class="fila-ajuste"><span class="sub">Sin gastos este mes.</span></div>'}</div>
    <p class="nota">"—" significa que no hay datos de ese mes para comparar.</p>

    <div class="seccion">Vencimientos</div>
    <div class="tarjeta-lista">
      ${vencidos.map(g => filaVto(g, 'vencido')).join('')}
      ${proximos.map(g => filaVto(g, 'proximo')).join('')}
      ${!vencidos.length && !proximos.length ? '<div class="fila-ajuste"><span class="sub">No hay gastos vencidos ni que venzan en los próximos 10 días.</span></div>' : ''}
    </div>
    <p class="nota">Se cuentan solo los gastos pendientes que tienen fecha de vencimiento.</p>
  `;
}

// ---------- Ajustes ----------
async function verAjustes() {
  const persistente = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  const ultimo = await db.leerAjuste('ultimoRespaldo');
  const usoPorCat = (id) => datos.gastos.filter(g => g.categoriaId === id).length;

  vista.innerHTML = `
    <h1 class="titulo">Ajustes</h1>
    <div class="seccion">Categorías <small>Ordenan la botonera</small></div>
    <div class="tarjeta-lista">
      ${datos.categorias.map((c, i) => `
        <div class="fila-ajuste ${c.activa ? '' : 'inactiva'}">
          <span class="emoji" style="box-shadow: inset 0 -3px 0 ${c.color}">${c.icono}</span>
          <button class="textos" data-accion="editar-cat" data-id="${c.id}">
            <div>${esc(c.nombre)}${c.fijo ? '<span class="etiqueta-fija">fija</span>' : ''}</div>
            <div class="sub">${esc(grupo(c.grupoId).nombre)}${c.fijo ? ' · ' + plata(c.montoHabitual) : ''} · ${usoPorCat(c.id)} ${usoPorCat(c.id) === 1 ? 'gasto' : 'gastos'}</div>
          </button>
          <div class="mover">
            <button data-accion="mover-cat" data-id="${c.id}" data-n="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">▲</button>
            <button data-accion="mover-cat" data-id="${c.id}" data-n="1" ${i === datos.categorias.length - 1 ? 'disabled' : ''} aria-label="Bajar">▼</button>
          </div>
        </div>`).join('')}
    </div>
    <button class="btn ancho" style="margin-top:10px" data-accion="nueva-categoria">＋ Nueva categoría</button>

    <div class="seccion">Grupos</div>
    <div class="tarjeta-lista">
      ${datos.grupos.map(g => `<div class="fila-ajuste"><span class="punto" style="--c:${g.color}"></span>
        <button class="textos" data-accion="editar-grupo" data-id="${g.id}"><div>${esc(g.nombre)}</div>
        <div class="sub">${datos.categorias.filter(c => c.grupoId === g.id).length} categorías</div></button></div>`).join('')}
    </div>
    <button class="btn ancho" style="margin-top:10px" data-accion="nuevo-grupo">＋ Nuevo grupo</button>

    <div class="seccion">Tus datos</div>
    <div class="tarjeta-lista">
      <div class="fila-ajuste"><div class="textos"><div>Guardado en este celular</div>
        <div class="sub">${persistente ? '✅ Protegido: Android no lo borra solo' : '⚠️ Sin protección: instalá la app para activarla'}</div></div></div>
      <div class="fila-ajuste"><div class="textos"><div>Último respaldo</div>
        <div class="sub">${ultimo ? new Date(ultimo).toLocaleDateString('es-AR') : 'Nunca'}</div></div></div>
    </div>
    <div class="dos" style="margin-top:10px">
      <button class="btn primario" data-accion="respaldo">💾 Guardar respaldo</button>
      <button class="btn primario" data-accion="compartir">📤 Compartir</button>
    </div>
    <p class="nota">Guardar lo deja en la carpeta Descargas. Compartir lo manda a Drive, WhatsApp o donde elijas.</p>
    <div class="dos" style="margin-top:10px">
      <button class="btn" data-accion="importar" data-tipo="json">Restaurar respaldo</button>
      <button class="btn" data-accion="importar" data-tipo="csv">Importar de Sheets</button>
    </div>
    <p class="nota">"Importar de Sheets": en la planilla, abrí la hoja Historial y usá Archivo › Descargar › CSV. Reemplaza los gastos que haya en la app.</p>
    <button class="btn peligro ancho" style="margin-top:24px" data-accion="borrar-todo">Borrar todos los datos</button>
    <p class="nota" style="text-align:center;margin:20px 0">Mis Gastos · versión 4</p>
  `;
}

function formCategoria(cat = null) {
  const nueva = !cat;
  const c = cat || { nombre: '', grupoId: datos.grupos[0]?.id, icono: '🧾', color: datos.grupos[0]?.color || '#2DD4BF', fijo: false, montoHabitual: 0, activa: true };
  abrirHoja(`
    <h2><span class="emoji" id="c-vista">${c.icono}</span>${nueva ? 'Nueva categoría' : 'Editar categoría'}</h2>
    <label class="campo"><span>Nombre</span><input type="text" id="c-nombre" value="${esc(c.nombre)}" maxlength="40"></label>
    <div class="dos">
      <label class="campo"><span>Grupo</span><select id="c-grupo">
        ${datos.grupos.map(g => `<option value="${g.id}" ${g.id === c.grupoId ? 'selected' : ''}>${esc(g.nombre)}</option>`).join('')}</select></label>
      <label class="campo"><span>Color</span><input type="color" id="c-color" value="${c.color}"></label>
    </div>
    <label class="campo"><span>Ícono (tocá uno o escribí un emoji)</span><input type="text" id="c-icono" value="${c.icono}" maxlength="4"></label>
    <div class="grilla-emoji">${EMOJIS.map(e => `<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div>
    <div class="interruptor"><span>Gasto fijo<br><small class="sub" style="color:var(--suave)">Se crea solo cada mes</small></span><input type="checkbox" id="c-fijo" ${c.fijo ? 'checked' : ''}></div>
    <label class="campo"><span>Monto habitual</span><input type="number" inputmode="numeric" id="c-monto" value="${c.montoHabitual || ''}" placeholder="0"></label>
    <div class="interruptor"><span>Activa<br><small style="color:var(--suave)">Si la desactivás, sale de la botonera pero se guarda su historial</small></span><input type="checkbox" id="c-activa" ${c.activa ? 'checked' : ''}></div>
    <div class="fila-btn">
      ${nueva ? '<button class="btn" data-cerrar>Cancelar</button>' : '<button class="btn peligro" id="c-borrar">Borrar</button>'}
      <button class="btn primario" id="c-guardar">Guardar</button>
    </div>`, (h) => {
    $('.grilla-emoji', h).addEventListener('click', (e) => {
      const b = e.target.closest('[data-emoji]');
      if (b) { $('#c-icono', h).value = b.dataset.emoji; $('#c-vista', h).textContent = b.dataset.emoji; }
    });
    $('#c-icono', h).addEventListener('input', (e) => { $('#c-vista', h).textContent = e.target.value; });
    $('#c-grupo', h).addEventListener('change', (e) => { if (nueva) $('#c-color', h).value = grupo(e.target.value).color; });
    $('#c-guardar', h).addEventListener('click', async () => {
      const nombre = $('#c-nombre', h).value.trim();
      if (!nombre) { avisar('Poné un nombre'); return; }
      await db.guardar('categorias', {
        ...c, id: c.id || db.uid(), nombre,
        grupoId: $('#c-grupo', h).value, color: $('#c-color', h).value,
        icono: $('#c-icono', h).value.trim() || '🧾',
        fijo: $('#c-fijo', h).checked, montoHabitual: Number($('#c-monto', h).value || 0),
        activa: $('#c-activa', h).checked,
        orden: c.orden ?? (Math.max(0, ...datos.categorias.map(x => x.orden)) + 1),
      });
      cerrarHoja(); avisar('Categoría guardada'); await refrescar();
    });
    $('#c-borrar', h)?.addEventListener('click', async () => {
      if (datos.gastos.some(g => g.categoriaId === c.id)) {
        avisar('Tiene gastos cargados: desactivala en vez de borrarla'); return;
      }
      if (!confirm(`¿Borrar la categoría ${c.nombre}?`)) return;
      await db.borrar('categorias', c.id);
      cerrarHoja(); avisar('Categoría borrada'); await refrescar();
    });
  });
}

function formGrupo(gr = null) {
  const nuevo = !gr;
  const g = gr || { nombre: '', color: '#7EE787' };
  abrirHoja(`
    <h2>${nuevo ? 'Nuevo grupo' : 'Editar grupo'}</h2>
    <div class="dos">
      <label class="campo"><span>Nombre</span><input type="text" id="g-nombre" value="${esc(g.nombre)}" maxlength="30"></label>
      <label class="campo"><span>Color</span><input type="color" id="g-color" value="${g.color}"></label>
    </div>
    <div class="fila-btn">
      ${nuevo ? '<button class="btn" data-cerrar>Cancelar</button>' : '<button class="btn peligro" id="g-borrar">Borrar</button>'}
      <button class="btn primario" id="g-guardar">Guardar</button>
    </div>`, (h) => {
    $('#g-guardar', h).addEventListener('click', async () => {
      const nombre = $('#g-nombre', h).value.trim();
      if (!nombre) { avisar('Poné un nombre'); return; }
      await db.guardar('grupos', { ...g, id: g.id || db.uid(), nombre, color: $('#g-color', h).value,
        orden: g.orden ?? datos.grupos.length + 1 });
      cerrarHoja(); avisar('Grupo guardado'); await refrescar();
    });
    $('#g-borrar', h)?.addEventListener('click', async () => {
      if (datos.categorias.some(c => c.grupoId === g.id)) { avisar('Primero pasá sus categorías a otro grupo'); return; }
      if (!confirm(`¿Borrar el grupo ${g.nombre}?`)) return;
      await db.borrar('grupos', g.id);
      cerrarHoja(); await refrescar();
    });
  });
}

async function moverCategoria(id, n) {
  const lista = [...datos.categorias];
  const i = lista.findIndex(c => c.id === id);
  const j = i + n;
  if (j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  await Promise.all(lista.map((c, k) => db.guardar('categorias', { ...c, orden: k + 1 })));
  await refrescar();
}

// ---------- Respaldo e importación ----------
// El respaldo se prepara antes del toque: Android solo permite compartir
// si navigator.share() se llama enseguida, sin esperas previas.
let respaldoListo = '';

function descargar(contenido, nombre, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function respaldoHecho(texto) {
  await db.guardarAjuste('ultimoRespaldo', new Date().toISOString());
  avisar(texto);
  await refrescar();
}

function guardarRespaldo() {
  descargar(respaldoListo, `mis-gastos-respaldo-${db.hoyISO()}.json`, 'application/json');
  respaldoHecho('Respaldo guardado en Descargas');
}

function compartirRespaldo() {
  // Android no deja compartir archivos .json: se comparte como .txt (se restaura igual).
  const archivo = new File([respaldoListo], `mis-gastos-respaldo-${db.hoyISO()}.txt`, { type: 'text/plain' });
  if (!navigator.canShare?.({ files: [archivo] })) {
    avisar('Este navegador no permite compartir. Se guarda en Descargas.');
    guardarRespaldo();
    return;
  }
  navigator.share({ files: [archivo], title: 'Respaldo Mis Gastos' })
    .then(() => respaldoHecho('Respaldo compartido'))
    .catch(e => {
      if (e.name === 'AbortError') return;
      avisar('No se pudo compartir. Se guarda en Descargas.');
      guardarRespaldo();
    });
}

let tipoImportacion = 'json';
const entradaArchivo = $('#archivo');
entradaArchivo.addEventListener('change', async () => {
  const archivo = entradaArchivo.files[0];
  entradaArchivo.value = '';
  if (!archivo) return;
  try {
    const texto = await archivo.text();
    if (tipoImportacion === 'csv') await importarCSV(texto);
    else await importarRespaldo(texto);
  } catch (e) {
    avisar(e.message);
  }
});

async function importarCSV(texto) {
  const r = convertirCSV(texto, datos.grupos, datos.categorias);
  if (!r.gastos.length) throw new Error('El archivo no tiene gastos para importar.');
  const total = r.gastos.reduce((s, g) => s + g.monto, 0);
  const msg = `Se van a importar ${r.gastos.length} gastos de ${r.meses.length} ${r.meses.length === 1 ? 'mes' : 'meses'} (${plata(total)}).`
    + (r.errores.length ? `\n${r.errores.length} filas no se pudieron leer.` : '')
    + '\n\nReemplaza los gastos que hay ahora en la app. ¿Seguir?';
  if (!confirm(msg)) return;
  const generados = await db.leerAjuste('mesesGenerados', []);
  const ajustes = [
    { clave: 'mesesGenerados', valor: [...new Set([...generados, ...r.meses])] },
    { clave: 'ultimoRespaldo', valor: await db.leerAjuste('ultimoRespaldo') },
  ].filter(a => a.valor !== null);
  await db.reemplazarTodo({ grupos: r.grupos, categorias: r.categorias, gastos: r.gastos, ajustes });
  estado.mes = r.meses[r.meses.length - 1];
  avisar(`${r.gastos.length} gastos importados`);
  await ir('inicio');
}

async function importarRespaldo(texto) {
  let datosArchivo;
  try { datosArchivo = JSON.parse(texto); } catch { throw new Error('El archivo no es un respaldo válido.'); }
  validarRespaldo(datosArchivo);
  if (!confirm(`Restaurar el respaldo del ${new Date(datosArchivo.exportado).toLocaleDateString('es-AR')} con ${datosArchivo.gastos.length} gastos. Reemplaza todo lo que hay ahora. ¿Seguir?`)) return;
  await db.reemplazarTodo(datosArchivo);
  avisar('Respaldo restaurado');
  await ir('inicio');
}

// ---------- Hoja inferior ----------
function abrirHoja(html, alMontar) {
  hoja.innerHTML = html;
  hoja.hidden = false; fondoHoja.hidden = false;
  document.body.style.overflow = 'hidden';
  hoja.querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', cerrarHoja));
  alMontar?.(hoja);
}
function cerrarHoja() {
  hoja.hidden = true; fondoHoja.hidden = true; hoja.innerHTML = '';
  document.body.style.overflow = '';
}
fondoHoja.addEventListener('click', cerrarHoja);

// ---------- Acciones de las pantallas ----------
vista.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-accion]');
  if (!b) return;
  const { accion, id } = b.dataset;
  switch (accion) {
    case 'alternar': {
      const g = datos.gastos.find(x => x.id === id);
      const pagado = g.estado !== 'pagado';
      await db.guardar('gastos', { ...g, estado: pagado ? 'pagado' : 'pendiente', fechaPago: pagado ? db.hoyISO() : '', actualizado: new Date().toISOString() });
      if (navigator.vibrate) navigator.vibrate(15);
      await refrescar();
      break;
    }
    case 'editar': formGasto({ gasto: datos.gastos.find(x => x.id === id) }); break;
    case 'mes': estado.mes = db.sumarMeses(estado.mes, Number(b.dataset.n)); await refrescar(); break;
    case 'ir-agregar': await ir('agregar'); break;
    case 'nuevo-gasto': formGasto({ categoriaId: b.dataset.cat, mes: estado.mes }); break;
    case 'nueva-categoria': formCategoria(); break;
    case 'editar-cat': formCategoria(datos.categorias.find(c => c.id === id)); break;
    case 'mover-cat': await moverCategoria(id, Number(b.dataset.n)); break;
    case 'nuevo-grupo': formGrupo(); break;
    case 'editar-grupo': formGrupo(datos.grupos.find(g => g.id === id)); break;
    case 'periodo': estado.periodo = Number(b.dataset.p); await verEstadisticas(); break;
    case 'ver-mes': estado.mes = b.dataset.m; await verEstadisticas(); break;
    case 'h-grupo': estado.filtros.grupo = b.dataset.g; await verHistorial(); break;
    case 'respaldo': guardarRespaldo(); break;
    case 'compartir': compartirRespaldo(); break;
    case 'importar':
      tipoImportacion = b.dataset.tipo;
      entradaArchivo.accept = tipoImportacion === 'csv' ? '.csv,text/csv' : '.json,.txt,application/json,text/plain';
      entradaArchivo.click();
      break;
    case 'borrar-todo':
      if (!confirm('¿Borrar TODOS los gastos, categorías y grupos? No se puede deshacer.')) return;
      if (!confirm('¿Seguro? Te conviene exportar un respaldo antes.')) return;
      await db.borrarTodo(); await db.inicializar(); avisar('Datos borrados'); await refrescar();
      break;
  }
});

// ---------- Arranque ----------
async function iniciar() {
  await db.inicializar();
  const creados = await db.generarFijosDelMes();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(r => r.update()).catch(() => {});
    // Cuando se instala una versión nueva, recarga una vez para mostrarla.
    let recargando = false;
    const habiaControl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!habiaControl || recargando) return;
      recargando = true;
      location.reload();
    });
  }
  await ir('inicio');
  if (creados) avisar(`Mes nuevo: se crearon ${creados} gastos fijos`);
}

iniciar();
