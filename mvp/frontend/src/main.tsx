import '@fontsource-variable/archivo/wdth'
import '@fontsource/big-shoulders-stencil-display/800'
import '@fontsource/ibm-plex-mono/400'
import '@fontsource/ibm-plex-mono/500'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { Marco } from './componentes/Marco'
import './estilos/base.css'
import { inicioPorRol, ProveedorSesion, useSesion } from './lib/sesion'
import { Bodega } from './vistas/acopio/Bodega'
import { LoteAcopio, Lotes } from './vistas/acopio/Lotes'
import { NuevaMezcla } from './vistas/acopio/Mezcla'
import { Recepcion } from './vistas/acopio/Recepcion'
import { FincaDetalle } from './vistas/campo/FincaDetalle'
import { FincaNueva } from './vistas/campo/FincaNueva'
import { Fincas } from './vistas/campo/Fincas'
import { Ingreso } from './vistas/Ingreso'
import { ExpedienteLote } from './vistas/portal/ExpedienteLote'
import { FincaPortal } from './vistas/portal/FincaPortal'
import { Portal } from './vistas/portal/Portal'
import { Sincronizacion } from './vistas/Sincronizacion'

registerSW({ immediate: true })

function Protegida({ roles, children }: { roles?: string[]; children: ReactNode }) {
  const { usuario, cargando } = useSesion()
  if (cargando) return null
  if (!usuario) return <Navigate to="/ingreso" replace />
  if (roles && !roles.includes(usuario.rol)) return <Navigate to={inicioPorRol(usuario)} replace />
  return <>{children}</>
}

function Inicio() {
  const { usuario, cargando } = useSesion()
  if (cargando) return null
  return <Navigate to={usuario ? inicioPorRol(usuario) : '/ingreso'} replace />
}

/** Destino del QR: el mismo enlace abre la vista correcta según el rol. */
function AbrirLote() {
  const { id } = useParams()
  const { usuario, cargando } = useSesion()
  if (cargando) return null
  if (!usuario) return <Navigate to={`/ingreso?volver=/lote/${id}`} replace />
  return <Navigate to={usuario.rol === 'revisor' ? `/portal/lotes/${id}` : `/acopio/lotes/${id}`} replace />
}

const CAMPO = ['operador', 'tecnico']

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProveedorSesion>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/ingreso" element={<Ingreso />} />
          <Route path="/lote/:id" element={<AbrirLote />} />
          <Route element={<Protegida><Marco /></Protegida>}>
            <Route path="/acopio" element={<Protegida roles={['operador']}><Recepcion /></Protegida>} />
            <Route path="/acopio/bodega" element={<Protegida roles={['operador']}><Bodega /></Protegida>} />
            <Route path="/acopio/mezcla" element={<Protegida roles={['operador']}><NuevaMezcla /></Protegida>} />
            <Route path="/acopio/lotes" element={<Protegida roles={CAMPO}><Lotes /></Protegida>} />
            <Route path="/acopio/lotes/:id" element={<Protegida roles={CAMPO}><LoteAcopio /></Protegida>} />
            <Route path="/fincas" element={<Protegida roles={CAMPO}><Fincas /></Protegida>} />
            <Route path="/fincas/nueva" element={<Protegida roles={CAMPO}><FincaNueva /></Protegida>} />
            <Route path="/fincas/:id" element={<Protegida roles={CAMPO}><FincaDetalle /></Protegida>} />
            <Route path="/sync" element={<Protegida roles={CAMPO}><Sincronizacion /></Protegida>} />
            <Route path="/portal" element={<Protegida roles={['revisor']}><Portal /></Protegida>} />
            <Route path="/portal/lotes/:id" element={<Protegida roles={['revisor']}><ExpedienteLote /></Protegida>} />
            <Route path="/portal/fincas/:id" element={<Protegida roles={['revisor']}><FincaPortal /></Protegida>} />
          </Route>
          <Route path="*" element={<Inicio />} />
        </Routes>
      </BrowserRouter>
    </ProveedorSesion>
  </StrictMode>,
)
