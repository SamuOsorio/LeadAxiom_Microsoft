import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { BarraMezcla } from '../../componentes/BarraMezcla'
import { useEquipoAutorizado } from '../../componentes/Equipo'
import { Cabecera } from '../../componentes/Marco'
import { QR, urlLote } from '../../componentes/QR'
import { SelloEstado, Semaforo } from '../../componentes/Sellos'
import { peorSemaforo, useEstadoOps, useFincas } from '../../lib/consultas'
import { db, leerMeta } from '../../lib/db'
import { fecha, kg } from '../../lib/formato'
import { compartirLote, despacharLote } from '../../lib/ops'
import { useSesion } from '../../lib/sesion'
import { useEstadoSync } from '../../lib/sync'

function useLotes() {
  return useLiveQuery(async () => {
    const [lotes, comps, entregas] = await Promise.all([db.lotes.toArray(), db.componentes.toArray(), db.entregas.toArray()])
    const ent = new Map(entregas.map((e) => [e.id, e]))
    return lotes
      .sort((a, b) => b.creado_en.localeCompare(a.creado_en))
      .map((l) => {
        const cs = comps.filter((c) => c.lote_id === l.id).map((c) => ({ ...c, entrega: ent.get(c.entrega_id) }))
        return { lote: l, comps: cs, total: cs.reduce((s, c) => s + c.peso_g, 0) }
      })
  }, [])
}

