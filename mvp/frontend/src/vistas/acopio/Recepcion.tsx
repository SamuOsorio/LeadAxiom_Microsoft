import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alerta, Check } from '../../componentes/Iconos'
import { Cabecera } from '../../componentes/Marco'
import { SelloEstado, Semaforo } from '../../componentes/Sellos'
import { useEquipoAutorizado } from '../../componentes/Equipo'
import { useEstadoOps, useFincas, type FincaLocal } from '../../lib/consultas'
import { db } from '../../lib/db'
import { fecha, kg, num } from '../../lib/formato'
import { registrarEntrega } from '../../lib/ops'
import { useSesion } from '../../lib/sesion'

function aGramos(texto: string): number | null {
  const t = texto.trim()
  // "1.250,5" (es-CO) o "62.5" (teclado numérico del celular)
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  if (!Number.isFinite(n) || n <= 0 || n > 5000) return null
  return Math.round(n * 1000)
}

export function Recepcion() {
  const { usuario } = useSesion()
  const fincas = useFincas()
  const estadoOp = useEstadoOps()
  const equipo = useEquipoAutorizado()
  const [busca, setBusca] = useState('')
  const [finca, setFinca] = useState<FincaLocal | null>(null)
  const [peso, setPeso] = useState('')
  const [humedad, setHumedad] = useState('')
  const [factor, setFactor] = useState('')
  const [error, setError] = useState('')
  const [ultimo, setUltimo] = useState<string | null>(null)

  const hoy = useLiveQuery(async () => {
    const inicio = new Date()
    inicio.setHours(0, 0, 0, 0)
    return db.entregas.where('recibido_en').aboveOrEqual(inicio.toISOString()).reverse().sortBy('recibido_en')
  }, [])
  const nombres = useMemo(() => new Map((fincas ?? []).map((f) => [f.finca.id, f.finca.nombre])), [fincas])
  const ticket = useLiveQuery(() => (ultimo ? db.entregas.get(ultimo) : undefined), [ultimo])

  const filtradas = (fincas ?? []).filter((f) => {
    const q = busca.trim().toLowerCase()
    return !q || `${f.finca.nombre} ${f.productor} ${f.finca.vereda ?? ''} ${f.finca.municipio}`.toLowerCase().includes(q)
  })

  const g = aGramos(peso)
  const h = humedad ? Number(humedad.replace(',', '.')) : undefined
  const humedadAlta = h !== undefined && h > 12.5

  const guardar = async () => {
    if (!usuario || !finca || !g) return
    setError('')
    try {
      const id = await registrarEntrega(usuario, {
        fincaId: finca.finca.id, fincaNombre: finca.finca.nombre, pesoG: g,
        humedad: h, factor: factor ? Number(factor.replace(',', '.')) : undefined,
      })
      setUltimo(id)
      setPeso('')
      setHumedad('')
      setFactor('')
      setFinca(null)
      setBusca('')
    } catch (e) {
      // El formulario conserva los valores para reintentar.
      setError(`No se pudo guardar en el equipo: ${e instanceof Error ? e.message : e}. Los datos siguen en el formulario.`)
    }
  }

  const reciboWhatsApp = ticket && (() => {
    const f = fincas?.find((x) => x.finca.id === ticket.finca_id)
    const texto = `${equipo.acopio ?? 'Acopio'} · Recibo de café pergamino\n${f?.productor ?? ''} · Finca ${f?.finca.nombre ?? ''}\n` +
      `${kg(ticket.peso_g)} kg${ticket.humedad ? ` · humedad ${num(ticket.humedad)}%` : ''}\n${fecha(ticket.recibido_en)}\n` +
      `Registro ${ticket.id.slice(0, 8).toUpperCase()}`
    return `https://wa.me/?text=${encodeURIComponent(texto)}`
  })()

  return (
    <div className="estrecho" style={{ margin: '0 auto' }}>
      <Cabecera rotulo="Recepción · pergamino seco" titulo="Recibir café">
        Lo que ya anotas en la planilla, ahora en el equipo. Funciona sin señal: se envía cuando vuelva.
      </Cabecera>

      {equipo.estado === 'otro' && (
        <div className="aviso error" style={{ marginBottom: 16 }}>
          <Alerta />
          <span>Este equipo no está autorizado para mover inventario del acopio. <Link to="/sync">Ver autorización</Link></span>
        </div>
      )}
      {equipo.estado === 'ninguno' && (
        <div className="aviso" style={{ marginBottom: 16 }}>
          <Alerta />
          <span>Ningún equipo está autorizado como báscula del acopio. <Link to="/sync"><b>Autorizar este equipo</b></Link></span>
        </div>
      )}

      {ticket && (
        <div className="tiquete" style={{ marginBottom: 22 }}>
          <div className="fila entre">
            <span className="rotulo">Tiquete de báscula</span>
            <SelloEstado estado={estadoOp?.(ticket._op) ?? 'local'} grande />
          </div>
          <div className="esten" style={{ fontSize: 54, margin: '10px 0 4px' }}>{kg(ticket.peso_g)} kg</div>
          <dl>
            <dt>Finca</dt><dd>{nombres.get(ticket.finca_id)}</dd>
            <dt>Humedad</dt><dd>{ticket.humedad ? `${num(ticket.humedad)} %` : '—'}</dd>
            <dt>Recibido</dt><dd>{fecha(ticket.recibido_en)}</dd>
            <dt>Registro</dt><dd className="mono">{ticket.id.slice(0, 8).toUpperCase()}</dd>
          </dl>
          <div className="linea" />
          <div className="fila">
            <a className="btn btn-chico" href={reciboWhatsApp ?? '#'} target="_blank" rel="noreferrer">Recibo por WhatsApp</a>
            <button className="btn btn-plano" onClick={() => setUltimo(null)}>Cerrar</button>
          </div>
        </div>
      )}

      <section className="hoja hoja-pad">
        <div className="fila entre" style={{ marginBottom: 10 }}>
          <span className="rotulo">1 · ¿De qué finca viene?</span>
          <Link to="/fincas/nueva" className="btn btn-plano btn-chico">+ Finca nueva</Link>
        </div>
        {finca ? (
          <div className={`ficha sel borde-${finca.semaforo}`}>
            <div className="cuerpo">
              <b>{finca.finca.nombre}</b>
              <small>{finca.productor} · {finca.finca.vereda ? `${finca.finca.vereda}, ` : ''}{finca.finca.municipio}</small>
              {finca.pendientes.length > 0 && (
                <div style={{ marginTop: 6 }}><span className="chip amarillo">{finca.pendientes[0].mensaje}</span></div>
              )}
            </div>
            <button className="btn btn-plano btn-chico" onClick={() => setFinca(null)}>Cambiar</button>
          </div>
        ) : (
          <>
            <input className="entrada" placeholder="Buscar por finca, productor o vereda" value={busca}
              onChange={(e) => setBusca(e.target.value)} aria-label="Buscar finca" />
            <div style={{ marginTop: 10, maxHeight: 300, overflowY: 'auto' }}>
              {filtradas.map((f) => (
                <div key={f.finca.id} className={`ficha clic borde-${f.semaforo}`} role="button" tabIndex={0}
                  onClick={() => setFinca(f)} onKeyDown={(e) => e.key === 'Enter' && setFinca(f)}>
                  <div className="cuerpo">
                    <b>{f.finca.nombre}</b>
                    <small>{f.productor} · {f.finca.municipio}</small>
                  </div>
                  <Semaforo valor={f.semaforo} />
                </div>
              ))}
              {fincas && filtradas.length === 0 && <div className="vacio">Ninguna finca coincide. Regístrala primero.</div>}
            </div>
          </>
        )}

        <div className="separador" style={{ margin: '20px 0' }} />
        <span className="rotulo">2 · Peso en báscula</span>
        <div className="bascula" style={{ marginTop: 10 }}>
          <span className="unidad">KG · PERGAMINO SECO</span>
          <input inputMode="decimal" placeholder="0,0" value={peso} onChange={(e) => setPeso(e.target.value)} aria-label="Peso en kilogramos" />
        </div>
        {peso && !g && <div className="cereza" style={{ fontSize: 13, marginTop: 6 }}>Escribe un peso válido (hasta 5.000 kg).</div>}

        <div className="rejilla r2" style={{ marginTop: 16 }}>
          <div className="campo">
            <label htmlFor="hum">Humedad %</label>
            <input id="hum" className="entrada" inputMode="decimal" placeholder="11,5" value={humedad} onChange={(e) => setHumedad(e.target.value)} />
            {humedadAlta && <span className="ayuda" style={{ color: 'var(--ambar)' }}>Sobre 12,5 %: riesgo en bodega, conviene despacharlo primero.</span>}
          </div>
          <div className="campo">
            <label htmlFor="fac">Factor de rendimiento</label>
            <input id="fac" className="entrada" inputMode="decimal" placeholder="94" value={factor} onChange={(e) => setFactor(e.target.value)} />
          </div>
        </div>

        {error && <div className="aviso error" style={{ marginTop: 14 }}>{error}</div>}
        <button className="btn btn-primario btn-grande" style={{ marginTop: 20 }} disabled={!finca || !g || equipo.estado === 'otro'} onClick={guardar}>
          <Check /> Guardar recepción
        </button>
        <p className="tenue" style={{ fontSize: 13, marginTop: 10, textAlign: 'center' }}>
          El pago no depende del registro: el café se paga igual.
        </p>
      </section>

      <section className="seccion">
        <div className="rotulo">Recibido hoy</div>
        {hoy?.length ? hoy.map((e) => (
          <div key={e.id} className="ficha">
            <div className="cuerpo">
              <b>{nombres.get(e.finca_id) ?? 'Finca'}</b>
              <small>{fecha(e.recibido_en)}{e.humedad ? ` · ${num(e.humedad)} % hum.` : ''}</small>
            </div>
            <span className="esten" style={{ fontSize: 26 }}>{kg(e.peso_g)}<small style={{ fontSize: 14 }}> kg</small></span>
            <SelloEstado estado={estadoOp?.(e._op) ?? 'confirmado'} />
          </div>
        )) : <div className="vacio">Todavía no hay recepciones hoy.</div>}
      </section>
    </div>
  )
}
