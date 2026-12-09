// Lectura del CSV exportado de la hoja Historial de Google Sheets y de respaldos JSON.
import { uid } from './db.js';

const MESES = {
  ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4,
  may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8,
  sep: 9, sept: 9, septiembre: 9, setiembre: 9, oct: 10, octubre: 10,
  nov: 11, noviembre: 11, dic: 12, diciembre: 12,
};

const COLORES_EXTRA = ['#7EE787', '#FFA657', '#FF7B72', '#A5D6FF', '#F778BA', '#E3B341'];

export function leerCSV(texto) {
  const filas = [];
  let fila = [], campo = '', comillas = false;
  texto = texto.replace(/^﻿/, '');
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); filas.push(fila); fila = []; campo = '';
    } else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

const normal = (s) => (s || '').toString().trim().toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '');

export function leerMes(texto) {
  const t = normal(texto).replace(/\./g, '');
  if (!t) return null;
  let m = t.match(/^([a-z]+)\s*(?:de\s*)?(\d{2,4})$/);
  if (m && MESES[m[1]]) {
    const anio = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
    return `${anio}-${String(MESES[m[1]]).padStart(2, '0')}`;
  }
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // dd/mm/aaaa
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}`;
  m = t.match(/^(\d{4})-(\d{1,2})/); // aaaa-mm
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = t.match(/^(\d{1,2})\/(\d{4})$/); // mm/aaaa
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  return null;
}

export function leerMonto(texto) {
  let t = (texto || '').toString().replace(/[^\d,.-]/g, '');
  if (!t) return 0;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); // 480.000,50
  else if (/\.\d{3}(\.|$)/.test(t)) t = t.replace(/\./g, '');      // 480.000
  return Math.round(Number(t) || 0);
}

function leerFecha(texto) {
  const t = (texto || '').trim();
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? t : '';
}

// Devuelve { grupos, categorias, gastos, meses, errores } listo para guardar.
export function convertirCSV(texto, gruposActuales, categoriasActuales) {
  const filas = leerCSV(texto);
  const iCab = filas.findIndex(f => f.some(c => normal(c) === 'mes') && f.some(c => normal(c) === 'categoria'));
  if (iCab < 0) throw new Error('No encontré los encabezados Mes y Categoría. ¿Es el CSV de la hoja Historial?');

  const cab = filas[iCab].map(normal);
  const col = (nombre) => cab.indexOf(nombre);
  const c = {
    mes: col('mes'), grupo: col('grupo'), categoria: col('categoria'), monto: col('monto'),
    venc: col('vencimiento'), estado: col('estado'), notas: col('notas'),
  };

  const grupos = gruposActuales.map(g => ({ ...g }));
  const categorias = categoriasActuales.map(x => ({ ...x }));
  const gastos = [];
  const meses = new Set();
  const errores = [];
  const ahora = new Date().toISOString();

  const buscarGrupo = (nombre) => {
    const n = normal(nombre) || 'otros';
    let g = grupos.find(x => normal(x.nombre) === n);
    if (!g) {
      g = { id: uid() + grupos.length, nombre: nombre.trim() || 'Otros',
            color: COLORES_EXTRA[grupos.length % COLORES_EXTRA.length], orden: grupos.length + 1 };
      grupos.push(g);
    }
    return g;
  };

  const buscarCategoria = (nombre, grupo, monto) => {
    const n = normal(nombre);
    let cat = categorias.find(x => normal(x.nombre) === n);
    if (!cat) {
      cat = { id: uid() + categorias.length, nombre: nombre.trim(), grupoId: grupo.id, icono: '🧾',
              color: grupo.color, orden: categorias.length + 1, fijo: false, montoHabitual: monto, activa: true };
      categorias.push(cat);
    }
    return cat;
  };

  filas.slice(iCab + 1).forEach((f, i) => {
    const nombreCat = (f[c.categoria] || '').trim();
    const textoMes = f[c.mes] || '';
    if (!nombreCat && !textoMes.trim()) return; // fila vacía
    const mes = leerMes(textoMes);
    if (!mes || !nombreCat) { errores.push(`Fila ${iCab + i + 2}: no pude leer el mes o la categoría`); return; }
    const monto = leerMonto(f[c.monto]);
    const grupo = buscarGrupo(c.grupo >= 0 ? f[c.grupo] || '' : '');
    const cat = buscarCategoria(nombreCat, grupo, monto);
    const pagado = normal(f[c.estado]) === 'pagado';
    meses.add(mes);
    gastos.push({
      id: uid() + i, mes, categoriaId: cat.id, monto,
      vencimiento: c.venc >= 0 ? leerFecha(f[c.venc]) : '',
      estado: pagado ? 'pagado' : 'pendiente', fechaPago: '',
      notas: c.notas >= 0 ? (f[c.notas] || '').trim() : '',
      creado: ahora, actualizado: ahora,
    });
  });

  return { grupos, categorias, gastos, meses: [...meses].sort(), errores };
}

export function validarRespaldo(datos) {
  if (!datos || datos.app !== 'mis-gastos' || !Array.isArray(datos.gastos)) {
    throw new Error('El archivo no es un respaldo de Mis Gastos.');
  }
  return datos;
}