export function Lotes() {
  const lotes = useLotes()
  const fincas = useFincas()
  const estadoOp = useEstadoOps()
  const porFinca = new Map((fincas ?? []).map((f) => [f.finca.id, f]))
  return (
    <div>
      <Cabecera rotulo="Lotes consolidados" titulo="Lotes"
        acciones={<Link to="/acopio/mezcla" className="btn btn-primario">Armar un lote</Link>}>
        Cada lote lleva su etiqueta con QR. El QR solo contiene el identificador; ver el detalle exige permiso.
      </Cabecera>
      {lotes?.length === 0 && <div className="vacio">Aún no hay lotes.</div>}
      <div className="rejilla r2">
        {lotes?.map(({ lote, comps, total }) => {
          const ids = [...new Set(comps.map((c) => c.entrega?.finca_id).filter(Boolean))] as string[]
          const sem = peorSemaforo(ids.map((id) => porFinca.get(id)?.semaforo ?? 'incompleto'))
          return (
            <Link key={lote.id} to={`/acopio/lotes/${lote.id}`} className="hoja hoja-pad" style={{ textDecoration: 'none' }}>
              <div className="fila entre">
                <span className="esten" style={{ fontSize: 34 }}>{lote.codigo}</span>
                <SelloEstado estado={estadoOp?.(lote._op) ?? 'confirmado'} />
              </div>
              <div className="fila" style={{ margin: '8px 0 12px', gap: 16 }}>
                <span><b>{kg(total)} kg</b></span>
                <span className="tenue">{ids.length} {ids.length === 1 ? 'finca' : 'fincas'} · {comps.length} {comps.length === 1 ? 'entrega' : 'entregas'}</span>
                <Semaforo valor={sem} />
                {lote.estado === 'despachado' && <span className="chip">Despachado</span>}
              </div>
              <BarraMezcla segmentos={ids.map((id) => ({
                etiqueta: porFinca.get(id)?.finca.nombre ?? '—',
                g: comps.filter((c) => c.entrega?.finca_id === id).reduce((s, c) => s + c.peso_g, 0),
              }))} />
              <div className="tenue" style={{ fontSize: 13, marginTop: 10 }}>{fecha(lote.creado_en)}</div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

export function LoteAcopio() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { usuario } = useSesion()
  const lotes = useLotes()
  const fincas = useFincas()
  const estadoOp = useEstadoOps()
  const equipo = useEquipoAutorizado()
  const red = useEstadoSync()
  const exportadoras = useLiveQuery(() => leerMeta<{ id: string; nombre: string }[]>('exportadoras'), [])
  const accesos = useLiveQuery(() => db.accesos.where('lote_id').equals(id ?? '').toArray(), [id])
  const [destino, setDestino] = useState('Trilladora del Cauca')
  const [org, setOrg] = useState('')

  const dato = lotes?.find((l) => l.lote.id === id)
  if (lotes && !dato) return <div className="vacio">No hay un lote con ese identificador en este equipo.</div>
  if (!dato || !usuario) return null
  const { lote, comps, total } = dato
  const porFinca = new Map((fincas ?? []).map((f) => [f.finca.id, f]))
  const ids = [...new Set(comps.map((c) => c.entrega?.finca_id).filter(Boolean))] as string[]
  const sem = peorSemaforo(ids.map((i) => porFinca.get(i)?.semaforo ?? 'incompleto'))
  const municipios = [...new Set(ids.map((i) => porFinca.get(i)?.finca.departamento).filter(Boolean))].join(' · ')
  const estado = estadoOp?.(lote._op) ?? 'confirmado'
  const opcionesExpo = (exportadoras ?? []).filter((e) => !accesos?.some((a) => a.organizacion_id === e.id))

  return (
    <div>
      {params.get('nuevo') && (
        <div className="aviso ok no-imprimir" style={{ marginBottom: 16 }}>
          Lote guardado en el equipo y kilos reservados. Ya puedes hacer la mezcla física y marcar los sacos con esta etiqueta.
        </div>
      )}
      <Cabecera rotulo="Lote consolidado" titulo={lote.codigo}
        acciones={<>
          <button className="btn no-imprimir" onClick={() => window.print()}>Imprimir etiqueta</button>
          {estado === 'confirmado' && red.red !== 'sin_senal' && (
            <a className="btn btn-tinta no-imprimir" href={`/api/lotes/${lote.id}/expediente`} target="_blank" rel="noreferrer">Expediente PDF</a>
          )}
        </>} />

      <div className="saco">
        <div className="fila entre" style={{ alignItems: 'flex-start', gap: 20 }}>
          <div>
            <div className="marca-saco origen">Café de Colombia · pergamino seco</div>
            <div className="marca-saco codigo" style={{ margin: '6px 0' }}>{lote.codigo}</div>
            <div className="marca-saco" style={{ fontSize: 28 }}>{kg(total)} kg · {ids.length} {ids.length === 1 ? 'finca' : 'fincas'}</div>
            <div className="marca-saco" style={{ fontSize: 16, marginTop: 8, opacity: .75 }}>{municipios} · {fecha(lote.creado_en, false)}</div>
          </div>
          <div className="qr"><QR valor={urlLote(lote.id)} /></div>
        </div>
      </div>

      <div className="fila no-imprimir" style={{ marginTop: 14 }}>
        <SelloEstado estado={estado} grande />
        <Semaforo valor={sem} />
        {lote.estado === 'despachado' && <span className="chip">Despachado a {lote.destino} · {fecha(lote.despachado_en)}</span>}
      </div>

      <section className="seccion no-imprimir">
        <div className="rotulo">Composición</div>
        <div className="hoja hoja-pad">
          <BarraMezcla segmentos={ids.map((i) => ({
            etiqueta: porFinca.get(i)?.finca.nombre ?? '—',
            g: comps.filter((c) => c.entrega?.finca_id === i).reduce((s, c) => s + c.peso_g, 0),
          }))} />
        </div>
        <div className="hoja tabla-scroll" style={{ marginTop: 12 }}>
          <table className="planilla">
            <thead><tr><th>Finca</th><th>Entrega</th><th className="num">Asignado</th><th>Evidencia</th><th>Pendiente</th></tr></thead>
            <tbody>
              {comps.map((c) => {
                const f = c.entrega ? porFinca.get(c.entrega.finca_id) : undefined
                return (
                  <tr key={c.entrega_id}>
                    <td><Link to={`/fincas/${f?.finca.id}`}><b>{f?.finca.nombre}</b></Link><div className="tenue" style={{ fontSize: 12.5 }}>{f?.productor}</div></td>
                    <td>{fecha(c.entrega?.recibido_en)}<div className="tenue" style={{ fontSize: 12.5 }}>{c.entrega && kg(c.entrega.peso_g)} kg recibidos</div></td>
                    <td className="num"><b>{kg(c.peso_g)} kg</b></td>
                    <td>{f && <Semaforo valor={f.semaforo} />}</td>
                    <td style={{ fontSize: 13 }}>{f?.pendientes[0]?.mensaje ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="rejilla r2 seccion no-imprimir">
        <div className="hoja hoja-pad">
          <span className="rotulo">Compartir el expediente</span>
          <p className="tenue" style={{ fontSize: 14, margin: '6px 0 12px' }}>
            La exportadora verá composición, parcelas y evidencias. El número predial se omite.
          </p>
          {accesos?.map((a) => (
            <div key={a.id} className="fila" style={{ marginBottom: 8 }}>
              <span>{exportadoras?.find((e) => e.id === a.organizacion_id)?.nombre ?? 'Exportadora'}</span>
              <SelloEstado estado={estadoOp?.(a._op) ?? 'confirmado'} />
            </div>
          ))}
          {usuario.rol === 'operador' && opcionesExpo.length > 0 && (
            <div className="fila">
              <select className="entrada" style={{ flex: 1 }} value={org} onChange={(e) => setOrg(e.target.value)}>
                <option value="">Elegir exportadora…</option>
                {opcionesExpo.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
              <button className="btn" disabled={!org} onClick={async () => {
                const o = opcionesExpo.find((x) => x.id === org)
                if (o) await compartirLote(usuario, lote.id, lote.codigo, o)
                setOrg('')
              }}>Compartir</button>
            </div>
          )}
        </div>
        <div className="hoja hoja-pad">
          <span className="rotulo">Despacho a trilla</span>
          {lote.estado === 'despachado' ? (
            <p style={{ marginTop: 8 }}>Salió hacia <b>{lote.destino}</b> el {fecha(lote.despachado_en)}.</p>
          ) : usuario.rol === 'operador' ? (
            <>
              <p className="tenue" style={{ fontSize: 14, margin: '6px 0 12px' }}>Registra la salida con el mismo código del saco.</p>
              <div className="fila">
                <input className="entrada" style={{ flex: 1 }} value={destino} onChange={(e) => setDestino(e.target.value)} aria-label="Destino" />
                <button className="btn btn-tinta" disabled={!destino.trim() || equipo.estado === 'otro'}
                  onClick={() => despacharLote(usuario, lote.id, lote.codigo, destino.trim())}>Despachar</button>
              </div>
            </>
          ) : <p className="tenue">Lo registra el jefe de acopio.</p>}
        </div>
      </div>
    </div>
  )
}
