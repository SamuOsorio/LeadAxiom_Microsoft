// Leaflet-Geoman espera `L` como global; este módulo debe importarse antes que Geoman.
import L from 'leaflet'

;(window as unknown as { L: typeof L }).L = L
export default L
