import Dexie, { type EntityTable } from 'dexie'

export type EstadoOp = 'local' | 'pendiente' | 'confirmado' | 'revision'
export type Semaforo = 'verde' | 'amarillo' | 'rojo' | 'gris' | 'incompleto'

/** Marca de origen de cada registro local. `_op` existe mientras el servidor no lo devuelva. */
interface Origen {
  _op?: string
}

export interface Productor extends Origen {
  id: string
  acopio_id?: string
  nombre: string
  documento?: string | null
}

export interface Finca extends Origen {
  id: string
  productor_id: string
  acopio_id?: string
  nombre: string
  municipio: string
  departamento: string
  vereda?: string | null
  hectareas_declaradas?: number | null
  punto_lat?: number | null
  punto_lon?: number | null
  creado_en?: string
}

export interface Referencia extends Origen {
  id: string
  finca_id: string
  municipio: string
  codigo: string | null
  tipo_identificador: 'npn' | 'anterior' | 'sin_numero'
  gestor?: string | null
  estado_busqueda: 'pendiente' | 'encontrado' | 'sin_coincidencia' | 'ambiguo' | 'error' | 'no_aplica'
  procedencia?: string | null
  detalle?: string | null
  actualizado_en: string
}

export interface Geometria extends Origen {
  id: string
  finca_id: string
  tipo: 'lindero_catastral' | 'parcela_produccion'
  version: number
  geojson: GeoJSON.Polygon | GeoJSON.MultiPolygon
  area_ha: number
  fuente: string
  procedencia?: string | null
  vigente: number
  estado_revision: 'propuesta' | 'confirmada' | 'requiere_revision' | 'historica'
  creado_en: string
}

export interface Entrega extends Origen {
  id: string
  acopio_id?: string
  finca_id: string
  parcela_id?: string | null
  peso_g: number
  humedad?: number | null
  factor_rendimiento?: number | null
  recibido_en: string
  actor?: string
  dispositivo?: string
}

export interface Lote extends Origen {
  id: string
  codigo: string
  acopio_id?: string
  creado_en: string
  estado: 'consolidado' | 'despachado'
  despachado_en?: string | null
  destino?: string | null
}

export interface Componente {
  lote_id: string
  entrega_id: string
  peso_g: number
}

export interface Evaluacion {
  id: string
  finca_id: string
  geometria_id: string
  geometria_version: number
  periodo_inicio: string
  periodo_fin: string
  metodo: string
  fuentes: string[]
  resultado: 'verde' | 'amarillo' | 'rojo' | 'gris'
  razones: string[]
  procedencia: string
  simulacion: number | boolean
  vigente: number | boolean
  creado_en: string
}

export interface Trabajo {
  id: string
  tipo: 'catastro' | 'ambiental'
  ref_id: string
  finca_id: string
  estado: 'pendiente' | 'procesando' | 'terminado' | 'error'
  intentos: number
  error?: string | null
  actualizado_en: string
}

export interface Acceso extends Origen {
  id: string
  lote_id: string
  organizacion_id: string
  alcance: string
  autorizado_en: string
}

export interface Operacion {
  id: string
  orden: number
  actor: string
  actor_nombre: string
  tipo: 'finca.crear' | 'geometria.crear' | 'entrega.crear' | 'lote.crear' | 'lote.despachar' | 'lote.compartir'
  version_esquema: 1
  payload: Record<string, unknown>
  resumen: string
  estado: EstadoOp
  intentos: number
  creado_en: string
  enviado_en?: string
  confirmado_en?: string
  mensaje?: string
  estado_servidor?: string
}

export interface Meta {
  clave: string
  valor: unknown
}

export const db = new Dexie('leadaxiom') as Dexie & {
  productores: EntityTable<Productor, 'id'>
  fincas: EntityTable<Finca, 'id'>
  referencias: EntityTable<Referencia, 'id'>
  geometrias: EntityTable<Geometria, 'id'>
  entregas: EntityTable<Entrega, 'id'>
  lotes: EntityTable<Lote, 'id'>
  componentes: Dexie.Table<Componente, [string, string]>
  evaluaciones: EntityTable<Evaluacion, 'id'>
  trabajos: EntityTable<Trabajo, 'id'>
  accesos: EntityTable<Acceso, 'id'>
  ops: EntityTable<Operacion, 'id'>
  meta: EntityTable<Meta, 'clave'>
}

db.version(1).stores({
  productores: 'id',
  fincas: 'id, nombre',
  referencias: 'id, finca_id',
  geometrias: 'id, finca_id, [finca_id+tipo]',
  entregas: 'id, finca_id, recibido_en',
  lotes: 'id, codigo, creado_en',
  componentes: '[lote_id+entrega_id], lote_id, entrega_id',
  evaluaciones: 'id, finca_id, geometria_id',
  trabajos: 'id, ref_id, finca_id',
  accesos: 'id, lote_id',
  ops: 'id, orden, estado, actor',
  meta: 'clave',
})

export async function leerMeta<T>(clave: string): Promise<T | undefined> {
  return (await db.meta.get(clave))?.valor as T | undefined
}

export async function guardarMeta(clave: string, valor: unknown) {
  await db.meta.put({ clave, valor })
}

/** Identificador estable de este equipo (navegador + perfil). */
export async function dispositivoId(): Promise<string> {
  let id = await leerMeta<string>('dispositivo')
  if (!id) {
    id = `equipo-${crypto.randomUUID().slice(0, 8)}`
    await guardarMeta('dispositivo', id)
  }
  return id
}
