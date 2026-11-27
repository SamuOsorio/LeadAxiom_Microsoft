/**
 * Operaciones locales. Cada una se guarda en una transacción de IndexedDB junto con
 * su entrada en la cola. Solo después de completar la transacción se informa éxito.
 */
import { db, type Componente, type Geometria, type Operacion } from './db'
import type { Usuario } from './sesion'
import { sincronizar } from './sync'

const ahora = () => new Date().toISOString()

async function encolar(u: Usuario, tipo: Operacion['tipo'], payload: Record<string, unknown>, resumen: string) {
  const op: Operacion = {
    id: crypto.randomUUID(),
    orden: Date.now() + Math.random(),
    actor: u.id,
    actor_nombre: u.nombre,
    tipo,
    version_esquema: 1,
    payload,
    resumen,
    estado: 'local',
    intentos: 0,
    creado_en: ahora(),
  }
  await db.ops.add(op)
  return op
}

function despues() {
  // Intento inmediato; si no hay señal queda en la cola.
  void sincronizar()
}

export interface DatosFinca {
  productor: string
  documento?: string
  nombre: string
  municipio: string
  departamento: string
  vereda?: string
  hectareas?: number
  punto?: { lat: number; lon: number }
  tipoIdentificador: 'npn' | 'anterior' | 'sin_numero'
  codigo?: string
}

export async function registrarFinca(u: Usuario, d: DatosFinca) {
  const productorId = crypto.randomUUID()
  const fincaId = crypto.randomUUID()
  const refId = crypto.randomUUID()
  const codigo = d.tipoIdentificador === 'sin_numero' ? undefined : d.codigo?.trim() || undefined
  const payload = {
    productor: { id: productorId, nombre: d.productor.trim(), documento: d.documento?.trim() || null },
    finca: {
      id: fincaId, nombre: d.nombre.trim(), municipio: d.municipio.trim(), departamento: d.departamento.trim(),
      vereda: d.vereda?.trim() || null, hectareas_declaradas: d.hectareas ?? null, punto: d.punto ?? null,
    },
    referencia: { id: refId, municipio: d.municipio.trim(), codigo: codigo ?? null, tipo_identificador: d.tipoIdentificador },
  }
  await db.transaction('rw', [db.ops, db.productores, db.fincas, db.referencias], async () => {
    const op = await encolar(u, 'finca.crear', payload, `Finca ${d.nombre} · ${d.productor}`)
    await db.productores.add({ id: productorId, nombre: d.productor, documento: d.documento, _op: op.id })
    await db.fincas.add({
      id: fincaId, productor_id: productorId, nombre: d.nombre, municipio: d.municipio, departamento: d.departamento,
      vereda: d.vereda, hectareas_declaradas: d.hectareas, punto_lat: d.punto?.lat, punto_lon: d.punto?.lon,
      creado_en: ahora(), _op: op.id,
    })
    await db.referencias.add({
      id: refId, finca_id: fincaId, municipio: d.municipio, codigo: codigo ?? null,
      tipo_identificador: d.tipoIdentificador,
      estado_busqueda: codigo ? 'pendiente' : 'no_aplica', actualizado_en: ahora(), _op: op.id,
    })
  })
  despues()
  return fincaId
}

export async function registrarEntrega(
  u: Usuario,
  d: { fincaId: string; fincaNombre: string; pesoG: number; humedad?: number; factor?: number },
) {
  const id = crypto.randomUUID()
  const recibido = ahora()
  await db.transaction('rw', [db.ops, db.entregas], async () => {
    const op = await encolar(
      u, 'entrega.crear',
      { id, finca_id: d.fincaId, peso_g: d.pesoG, humedad: d.humedad ?? null, factor_rendimiento: d.factor ?? null,
        recibido_en: recibido },
      `Recepción ${(d.pesoG / 1000).toLocaleString('es-CO')} kg · ${d.fincaNombre}`,
    )
    await db.entregas.add({
      id, finca_id: d.fincaId, peso_g: d.pesoG, humedad: d.humedad, factor_rendimiento: d.factor,
      recibido_en: recibido, _op: op.id,
    })
  })
  despues()
  return id
}

export class SaldoInsuficiente extends Error {}

export async function saldosPorEntrega(): Promise<Map<string, number>> {
  const [entregas, comps] = await Promise.all([db.entregas.toArray(), db.componentes.toArray()])
  const usado = new Map<string, number>()
  for (const c of comps) usado.set(c.entrega_id, (usado.get(c.entrega_id) ?? 0) + c.peso_g)
  return new Map(entregas.map((e) => [e.id, e.peso_g - (usado.get(e.id) ?? 0)]))
}

