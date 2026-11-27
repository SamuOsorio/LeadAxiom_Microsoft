import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { haceCuanto, ROL } from '../lib/formato'
import { useSesion } from '../lib/sesion'
import { useEstadoSync } from '../lib/sync'
import { Bascula, Etiqueta, Expediente, Grano, Ladera, Mezcla, Nube, Sacos } from './Iconos'

interface Enlace {
  a: string
  texto: string
  icono: ReactNode
  fin?: boolean
}

const ENLACES: Record<string, Enlace[]> = {
  operador: [
    { a: '/acopio', texto: 'Recibir', icono: <Bascula />, fin: true },
    { a: '/acopio/bodega', texto: 'Bodega', icono: <Sacos /> },
    { a: '/acopio/mezcla', texto: 'Mezclar', icono: <Mezcla /> },
    { a: '/acopio/lotes', texto: 'Lotes', icono: <Etiqueta /> },
    { a: '/fincas', texto: 'Fincas', icono: <Ladera /> },
  ],
  tecnico: [
    { a: '/fincas', texto: 'Fincas', icono: <Ladera />, fin: true },
    { a: '/fincas/nueva', texto: 'Registrar', icono: <Etiqueta /> },
    { a: '/sync', texto: 'Envíos', icono: <Nube /> },
  ],
  revisor: [
    { a: '/portal', texto: 'Expedientes', icono: <Expediente />, fin: true },
  ],
}

const TEXTO_RED = {
  en_linea: 'Con señal',
  sin_senal: 'Sin señal',
  sincronizando: 'Enviando…',
  sesion_vencida: 'Sesión vencida',
}

export function PildoraRed() {
  const { usuario } = useSesion()
  const e = useEstadoSync()
  const pendientes = useLiveQuery(
    () => db.ops.filter((o) => o.actor === usuario?.id && (o.estado === 'local' || o.estado === 'pendiente')).count(),
    [usuario?.id],
  )
  if (usuario?.rol === 'revisor') {
    return <span className={`red ${e.red}`}><span className="punto" />{TEXTO_RED[e.red]}</span>
  }
  return (
    <Link to="/sync" className={`red ${e.red}`} title={`Última sincronización: ${haceCuanto(e.ultimaSync)}`}>
      <span className="punto" />
      {TEXTO_RED[e.red]}
      {!!pendientes && <span className="cuenta">{pendientes}</span>}
    </Link>
  )
}

export function Marco() {
  const { usuario, salir } = useSesion()
  const [menu, setMenu] = useState(false)
  const navegar = useNavigate()
  const e = useEstadoSync()
  if (!usuario) return null
  const enlaces = ENLACES[usuario.rol]
  const iniciales = usuario.nombre.split(' ').map((p) => p[0]).slice(0, 2).join('')
  return (
    <div className="app">
      <header className="barra">
        <div className="barra-in">
          <Link to="/" className="marca" aria-label="Inicio">
            <Grano />
            <span className="marca-texto"><b>LeadAxiom</b><span>Origen del café</span></span>
          </Link>
          <span className="lugar">{usuario.organizacion.nombre}</span>
          <nav className="nav-escritorio" aria-label="Principal">
            {enlaces.map((l) => (
              <NavLink key={l.a} to={l.a} end={l.fin} className={({ isActive }) => (isActive ? 'activo' : '')}>{l.texto}</NavLink>
            ))}
            {usuario.rol === 'operador' && (
              <NavLink to="/sync" className={({ isActive }) => (isActive ? 'activo' : '')}>Envíos</NavLink>
            )}
          </nav>
          <span className="esp" />
          <PildoraRed />
          <div style={{ position: 'relative' }}>
            <button className="usuario-btn" onClick={() => setMenu(!menu)} aria-expanded={menu}>
              <span className="ini">{iniciales}</span>
              <span className="oculto-movil">{usuario.nombre.split(' ')[0]}</span>
            </button>
            {menu && (
              <div className="hoja hoja-pad" style={{ position: 'absolute', right: 0, top: 44, width: 260, zIndex: 1000 }}>
                <b>{usuario.nombre}</b>
                <div className="tenue" style={{ fontSize: 13 }}>{ROL[usuario.rol]} · {usuario.organizacion.nombre}</div>
                <div className="separador" />
                <button className="btn btn-chico" style={{ width: '100%' }} onClick={async () => {
                  setMenu(false)
                  await salir()
                  navegar('/ingreso')
                }}>Cambiar de usuario</button>
              </div>
            )}
          </div>
        </div>
      </header>
      {e.red === 'sesion_vencida' && (
        <div className="aviso error" style={{ borderRadius: 0, justifyContent: 'center' }}>
          La sesión venció. Lo guardado sigue en el equipo: <Link to="/ingreso"><b>ingresa de nuevo como {usuario.nombre}</b></Link> para enviarlo.
        </div>
      )}
      <main className="contenido">
        <Outlet />
      </main>
      <nav className="nav-movil" aria-label="Principal">
        {enlaces.map((l) => (
          <NavLink key={l.a} to={l.a} end={l.fin} className={({ isActive }) => (isActive ? 'activo' : '')}>
            {l.icono}
            {l.texto}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export function Cabecera({ rotulo, titulo, children, acciones }: {
  rotulo: string; titulo: ReactNode; children?: ReactNode; acciones?: ReactNode
}) {
  return (
    <div className="cabecera">
      <div className="titulo">
        <span className="rotulo">{rotulo}</span>
        <h1>{titulo}</h1>
        {children && <p>{children}</p>}
      </div>
      {acciones && <div className="fila">{acciones}</div>}
    </div>
  )
}
