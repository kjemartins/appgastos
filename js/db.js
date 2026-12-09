// Acceso a IndexedDB y reglas de datos de Mis Gastos.
const NOMBRE_DB = 'mis-gastos';
const VERSION_DB = 1;
const TABLAS = ['grupos', 'categorias', 'gastos', 'ajustes'];

let dbPromesa = null;

function abrir() {
  if (dbPromesa) return dbPromesa;
  dbPromesa = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE_DB, VERSION_DB);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('grupos')) db.createObjectStore('grupos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('categorias')) db.createObjectStore('categorias', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('gastos')) {
        const g = db.createObjectStore('gastos', { keyPath: 'id' });
        g.createIndex('mes', 'mes');
        g.createIndex('categoriaId', 'categoriaId');
      }
      if (!db.objectStoreNames.contains('ajustes')) db.createObjectStore('ajustes', { keyPath: 'clave' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromesa;
}

function promesa(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(tablas, modo, fn) {
  const db = await abrir();
  const t = db.transaction(tablas, modo);
  const stores = Array.isArray(tablas) ? tablas.map(n => t.objectStore(n)) : [t.objectStore(tablas)];
  const resultado = await fn(...stores);
  await new Promise((resolve, reject) => {
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
  return resultado;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const todos = (tabla) => tx(tabla, 'readonly', s => promesa(s.getAll()));
export const guardar = (tabla, obj) => tx(tabla, 'readwrite', s => promesa(s.put(obj)));
export const borrar = (tabla, id) => tx(tabla, 'readwrite', s => promesa(s.delete(id)));

export async function gastosDelMes(mes) {
  return tx('gastos', 'readonly', s => promesa(s.index('mes').getAll(mes)));
}

export async function leerAjuste(clave, porDefecto = null) {
  const fila = await tx('ajustes', 'readonly', s => promesa(s.get(clave)));
  return fila ? fila.valor : porDefecto;
}

export const guardarAjuste = (clave, valor) => guardar('ajustes', { clave, valor });

// ---------- Fechas y meses ----------
export function mesActual(fecha = new Date()) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
}

export function sumarMeses(mes, n) {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return mesActual(d);
}

export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------- Datos iniciales ----------
const GRUPOS_INICIALES = [
  { id: 'hogar', nombre: 'Hogar', color: '#79C0FF', orden: 1 },
  { id: 'personales', nombre: 'Personales', color: '#D2A8FF', orden: 2 },
];

const CATEGORIAS_INICIALES = [
  ['Alquiler', 'hogar', '🏠', 480000],
  ['Internet', 'hogar', '📶', 25000],
  ['Luz', 'hogar', '💡', 86000],
  ['Gas', 'hogar', '🔥', 26000],
  ['Agua', 'hogar', '💧', 20800],
  ['Municipalidad', 'hogar', '🏛️', 14000],
  ['Alimento y piedras gatos', 'hogar', '🐱', 90000],
  ['Seguro auto', 'personales', '🚗', 61000],
  ['Regatas', 'personales', '🏊', 60000],
  ['Servicios digitales', 'personales', '📺', 60000],
];

export async function inicializar() {
  const grupos = await todos('grupos');
  if (grupos.length) return false;
  await tx(['grupos', 'categorias'], 'readwrite', (sg, sc) => {
    GRUPOS_INICIALES.forEach(g => sg.put(g));
    CATEGORIAS_INICIALES.forEach(([nombre, grupoId, icono, monto], i) => sc.put({
      id: uid() + i, nombre, grupoId, icono,
      color: GRUPOS_INICIALES.find(g => g.id === grupoId).color,
      orden: i + 1, fijo: true, montoHabitual: monto, activa: true,
    }));
  });
  return true;
}

// ---------- Regla: mes nuevo automático ----------
export async function generarFijosDelMes(mes = mesActual()) {
  const generados = await leerAjuste('mesesGenerados', []);
  if (generados.includes(mes)) return 0;

  const [categorias, gastos] = await Promise.all([todos('categorias'), todos('gastos')]);
  const delMes = gastos.filter(g => g.mes === mes);
  const ahora = new Date().toISOString();
  const nuevos = [];

  for (const c of categorias.filter(c => c.fijo && c.activa)) {
    if (delMes.some(g => g.categoriaId === c.id)) continue;
    const anteriores = gastos
      .filter(g => g.categoriaId === c.id && g.mes < mes)
      .sort((a, b) => (a.mes < b.mes ? 1 : -1));
    const monto = anteriores.length ? anteriores[0].monto : (c.montoHabitual || 0);
    nuevos.push({
      id: uid() + nuevos.length, mes, categoriaId: c.id, monto,
      vencimiento: '', estado: 'pendiente', fechaPago: '', notas: '',
      creado: ahora, actualizado: ahora,
    });
  }

  await tx(['gastos', 'ajustes'], 'readwrite', (sg, sa) => {
    nuevos.forEach(g => sg.put(g));
    sa.put({ clave: 'mesesGenerados', valor: [...generados, mes] });
  });
  return nuevos.length;
}

// ---------- Respaldo ----------
export async function exportarTodo() {
  const datos = { app: 'mis-gastos', version: VERSION_DB, exportado: new Date().toISOString() };
  for (const t of TABLAS) datos[t] = await todos(t);
  return datos;
}

export async function reemplazarTodo({ grupos = [], categorias = [], gastos = [], ajustes = [] }) {
  await tx(TABLAS, 'readwrite', (...stores) => {
    stores.forEach(s => s.clear());
    const [sg, sc, sga, sa] = stores;
    grupos.forEach(x => sg.put(x));
    categorias.forEach(x => sc.put(x));
    gastos.forEach(x => sga.put(x));
    ajustes.forEach(x => sa.put(x));
  });
}

export async function borrarTodo() {
  await tx(TABLAS, 'readwrite', (...stores) => stores.forEach(s => s.clear()));
}
