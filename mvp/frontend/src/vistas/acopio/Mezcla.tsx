import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BarraMezcla } from '../../componentes/BarraMezcla'
import { useEquipoAutorizado } from '../../componentes/Equipo'
import { Alerta } from '../../componentes/Iconos'
import { Cabecera } from '../../componentes/Marco'
import { Semaforo } from '../../componentes/Sellos'
import { useFincas } from '../../lib/consultas'
import { db } from '../../lib/db'
import { fecha, kg } from '../../lib/formato'
import { consolidarLote, SaldoInsuficiente, saldosPorEntrega } from '../../lib/ops'
import { useSesion } from '../../lib/sesion'

export function NuevaMezcla() {
  const { usuario } = useSesion()
  const fincas = useFincas()
  const equipo = useEquipoAutorizado()
  const navegar = useNavigate()
  const [asignado, setAsignado] = useState<Record<string, string>>({})
  const [soloVerificadas, setSoloVerificadas] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const disponibles = useLiveQuery(async () => {
    const [entregas, saldos] = await Promise.all([db.entregas.orderBy('recibido_en').toArray(), saldosPorEntrega()])
    return entregas.map((e) => ({ e, saldo: saldos.get(e.id) ?? 0 })).filter((x) => x.saldo > 0)
  }, [])
  const porFinca = new Map((fincas ?? []).map((f) => [f.finca.id, f]))
  const visibles = (disponibles ?? []).filter((d) => !soloVerificadas || porFinca.get(d.e.finca_id)?.semaforo === 'verde')

  const gramos = (id: string) => {
    const v = asignado[id]
    if (!v) return 0
    const t = v.trim()
    const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
    return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0
  }
  const seleccion = (disponibles ?? []).filter((d) => gramos(d.e.id) > 0)
  const excedidas = seleccion.filter((d) => gramos(d.e.id) > d.saldo)
  const total = seleccion.reduce((s, d) => s + gramos(d.e.id), 0)
  const conPendientes = [...new Set(seleccion.map((d) => d.e.finca_id))]
    .map((id) => porFinca.get(id)).filter((f) => f && f.semaforo !== 'verde')

  const segmentos = Object.values(seleccion.reduce<Record<string, { nombre: string; g: number; semaforo: string }>>((acc, d) => {
    const f = porFinca.get(d.e.finca_id)
    const k = d.e.finca_id
    acc[k] = acc[k] ?? { nombre: f?.finca.nombre ?? '—', g: 0, semaforo: f?.semaforo ?? 'incompleto' }
    acc[k].g += gramos(d.e.id)
    return acc
  }, {}))

  const alternar = (id: string, saldo: number) =>
    setAsignado((a) => ({ ...a, [id]: a[id] ? '' : String(saldo / 1000).replace('.', ',') }))

  const guardar = async () => {
    if (!usuario) return
    setGuardando(true)
    setError('')
    try {
      const id = await consolidarLote(usuario, seleccion.map((d) => ({ entregaId: d.e.id, pesoG: gramos(d.e.id) })))
      navegar(`/acopio/lotes/${id}?nuevo=1`)
    } catch (e) {
      setError(e instanceof SaldoInsuficiente ? e.message : `No se pudo guardar el lote: ${e}`)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div>
      <Cabecera rotulo="Consolidación" titulo="Armar un lote">
        No hace falta separar por finca: el lote guarda qué kilos de cada entrega lo componen.
        Al guardar, esos kilos quedan reservados en este equipo.
      </Cabecera>

      {equipo.estado === 'otro' && (
        <div className="aviso error" style={{ marginBottom: 16 }}><Alerta /> Este equipo no está autorizado para mover inventario.</div>
      )}

      <div className="dos-col">
        <section>
          <div className="fila entre" style={{ marginBottom: 10 }}>
            <span className="rotulo">Entregas en bodega</span>
            <label className="fila" style={{ gap: 6, fontSize: 14 }}>
              <input type="checkbox" checked={soloVerificadas} onChange={(e) => setSoloVerificadas(e.target.checked)} />
              Solo orígenes con evidencia completa
            </label>
          </div>
          {visibles.length === 0 && <div className="vacio">No hay entregas con saldo. <Link to="/acopio">Recibe café</Link>.</div>}
          {visibles.map(({ e, saldo }) => {
            const f = porFinca.get(e.finca_id)
            const activo = gramos(e.id) > 0
            const excede = gramos(e.id) > saldo
            return (
              <div key={e.id} className={`ficha borde-${f?.semaforo ?? 'gris'} ${activo ? 'sel' : ''}`}>
                <input type="checkbox" checked={activo} onChange={() => alternar(e.id, saldo)}
                  aria-label={`Incluir entrega de ${f?.finca.nombre}`} style={{ width: 20, height: 20 }} />
                <div className="cuerpo">
                  <b>{f?.finca.nombre}</b>
                  <small>{fecha(e.recibido_en)} · saldo {kg(saldo)} kg</small>
                  <div style={{ marginTop: 4 }}>{f && <Semaforo valor={f.semaforo} />}</div>
                </div>
                <div className="campo" style={{ width: 120 }}>
                  <input className="entrada" inputMode="decimal" placeholder="kg" value={asignado[e.id] ?? ''}
                    style={excede ? { borderColor: 'var(--cereza)' } : undefined}
                    onChange={(ev) => setAsignado((a) => ({ ...a, [e.id]: ev.target.value }))} aria-label="Kilos para el lote" />
                </div>
              </div>
            )
          })}
        </section>

        <aside className="hoja hoja-pad pegajoso">
          <span className="rotulo">Composición del lote</span>
          <div className="esten" style={{ fontSize: 56, margin: '8px 0 12px' }}>{kg(total)} <small style={{ fontSize: 22 }}>kg</small></div>
          <BarraMezcla segmentos={segmentos.map((s) => ({ etiqueta: s.nombre, g: s.g }))} />
          {conPendientes.length > 0 && (
            <div className="aviso" style={{ marginTop: 14 }}>
              <Alerta />
              <span>Incluye origen con pendientes ({conPendientes.map((f) => f!.finca.nombre).join(', ')}). El expediente lo mostrará.</span>
            </div>
          )}
          {excedidas.length > 0 && (
            <div className="aviso error" style={{ marginTop: 14 }}><Alerta /> Una asignación supera el saldo de su entrega.</div>
          )}
          {error && <div className="aviso error" style={{ marginTop: 14 }}>{error}</div>}
          <button className="btn btn-primario btn-grande" style={{ marginTop: 16 }}
            disabled={!seleccion.length || excedidas.length > 0 || guardando || equipo.estado === 'otro'} onClick={guardar}>
            Guardar lote y generar etiqueta
          </button>
        </aside>
      </div>
    </div>
  )
}
