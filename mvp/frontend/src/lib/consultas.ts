import { useLiveQuery } from 'dexie-react-hooks'
import { db, type EstadoOp, type Evaluacion, type Finca, type Geometria, type Referencia, type Semaforo, type Trabajo } from './db'

export interface Pendiente {
  codigo: string
  mensaje: string
  nivel: 'pendiente' | 'revision'
}

export interface FincaLocal {
  finca: Finca
  productor: string
  referencia?: Referencia
  lindero?: Geometria
  parcela?: Geometria
  evaluacion?: Evaluacion
  historicas: Evaluacion[]
  trabajoAmbiental?: Trabajo
  pendientes: Pendiente[]
  semaforo: Semaforo
  estadoRegistro: EstadoOp
}

/** Misma lógica de pendientes que el backend (consultas.estado_finca), sobre los datos del equipo. */
export function evaluarFinca(
  finca: Finca, productor: string, refs: Referencia[], geoms: Geometria[], evals: Evaluacion[], trabajos: Trabajo[],
  estadoOp: (id?: string) => EstadoOp,
): FincaLocal {
  const referencia = refs.sort((a, b) => b.actualizado_en.localeCompare(a.actualizado_en))[0]
  const lindero = geoms.find((g) => g.tipo === 'lindero_catastral' && g.vigente)
  const parcela = geoms.find((g) => g.tipo === 'parcela_produccion' && g.vigente)
  const evaluacion = parcela ? evals.find((e) => e.geometria_id === parcela.id && e.vigente) : undefined
  const historicas = evals.filter((e) => !e.vigente)
  const trabajoAmbiental = parcela ? trabajos.find((t) => t.tipo === 'ambiental' && t.ref_id === parcela.id) : undefined
  const p: Pendiente[] = []
  const add = (codigo: string, mensaje: string, nivel: Pendiente['nivel'] = 'pendiente') => p.push({ codigo, mensaje, nivel })

  const eb = referencia?.estado_busqueda
  if (!referencia || eb === 'no_aplica') {
    if (!parcela) add('predial_sin_numero', 'Sin número predial: levantar el polígono con GPS o importar GeoJSON')
  } else if (eb === 'pendiente') {
    add('catastro_pendiente', referencia._op ? 'Consulta catastral: se hará al sincronizar' : 'Consulta catastral pendiente')
  } else if ((eb === 'sin_coincidencia' || eb === 'ambiguo' || eb === 'error') && !parcela) {
    const t = { sin_coincidencia: 'sin coincidencia en catastro', ambiguo: 'coincidencia ambigua', error: 'error en la consulta' }[eb]
    add(`catastro_${eb}`, `Catastro: ${t}${referencia.detalle ? ` — ${referencia.detalle}` : ''}`, 'revision')
  }
  if (!parcela) {
    if (lindero) add('lindero_por_confirmar', 'Lindero catastral recibido: falta confirmar el área cafetera')
    else add('parcela_sin_confirmar', 'Parcela de producción sin confirmar')
  } else {
    if (parcela.estado_revision === 'requiere_revision') add('parcela_revision', 'La parcela requiere revisión', 'revision')
    if (!evaluacion) {
      if (parcela._op) add('evaluacion_pendiente', 'Evaluación satelital: se pedirá al sincronizar')
      else if (trabajoAmbiental?.estado === 'error') add('evaluacion_error', `Evaluación con error reintentable`, 'revision')
      else if (trabajoAmbiental?.estado === 'procesando') add('evaluacion_procesando', 'Evaluación satelital en proceso')
      else add('evaluacion_pendiente', 'Evaluación satelital pendiente')
    } else {
      if (evaluacion.simulacion) add('evaluacion_simulada', 'Resultado SIMULADO: no es evidencia', 'revision')
      if (evaluacion.resultado === 'gris') add('evidencia_insuficiente', 'Evidencia insuficiente: priorizar visita')
      if (evaluacion.resultado === 'amarillo') add('evaluacion_revision', 'Señal de cambio: revisión humana', 'revision')
      if (evaluacion.resultado === 'rojo') add('evaluacion_revision', 'Varias fuentes coinciden: visita de campo', 'revision')
    }
  }
  let semaforo: Semaforo = 'incompleto'
  if (evaluacion && !evaluacion.simulacion) semaforo = evaluacion.resultado === 'gris' ? 'incompleto' : evaluacion.resultado
  if (evaluacion && (evaluacion.resultado === 'amarillo' || evaluacion.resultado === 'rojo')) semaforo = evaluacion.resultado
  return {
    finca, productor, referencia, lindero, parcela, evaluacion, historicas, trabajoAmbiental, pendientes: p, semaforo,
    estadoRegistro: estadoOp(finca._op),
  }
}

export function useEstadoOps() {
  return useLiveQuery(async () => {
    const ops = await db.ops.toArray()
    const m = new Map(ops.map((o) => [o.id, o.estado]))
    return (id?: string): EstadoOp => (id ? m.get(id) ?? 'confirmado' : 'confirmado')
  }, [])
}

export function useFincas(): FincaLocal[] | undefined {
  return useLiveQuery(async () => {
    const [fincas, prods, refs, geoms, evals, trabajos, ops] = await Promise.all([
      db.fincas.toArray(), db.productores.toArray(), db.referencias.toArray(), db.geometrias.toArray(),
      db.evaluaciones.toArray(), db.trabajos.toArray(), db.ops.toArray(),
    ])
    const estados = new Map(ops.map((o) => [o.id, o.estado]))
    const estadoOp = (id?: string): EstadoOp => (id ? estados.get(id) ?? 'confirmado' : 'confirmado')
    const nombre = new Map(prods.map((p) => [p.id, p.nombre]))
    return fincas
      .map((f) => evaluarFinca(
        f, nombre.get(f.productor_id) ?? '—',
        refs.filter((r) => r.finca_id === f.id), geoms.filter((g) => g.finca_id === f.id),
        evals.filter((e) => e.finca_id === f.id), trabajos.filter((t) => t.finca_id === f.id), estadoOp,
      ))
      .sort((a, b) => a.finca.nombre.localeCompare(b.finca.nombre))
  }, [])
}

export const ORDEN: Record<Semaforo, number> = { rojo: 4, amarillo: 3, incompleto: 2, gris: 2, verde: 1 }

export function peorSemaforo(lista: Semaforo[]): Semaforo {
  return lista.reduce<Semaforo>((a, b) => (ORDEN[b] > ORDEN[a] ? b : a), 'verde')
}
