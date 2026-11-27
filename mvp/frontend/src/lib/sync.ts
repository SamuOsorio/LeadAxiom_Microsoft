import { useSyncExternalStore } from 'react'
import { api, ErrorApi, red, SinConexion } from './api'
import { db, guardarMeta, leerMeta, type EstadoOp, type Operacion } from './db'
import type { Usuario } from './sesion'

export type EstadoRed = 'en_linea' | 'sin_senal' | 'sincronizando' | 'sesion_vencida'

interface Estado {
  red: EstadoRed
  ultimaSync?: string
  ultimoError?: string
  proximoIntento?: number
}

let estado: Estado = { red: navigator.onLine && !red.simularSinSenal ? 'en_linea' : 'sin_senal' }
const oyentes = new Set<() => void>()
function fijar(cambio: Partial<Estado>) {
  estado = { ...estado, ...cambio }
  oyentes.forEach((f) => f())
}
export function useEstadoSync() {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f)
      return () => oyentes.delete(f)
    },
    () => estado,
  )
}

/** Interruptor de demostración: descarta la próxima respuesta del servidor después de que la guarde. */
export const pruebas = { perderProximaRespuesta: false }

let usuario: Usuario | null = null
let corriendo: Promise<void> | null = null
let fallos = 0
let temporizador: number | undefined

export function configurarSync(u: Usuario | null) {
  usuario = u
  void leerMeta<string>('ultima_sync').then((v) => fijar({ ultimaSync: v }))
  if (u) void sincronizar()
}

const ESTADOS: Record<string, EstadoOp> = {
  aceptada: 'confirmado',
  dependencia_pendiente: 'pendiente',
  conflicto_saldo: 'revision',
  conflicto_contenido: 'revision',
  denegada: 'revision',
  invalida: 'revision',
}

interface Resultado {
  id: string
  estado: string
  mensaje?: string
  repetida?: boolean
  confirmado_en?: string
}

function programarReintento() {
  fallos += 1
  const espera = Math.min(60_000, 2_000 * 2 ** Math.min(fallos, 5)) * (0.7 + Math.random() * 0.6)
  window.clearTimeout(temporizador)
  temporizador = window.setTimeout(() => void sincronizar(), espera)
  fijar({ proximoIntento: Date.now() + espera })
}

async function enviarPendientes(u: Usuario) {
  const ops = (await db.ops.orderBy('orden').toArray()).filter(
    (o) => o.actor === u.id && (o.estado === 'local' || o.estado === 'pendiente'),
  )
  // Lotes pequeños; el servidor procesa en orden, así que las dependencias del mismo envío se resuelven.
  for (let i = 0; i < ops.length; i += 8) {
    const grupo = ops.slice(i, i + 8)
    const r = await api<{ resultados: Resultado[] }>('/api/sync', {
      method: 'POST',
      body: JSON.stringify({
        operaciones: grupo.map(({ id, tipo, version_esquema, payload }) => ({ id, tipo, version_esquema, payload })),
      }),
    })
    if (pruebas.perderProximaRespuesta) {
      pruebas.perderProximaRespuesta = false
      window.dispatchEvent(new Event('lx:pruebas'))
      throw new SinConexion('Respuesta perdida (simulado): el servidor ya guardó, el equipo no lo sabe')
    }
    const ahora = new Date().toISOString()
    await db.transaction('rw', db.ops, async () => {
      for (const res of r.resultados) {
        const op = grupo.find((o) => o.id === res.id)
        if (!op) continue
        const nuevo: Partial<Operacion> = {
          estado: ESTADOS[res.estado] ?? 'revision',
          estado_servidor: res.repetida ? 'aceptada (reintento: misma confirmación)' : res.estado,
          mensaje: res.mensaje,
          intentos: op.intentos + 1,
          enviado_en: ahora,
        }
        if (res.estado === 'aceptada') nuevo.confirmado_en = res.confirmado_en
        await db.ops.update(op.id, nuevo)
      }
    })
  }
}

async function traerCambios() {
  const cursor = (await leerMeta<number>('cursor')) ?? 0
  const r = await api<{
    cursor: number
    cambios: Record<string, Record<string, unknown>[]>
    acopio: unknown
    exportadoras: unknown
  }>(`/api/changes?cursor=${cursor}`)
  const c = r.cambios
  const tablas = [db.productores, db.fincas, db.referencias, db.geometrias, db.entregas, db.lotes, db.evaluaciones,
    db.trabajos, db.accesos, db.componentes, db.meta]
  await db.transaction('rw', tablas, async () => {
    await db.productores.bulkPut(c.productores as never[])
    await db.fincas.bulkPut(c.fincas as never[])
    await db.referencias.bulkPut(c.referencias as never[])
    await db.geometrias.bulkPut(c.geometrias as never[])
    await db.entregas.bulkPut(c.entregas as never[])
    await db.lotes.bulkPut(c.lotes as never[])
    await db.evaluaciones.bulkPut(c.evaluaciones as never[])
    await db.trabajos.bulkPut(c.trabajos as never[])
    await db.accesos.bulkPut(c.accesos as never[])
    const loteIds = [...new Set((c.componentes as { lote_id: string }[]).map((x) => x.lote_id))]
    if (loteIds.length) await db.componentes.where('lote_id').anyOf(loteIds).delete()
    await db.componentes.bulkPut(c.componentes as never[])
    await guardarMeta('cursor', r.cursor)
    await guardarMeta('acopio', r.acopio)
    await guardarMeta('exportadoras', r.exportadoras)
  })
}

export function sincronizar(): Promise<void> {
  if (corriendo) return corriendo
  corriendo = (async () => {
    const u = usuario
    if (!u) return
    if (red.simularSinSenal) {
      fijar({ red: 'sin_senal', ultimoError: 'Sin señal (simulado)' })
      return
    }
    fijar({ red: 'sincronizando', ultimoError: undefined })
    try {
      await api('/api/health', { timeout: 5000 })
      const campo = u.rol !== 'revisor'
      if (campo) {
        await enviarPendientes(u)
        await traerCambios()
      }
      const t = new Date().toISOString()
      await guardarMeta('ultima_sync', t)
      fallos = 0
      fijar({ red: 'en_linea', ultimaSync: t, proximoIntento: undefined })
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 401) {
        fijar({ red: 'sesion_vencida', ultimoError: 'La sesión venció: ingresa de nuevo para enviar lo pendiente' })
        return
      }
      fijar({ red: 'sin_senal', ultimoError: e instanceof Error ? e.message : String(e) })
      if (e instanceof SinConexion) programarReintento()
    }
  })().finally(() => {
    corriendo = null
  })
  return corriendo
}

// Disparadores: recuperar señal, volver a la app y un pulso periódico.
window.addEventListener('online', () => void sincronizar())
window.addEventListener('offline', () => fijar({ red: 'sin_senal' }))
window.addEventListener('lx:red', () => {
  if (!red.simularSinSenal) void sincronizar()
  else fijar({ red: 'sin_senal' })
})
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void sincronizar()
})
window.setInterval(() => {
  if (document.visibilityState === 'visible' && estado.red !== 'sincronizando') void sincronizar()
}, 20_000)
