import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pin } from '../../componentes/Iconos'
import { Cabecera } from '../../componentes/Marco'
import { registrarFinca, type DatosFinca } from '../../lib/ops'
import { useSesion } from '../../lib/sesion'

const DEPTOS = ['Cauca', 'Huila', 'Nariño', 'Antioquia', 'Caldas', 'Quindío', 'Risaralda', 'Tolima', 'Santander', 'Valle del Cauca', 'Cundinamarca', 'Boyacá']

export function FincaNueva() {
  const { usuario } = useSesion()
  const navegar = useNavigate()
  const [d, setD] = useState<DatosFinca>({
    productor: '', nombre: '', municipio: '', departamento: 'Cauca', tipoIdentificador: 'npn', codigo: '',
  })
  const [hectareas, setHectareas] = useState('')
  const [gps, setGps] = useState<'' | 'buscando' | 'error'>('')
  const [error, setError] = useState('')
  const set = (k: keyof DatosFinca, v: unknown) => setD((x) => ({ ...x, [k]: v }))

  const codigo = (d.codigo ?? '').replace(/\s/g, '')
  const soloDigitos = /^\d*$/.test(codigo)
  const npnOk = d.tipoIdentificador !== 'npn' || codigo.length === 0 || codigo.length === 30
  const valido = d.productor.trim() && d.nombre.trim() && d.municipio.trim() && soloDigitos && npnOk

  const tomarPunto = () => {
    setGps('buscando')
    navigator.geolocation.getCurrentPosition(
      (p) => { set('punto', { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6) }); setGps('') },
      () => setGps('error'),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!usuario || !valido) return
    try {
      const ha = hectareas ? Number(hectareas.replace(',', '.')) : undefined
      const id = await registrarFinca(usuario, { ...d, codigo, hectareas: ha && ha > 0 ? ha : undefined })
      navegar(`/fincas/${id}`)
    } catch (err) {
      setError(`No se pudo guardar en el equipo: ${err}. Los datos siguen en el formulario.`)
    }
  }

  return (
    <form className="estrecho" style={{ margin: '0 auto' }} onSubmit={guardar}>
      <Cabecera rotulo="Registro asistido" titulo="Registrar finca">
        Se guarda en el equipo aunque no haya señal. El número predial se consulta en catastro al sincronizar.
      </Cabecera>

      <section className="hoja hoja-pad">
        <span className="rotulo">Productor y finca</span>
        <div className="rejilla r2" style={{ marginTop: 12 }}>
          <div className="campo">
            <label htmlFor="prod">Productor(a)</label>
            <input id="prod" className="entrada" value={d.productor} onChange={(e) => set('productor', e.target.value)} required />
          </div>
          <div className="campo">
            <label htmlFor="doc">Documento <span className="tenue">(opcional)</span></label>
            <input id="doc" className="entrada" inputMode="numeric" value={d.documento ?? ''} onChange={(e) => set('documento', e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="fin">Nombre de la finca</label>
            <input id="fin" className="entrada" value={d.nombre} onChange={(e) => set('nombre', e.target.value)} required />
          </div>
          <div className="campo">
            <label htmlFor="ha">Hectáreas declaradas</label>
            <input id="ha" className="entrada" inputMode="decimal" placeholder="1,4" value={hectareas} onChange={(e) => setHectareas(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="dep">Departamento</label>
            <select id="dep" className="entrada" value={d.departamento} onChange={(e) => set('departamento', e.target.value)}>
              {DEPTOS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="mun">Municipio</label>
            <input id="mun" className="entrada" value={d.municipio} onChange={(e) => set('municipio', e.target.value)} required />
          </div>
          <div className="campo">
            <label htmlFor="ver">Vereda</label>
            <input id="ver" className="entrada" value={d.vereda ?? ''} onChange={(e) => set('vereda', e.target.value)} />
          </div>
          <div className="campo">
            <label>Punto GPS</label>
            <button type="button" className="btn" onClick={tomarPunto} disabled={gps === 'buscando'}>
              <Pin /> {d.punto ? `${d.punto.lat}, ${d.punto.lon}` : gps === 'buscando' ? 'Buscando señal GPS…' : 'Tomar mi ubicación'}
            </button>
            {gps === 'error' && <span className="ayuda cereza">No se obtuvo la ubicación. Se puede registrar sin punto.</span>}
          </div>
        </div>
      </section>

      <section className="hoja hoja-pad seccion">
        <span className="rotulo">Identificación del predio</span>
        <p className="tenue" style={{ fontSize: 14, margin: '6px 0 12px' }}>
          Viene en el recibo del impuesto predial. Se guarda como texto: los ceros iniciales se conservan.
        </p>
        <div className="segmentado" role="group" aria-label="Tipo de identificador">
          {([['npn', 'Número predial (30 dígitos)'], ['anterior', 'Código anterior'], ['sin_numero', 'No lo tiene']] as const).map(([v, t]) => (
            <button type="button" key={v} aria-pressed={d.tipoIdentificador === v} onClick={() => set('tipoIdentificador', v)}>{t}</button>
          ))}
        </div>
        {d.tipoIdentificador !== 'sin_numero' ? (
          <div className="campo" style={{ marginTop: 14 }}>
            <label htmlFor="npn">Número</label>
            <input id="npn" className="entrada mono" inputMode="numeric" autoComplete="off" value={d.codigo ?? ''}
              onChange={(e) => set('codigo', e.target.value)} placeholder="000000000000000000000000000000" />
            <span className="ayuda" style={{ color: !soloDigitos || !npnOk ? 'var(--cereza)' : undefined }}>
              {!soloDigitos ? 'Solo dígitos.' : d.tipoIdentificador === 'npn' ? `${codigo.length}/30 dígitos` : `${codigo.length} dígitos`}
            </span>
          </div>
        ) : (
          <div className="aviso info" style={{ marginTop: 14 }}>
            Ruta asistida: el técnico levanta el polígono caminando el lindero con GPS o importa un GeoJSON con su procedencia.
            La recepción del café sigue disponible.
          </div>
        )}
      </section>

      {error && <div className="aviso error seccion">{error}</div>}
      <button className="btn btn-primario btn-grande seccion" disabled={!valido}>Guardar finca</button>
    </form>
  )
}
