import { dispositivoId } from './db'

export class ErrorApi extends Error {
  estado: number
  constructor(estado: number, mensaje: string) {
    super(mensaje)
    this.estado = estado
  }
}

export class SinConexion extends Error {
  constructor(m = 'Sin conexión con el servidor') {
    super(m)
  }
}

/** Interruptor de demostración: el equipo se comporta como si no hubiera señal. */
export const red = {
  simularSinSenal: localStorage.getItem('lx:sin-senal') === '1',
  setSimularSinSenal(v: boolean) {
    this.simularSinSenal = v
    localStorage.setItem('lx:sin-senal', v ? '1' : '0')
    window.dispatchEvent(new Event('lx:red'))
  },
}

export async function api<T>(ruta: string, opciones: RequestInit & { timeout?: number } = {}): Promise<T> {
  if (red.simularSinSenal) throw new SinConexion('Sin señal (simulado)')
  const cabeceras = new Headers(opciones.headers)
  cabeceras.set('x-leadaxiom-dispositivo', await dispositivoId())
  if (opciones.method && opciones.method !== 'GET') cabeceras.set('x-leadaxiom-csrf', '1')
  if (opciones.body && !cabeceras.has('content-type')) cabeceras.set('content-type', 'application/json')
  const control = new AbortController()
  const t = setTimeout(() => control.abort(), opciones.timeout ?? 12000)
  let resp: Response
  try {
    resp = await fetch(ruta, { ...opciones, headers: cabeceras, credentials: 'same-origin', signal: control.signal })
  } catch {
    throw new SinConexion()
  } finally {
    clearTimeout(t)
  }
  if (resp.status === 502 || resp.status === 503 || resp.status === 504) throw new SinConexion('Servidor no disponible')
  if (!resp.ok) {
    let detalle = resp.statusText
    try {
      detalle = (await resp.json()).detail ?? detalle
    } catch {
      /* respuesta sin JSON */
    }
    throw new ErrorApi(resp.status, typeof detalle === 'string' ? detalle : JSON.stringify(detalle))
  }
  return resp.json() as Promise<T>
}
