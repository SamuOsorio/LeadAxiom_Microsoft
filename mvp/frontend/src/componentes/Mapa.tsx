import L from './leafletGlobal'
import '@geoman-io/leaflet-geoman-free'
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'

export interface CapaMapa {
  geojson: GeoJSON.Polygon | GeoJSON.MultiPolygon
  tipo: 'lindero' | 'parcela' | 'historica'
  color?: string
  etiqueta?: string
}

type Poligono = GeoJSON.Polygon | GeoJSON.MultiPolygon

interface Props {
  capas: CapaMapa[]
  punto?: { lat: number; lon: number } | null
  /** 'dibujar': trazar un polígono nuevo; 'editar': mover vértices de `semilla`. */
  modo?: 'ver' | 'dibujar' | 'editar' | 'caminar'
  semilla?: Poligono | null
  vertices?: [number, number][]
  onGeometria?: (g: Poligono | null) => void
  alto?: boolean
}

const ESTILO: Record<CapaMapa['tipo'], L.PathOptions> = {
  lindero: { color: '#f1e8d6', weight: 2.5, dashArray: '7 6', fillOpacity: 0.06, fillColor: '#f1e8d6' },
  parcela: { color: '#3f6b3a', weight: 3, fillOpacity: 0.28 },
  historica: { color: '#7d7166', weight: 1.5, dashArray: '2 5', fillOpacity: 0 },
}

export function Mapa({ capas, punto, modo = 'ver', semilla, vertices, onGeometria, alto }: Props) {
  const div = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const grupo = useRef<L.FeatureGroup | null>(null)
  const edicion = useRef<L.Layer | null>(null)
  const cb = useRef(onGeometria)
  cb.current = onGeometria

  useEffect(() => {
    if (!div.current) return
    const m = L.map(div.current, { zoomControl: true, attributionControl: true }).setView([2.6, -76.4], 8)
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19, attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics',
    })
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© colaboradores de OpenStreetMap',
    })
    sat.addTo(m)
    L.control.layers({ Satélite: sat, Mapa: osm }, undefined, { position: 'topright' }).addTo(m)
    L.control.scale({ imperial: false }).addTo(m)
    grupo.current = L.featureGroup().addTo(m)
    m.pm.setLang('es')
    m.pm.setGlobalOptions({ pathOptions: { color: '#a8321e', weight: 3, fillOpacity: 0.25 }, snappable: true })
    mapa.current = m
    return () => {
      m.remove()
      mapa.current = null
    }
  }, [])

  // Capas de lectura
  useEffect(() => {
    const m = mapa.current
    const g = grupo.current
    if (!m || !g) return
    g.clearLayers()
    for (const c of capas) {
      const capa = L.geoJSON(c.geojson as GeoJSON.GeoJsonObject, {
        style: { ...ESTILO[c.tipo], ...(c.color && c.tipo === 'parcela' ? { color: c.color, fillColor: c.color } : {}) },
        pmIgnore: true,
      } as L.GeoJSONOptions)
      if (c.etiqueta) capa.bindTooltip(c.etiqueta, { permanent: c.tipo === 'parcela', direction: 'center', className: 'etiqueta-mapa' })
      capa.addTo(g)
    }
    if (punto) {
      L.circleMarker([punto.lat, punto.lon], { radius: 7, color: '#2b1d14', weight: 2, fillColor: '#a8321e', fillOpacity: 1, pmIgnore: true } as L.CircleMarkerOptions)
        .bindTooltip('Punto GPS de la finca').addTo(g)
    }
    const b = g.getBounds()
    if (b.isValid()) m.fitBounds(b.pad(0.35), { maxZoom: 18 })
  }, [capas, punto])

  // Edición con Geoman
  useEffect(() => {
    const m = mapa.current
    if (!m) return
    const limpiar = () => {
      m.pm.disableDraw()
      if (edicion.current) {
        m.removeLayer(edicion.current)
        edicion.current = null
      }
    }
    limpiar()
    const emitir = (capa: L.Layer) => {
      const gj = (capa as L.Polygon).toGeoJSON().geometry as Poligono
      cb.current?.(gj)
    }
    const habilitar = (capa: L.Polygon) => {
      edicion.current = capa
      capa.addTo(m)
      capa.pm.enable({ allowSelfIntersection: false })
      capa.on('pm:edit', () => emitir(capa))
      capa.on('pm:markerdragend', () => emitir(capa))
      emitir(capa)
    }
    if (modo === 'editar' && semilla) {
      const capa = L.geoJSON(semilla as GeoJSON.GeoJsonObject).getLayers()[0] as L.Polygon
      capa.setStyle({ color: '#a8321e', weight: 3, fillOpacity: 0.25, dashArray: undefined })
      habilitar(capa)
    } else if (modo === 'dibujar') {
      cb.current?.(null)
      m.pm.enableDraw('Polygon', { finishOn: 'dblclick', allowSelfIntersection: false })
      const alCrear = (e: { layer: L.Layer }) => {
        m.removeLayer(e.layer)
        habilitar(e.layer as L.Polygon)
      }
      m.on('pm:create', alCrear)
      return () => {
        m.off('pm:create', alCrear)
        limpiar()
      }
    }
    return limpiar
  }, [modo, semilla])

  // Caminata con GPS: vértices tomados en campo
  useEffect(() => {
    const m = mapa.current
    if (!m || modo !== 'caminar' || !vertices?.length) return
    const latlngs = vertices.map(([lat, lon]) => L.latLng(lat, lon))
    const capa = vertices.length >= 3 ? L.polygon(latlngs, { color: '#a8321e', weight: 3, fillOpacity: 0.2, pmIgnore: true } as L.PolylineOptions)
      : L.polyline(latlngs, { color: '#a8321e', weight: 3, pmIgnore: true } as L.PolylineOptions)
    capa.addTo(m)
    const marcas = latlngs.map((ll, i) => L.circleMarker(ll, { radius: 5, color: '#2b1d14', fillColor: '#f1e8d6', fillOpacity: 1, weight: 2 })
      .bindTooltip(String(i + 1)).addTo(m))
    m.fitBounds(L.latLngBounds(latlngs).pad(0.6), { maxZoom: 19 })
    return () => {
      capa.remove()
      marcas.forEach((x) => x.remove())
    }
  }, [modo, vertices])

  return <div ref={div} className={`mapa ${alto ? 'alto' : ''}`} />
}