function codigoLote(id: string) {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0')
  const alfabeto = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  const n = parseInt(id.replace(/-/g, '').slice(0, 8), 16)
  const suf = [0, 1, 2].map((i) => alfabeto[(n >>> (i * 5)) & 31]).join('')
  return `LX-${dd}-${suf}`
}

/** Guarda la composición del lote reservando los kilos: falla completa si algún saldo no alcanza. */
export async function consolidarLote(u: Usuario, componentes: { entregaId: string; pesoG: number }[]) {
  const id = crypto.randomUUID()
  const codigo = codigoLote(id)
  const creado = ahora()
  await db.transaction('rw', [db.ops, db.lotes, db.componentes, db.entregas], async () => {
    for (const c of componentes) {
      const e = await db.entregas.get(c.entregaId)
      const usado = (await db.componentes.where('entrega_id').equals(c.entregaId).toArray())
        .reduce((s, x) => s + x.peso_g, 0)
      if (!e || c.pesoG <= 0 || c.pesoG > e.peso_g - usado) {
        throw new SaldoInsuficiente('Una de las entregas ya no tiene saldo suficiente. Revisa la bodega.')
      }
    }
    const total = componentes.reduce((s, c) => s + c.pesoG, 0)
    const op = await encolar(
      u, 'lote.crear',
      { id, codigo, creado_en: creado, componentes: componentes.map((c) => ({ entrega_id: c.entregaId, peso_g: c.pesoG })) },
      `Lote ${codigo} · ${(total / 1000).toLocaleString('es-CO')} kg de ${componentes.length} entregas`,
    )
    await db.lotes.add({ id, codigo, creado_en: creado, estado: 'consolidado', _op: op.id })
    await db.componentes.bulkAdd(
      componentes.map<Componente>((c) => ({ lote_id: id, entrega_id: c.entregaId, peso_g: c.pesoG })),
    )
  })
  despues()
  return id
}

export async function despacharLote(u: Usuario, loteId: string, codigo: string, destino: string) {
  const fecha = ahora()
  await db.transaction('rw', [db.ops, db.lotes], async () => {
    const op = await encolar(u, 'lote.despachar', { lote_id: loteId, destino, despachado_en: fecha },
      `Despacho de ${codigo} a ${destino}`)
    await db.lotes.update(loteId, { estado: 'despachado', destino, despachado_en: fecha, _op: op.id })
  })
  despues()
}

export async function compartirLote(u: Usuario, loteId: string, codigo: string, org: { id: string; nombre: string }) {
  const id = crypto.randomUUID()
  await db.transaction('rw', [db.ops, db.accesos], async () => {
    const op = await encolar(u, 'lote.compartir',
      { id, lote_id: loteId, organizacion_id: org.id, alcance: 'expediente_sin_predial' },
      `Compartir ${codigo} con ${org.nombre}`)
    await db.accesos.add({ id, lote_id: loteId, organizacion_id: org.id, alcance: 'expediente_sin_predial',
      autorizado_en: ahora(), _op: op.id })
  })
  despues()
}

export async function confirmarParcela(
  u: Usuario,
  d: { fincaId: string; fincaNombre: string; geojson: GeoJSON.Polygon | GeoJSON.MultiPolygon; fuente: string; areaHa: number },
) {
  const id = crypto.randomUUID()
  await db.transaction('rw', [db.ops, db.geometrias], async () => {
    const previas = await db.geometrias.where({ finca_id: d.fincaId, tipo: 'parcela_produccion' }).toArray()
    const op = await encolar(u, 'geometria.crear',
      { id, finca_id: d.fincaId, tipo: 'parcela_produccion', fuente: d.fuente, geojson: d.geojson },
      `Parcela de ${d.fincaNombre} · ${d.areaHa.toLocaleString('es-CO')} ha`)
    for (const p of previas.filter((p) => p.vigente)) {
      await db.geometrias.update(p.id, { vigente: 0, estado_revision: 'historica' })
    }
    const g: Geometria = {
      id, finca_id: d.fincaId, tipo: 'parcela_produccion',
      version: Math.max(0, ...previas.map((p) => p.version)) + 1, geojson: d.geojson, area_ha: d.areaHa,
      fuente: d.fuente, vigente: 1, estado_revision: 'confirmada', creado_en: ahora(), _op: op.id,
    }
    await db.geometrias.add(g)
  })
  despues()
}
