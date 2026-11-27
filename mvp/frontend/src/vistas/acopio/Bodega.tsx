import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Cabecera } from '../../componentes/Marco'
import { SelloEstado, Semaforo } from '../../componentes/Sellos'
import { useEstadoOps, useFincas } from '../../lib/consultas'
import { db } from '../../lib/db'
import { diasDesde, fecha, kg, num } from '../../lib/formato'
import { saldosPorEntrega } from '../../lib/ops'

/** Riesgo de bodega: humedad alta × días esperando (Hernán: "los lotes se dañan mientras esperan"). */
function riesgo(humedad: number | null | undefined, dias: number) {
  if (!humedad) return null
  if (humedad > 12.5 && dias >= 2) return { nivel: 'rojo', texto: 'Humedad alta y días en bodega: despachar primero' }
  if (humedad > 12.5) return { nivel: 'amarillo', texto: 'Humedad sobre 12,5 %' }
  if (dias >= 5) return { nivel: 'amarillo', texto: `${dias} días esperando` }
  return null
}

export function Bodega() {
  const fincas = useFincas()
  const estadoOp = useEstadoOps()
  const datos = useLiveQuery(async () => {
    const [entregas, saldos] = await Promise.all([db.entregas.toArray(), saldosPorEntrega()])
    return entregas
      .map((e) => ({ e, saldo: saldos.get(e.id) ?? 0 }))
      .sort((a, b) => b.e.recibido_en.localeCompare(a.e.recibido_en))
  }, [])
  const porFinca = new Map((fincas ?? []).map((f) => [f.finca.id, f]))
  const enBodega = (datos ?? []).filter((d) => d.saldo > 0)
  const total = enBodega.reduce((s, d) => s + d.saldo, 0)
  const aptas = enBodega.filter((d) => porFinca.get(d.e.finca_id)?.semaforo === 'verde').reduce((s, d) => s + d.saldo, 0)
  const enRiesgo = enBodega.filter((d) => riesgo(d.e.humedad, diasDesde(d.e.recibido_en))).length

  return (
    <div>
      <Cabecera rotulo="Inventario del acopio" titulo="Bodega"
        acciones={<Link to="/acopio/mezcla" className="btn btn-primario">Armar un lote</Link>}>
        Saldo disponible de cada entrega. Lo que ya se asignó a un lote queda reservado aunque no se haya enviado.
      </Cabecera>

      <div className="hoja hoja-pad rejilla r3">
        <div className="cifra"><b>{kg(total)} kg</b><small>En bodega sin asignar</small></div>
        <div className="cifra"><b style={{ color: 'var(--hoja)' }}>{kg(aptas)} kg</b><small>De fincas con evidencia completa</small></div>
        <div className="cifra"><b style={{ color: enRiesgo ? 'var(--cereza)' : undefined }}>{enRiesgo}</b><small>Entregas con riesgo de humedad</small></div>
      </div>

      <section className="seccion">
        <div className="rotulo">Entregas con saldo</div>
        {enBodega.length === 0 && <div className="vacio">La bodega está vacía.</div>}
        {enBodega.length > 0 && (
          <div className="hoja tabla-scroll">
            <table className="planilla">
              <thead>
                <tr><th>Finca</th><th>Recibido</th><th className="num">Recibido</th><th className="num">Saldo</th><th>Humedad</th><th>Origen</th><th>Registro</th></tr>
              </thead>
              <tbody>
                {enBodega.map(({ e, saldo }) => {
                  const f = porFinca.get(e.finca_id)
                  const dias = diasDesde(e.recibido_en)
                  const r = riesgo(e.humedad, dias)
                  return (
                    <tr key={e.id}>
                      <td><b>{f?.finca.nombre ?? '—'}</b><div className="tenue" style={{ fontSize: 12.5 }}>{f?.productor}</div></td>
                      <td>{fecha(e.recibido_en)}<div className="tenue" style={{ fontSize: 12.5 }}>{dias === 0 ? 'hoy' : `${dias} d en bodega`}</div></td>
                      <td className="num">{kg(e.peso_g)} kg</td>
                      <td className="num"><b>{kg(saldo)} kg</b></td>
                      <td>{e.humedad ? `${num(e.humedad)} %` : '—'}{r && <div><span className={`chip ${r.nivel}`}>{r.texto}</span></div>}</td>
                      <td>{f && <Semaforo valor={f.semaforo} />}</td>
                      <td><SelloEstado estado={estadoOp?.(e._op) ?? 'confirmado'} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
