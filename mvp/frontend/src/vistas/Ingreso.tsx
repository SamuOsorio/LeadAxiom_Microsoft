import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Grano } from '../componentes/Iconos'
import { api, ErrorApi, SinConexion } from '../lib/api'
import { ROL } from '../lib/formato'
import { inicioPorRol, useSesion } from '../lib/sesion'

interface Demo {
  usuario: string
  nombre: string
  rol: string
  organizacion: string
  pin: string | null
}

const RESPALDO: Demo[] = [
  { usuario: 'hernan', nombre: 'Hernán Muñoz', rol: 'operador', organizacion: 'Cooperativa Cafetera La Ladera (demo)', pin: '2468' },
  { usuario: 'diana', nombre: 'Diana Ortiz', rol: 'tecnico', organizacion: 'Cooperativa Cafetera La Ladera (demo)', pin: '1357' },
  { usuario: 'laura', nombre: 'Laura Restrepo', rol: 'revisor', organizacion: 'Exportadora Café del Pacífico (demo)', pin: '1111' },
  { usuario: 'mateo', nombre: 'Mateo Quintero', rol: 'revisor', organizacion: 'Exportadora Altamar (demo)', pin: '9999' },
]

export function Ingreso() {
  const { usuario, ingresar } = useSesion()
  const navegar = useNavigate()
  const [params] = useSearchParams()
  const [demo, setDemo] = useState<Demo[]>(RESPALDO)
  const [sel, setSel] = useState<Demo | null>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    api<Demo[]>('/api/demo/usuarios').then(setDemo).catch(() => undefined)
  }, [])

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sel) return
    setEnviando(true)
    setError('')
    try {
      const u = await ingresar(sel.usuario, pin)
      navegar(params.get('volver') ?? inicioPorRol(u), { replace: true })
    } catch (err) {
      setError(err instanceof SinConexion ? 'Para ingresar la primera vez se necesita señal.'
        : err instanceof ErrorApi ? err.message : 'No se pudo ingresar')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="ingreso">
      <section className="ingreso-arte">
        <div className="fila"><Grano width={38} height={38} /><span className="esten" style={{ fontSize: 26 }}>LeadAxiom</span></div>
        <div>
          <div className="grande">Del palo<br />a la <em>taza,</em><br />sin perder<br />el rastro.</div>
          <p>Registro de entregas y mezclas en el acopio, aun sin señal. Cada lote conserva qué fincas lo componen,
            con su parcela y la evidencia satelital que pide la exportadora.</p>
          <div className="ruta" aria-hidden>
            <span>Finca</span><span>Beneficio</span><span className="activo">Acopio</span><span>Trilla</span><span>Exportación</span>
          </div>
        </div>
        <small style={{ opacity: .55, fontSize: 12 }}>Prototipo MVP · Hackathon Microsoft × LEAD · datos de demostración</small>
      </section>
      <section className="ingreso-form">
        {usuario && (
          <div className="aviso info" style={{ marginBottom: 18 }}>
            Sesión activa de {usuario.nombre}. Ingresar con otra persona conserva su cola de envíos por separado.
          </div>
        )}
        <span className="rotulo">Escenario de demostración</span>
        <h1 style={{ margin: '6px 0 18px' }}>¿Quién recibe hoy?</h1>
        <form onSubmit={entrar}>
          <div role="group" aria-label="Personas de la demostración">
            {demo.map((d) => (
              <button type="button" key={d.usuario} className="persona" aria-pressed={sel?.usuario === d.usuario}
                onClick={() => { setSel(d); setPin(d.pin ?? ''); setError('') }}>
                <span className="ini">{d.nombre.split(' ').map((x) => x[0]).slice(0, 2).join('')}</span>
                <span style={{ flex: 1 }}>
                  <b>{d.nombre}</b>
                  <small>{ROL[d.rol]} · {d.organizacion}</small>
                </span>
                <span className="mono tenue">PIN {d.pin}</span>
              </button>
            ))}
          </div>
          <div className="campo" style={{ marginTop: 18 }}>
            <label htmlFor="pin">PIN</label>
            <input id="pin" className="entrada mono" inputMode="numeric" autoComplete="off" value={pin}
              onChange={(e) => setPin(e.target.value)} placeholder="••••" />
          </div>
          {error && <div className="aviso error" style={{ marginTop: 12 }}>{error}</div>}
          <button className="btn btn-primario btn-grande" style={{ marginTop: 16 }} disabled={!sel || !pin || enviando}>
            {enviando ? 'Ingresando…' : sel ? `Ingresar como ${sel.nombre.split(' ')[0]}` : 'Elige una persona'}
          </button>
        </form>
      </section>
    </div>
  )
}
