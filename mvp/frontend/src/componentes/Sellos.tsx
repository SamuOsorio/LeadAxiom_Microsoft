import type { EstadoOp, Semaforo as TSemaforo } from '../lib/db'

const TEXTO_ESTADO: Record<EstadoOp, string> = {
  local: 'Guardado en el equipo',
  pendiente: 'Pendiente de envío',
  confirmado: 'Confirmado',
  revision: 'Requiere revisión',
}

export function SelloEstado({ estado, grande }: { estado: EstadoOp; grande?: boolean }) {
  return <span className={`sello ${estado} ${grande ? 'grande doble' : ''}`}>{TEXTO_ESTADO[estado]}</span>
}

const TEXTO_SEM: Record<TSemaforo, string> = {
  verde: 'Sin señales',
  amarillo: 'Revisión',
  rojo: 'Investigar',
  gris: 'Sin evidencia',
  incompleto: 'Incompleto',
}

export function Semaforo({ valor, texto }: { valor: TSemaforo; texto?: string }) {
  return (
    <span className={`sem ${valor}`} title={`Semáforo: ${TEXTO_SEM[valor]}`}>
      <i />
      {texto ?? TEXTO_SEM[valor]}
    </span>
  )
}

export const COLOR_SEM: Record<TSemaforo, string> = {
  verde: '#3f6b3a',
  amarillo: '#b97c0c',
  rojo: '#a8321e',
  gris: '#7d7166',
  incompleto: '#7d7166',
}

/** Tonos de tierra y fruto para distinguir orígenes en una mezcla. */
export const TONOS = ['#7e2414', '#b97c0c', '#3f6b3a', '#5b4635', '#a8321e', '#8c9a6b', '#c58a5a', '#2b1d14']
