import type { FeatureCollection, Geometry, Point } from 'geojson'
import type {
  ExpressionSpecification,
  FilterSpecification,
  ImageSource,
  Map as MapLibreMap,
} from 'maplibre-gl'
import { TRANSPORT, TRANSPORT_MODES, type TransportMode } from '../data/transport'
import { depotCategory, isStationMode, type StationMode } from '../data/transport-stations'
import type { BuildingPlaces } from './place-labels'
import { registerBuildingIcons } from './building-icons'
import { hoverColor } from './hover-color'

const HOVERED: ExpressionSpecification = ['boolean', ['feature-state', 'hover'], false]
const PRESSED: ExpressionSpecification = ['boolean', ['feature-state', 'pressed'], false]
const PRESS_PROGRESS: ExpressionSpecification = ['coalesce', ['feature-state', 'pressProgress'], 0]
const PRESS_TRANSITION = { duration: 120, delay: 0 }

function addHoverIconLayer(
  map: MapLibreMap,
  id: string,
  source: string,
  icon: string | ExpressionSpecification,
  pressed = false,
) {
  map.addLayer({
    id,
    type: 'symbol',
    source,
    layout: {
      'icon-image': icon,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.72, 15, 1.08],
    },
    paint: {
      'icon-opacity': ['case', pressed ? PRESSED : ['all', HOVERED, ['!', PRESSED]], 1, 0],
      'icon-opacity-transition': { duration: 0, delay: 0 },
    },
  })
}

export const GROUPS = {
  water: {
    label: '수역',
    source: 'water',
    layers: ['water-raster'],
    defaultVisible: true,
    color: '#a6d0dd',
  },
  buildings: {
    label: '건물',
    source: 'buildings',
    layers: ['building-fill', 'building-outline'],
    defaultVisible: true,
    color: '#ede0d8',
  },
  roads: {
    label: '도로',
    source: 'network',
    layers: ['road-casing', 'road-line'],
    defaultVisible: true,
    color: '#6f7977',
  },
  tracks: {
    label: '철도',
    source: 'network',
    layers: ['track-casing', 'track-line', 'train-ties', 'train-line'],
    defaultVisible: true,
    color: '#858585',
  },
  pathways: {
    label: '보행로',
    source: 'network',
    layers: ['path-casing', 'path-line'],
    defaultVisible: false,
    color: '#a78052',
  },
  waterways: {
    label: '항로',
    source: 'network',
    layers: ['waterway-casing', 'waterway-line'],
    defaultVisible: false,
    color: '#5c97a7',
  },
  districts: {
    label: '행정구역',
    source: 'area',
    layers: ['district-fill', 'district-outline', 'district-label'],
    defaultVisible: false,
    color: '#679c83',
  },
  bus: {
    label: '버스',
    source: 'route',
    layers: ['transport-bus-route', 'transport-bus-depot', 'transport-bus-poi'],
    defaultVisible: false,
    color: TRANSPORT.bus.color,
  },
  train: {
    label: '기차',
    source: 'route',
    layers: ['transport-train-route', 'transport-train-depot', 'transport-train-poi'],
    defaultVisible: false,
    color: TRANSPORT.train.color,
  },
  tram: {
    label: '전차',
    source: 'route',
    layers: ['transport-tram-route', 'transport-tram-depot', 'transport-tram-poi'],
    defaultVisible: false,
    color: TRANSPORT.tram.color,
  },
  subway: {
    label: '지하철',
    source: 'route',
    layers: ['transport-subway-route', 'transport-subway-depot', 'transport-subway-poi'],
    defaultVisible: false,
    color: TRANSPORT.subway.color,
  },
  ship: {
    label: '선박',
    source: 'route',
    layers: ['transport-ship-route', 'transport-ship-poi'],
    defaultVisible: false,
    color: TRANSPORT.ship.color,
  },
  ferry: {
    label: '페리',
    source: 'route',
    layers: ['transport-ferry-route', 'transport-ferry-depot', 'transport-ferry-poi'],
    defaultVisible: false,
    color: TRANSPORT.ferry.color,
  },
  air: {
    label: '항공',
    source: 'poi',
    layers: ['transport-air-poi'],
    defaultVisible: false,
    color: TRANSPORT.air.color,
  },
} as const

export type GroupId = keyof typeof GROUPS
export type Visibility = Record<GroupId, boolean>

export const ALWAYS_VISIBLE = new Set<GroupId>(['water', 'buildings', 'roads', 'tracks'])
export const GROUP_ORDER: GroupId[] = [
  'water',
  'buildings',
  'roads',
  'tracks',
  'pathways',
  'waterways',
  'districts',
  ...TRANSPORT_MODES,
]
export const TOGGLEABLE_GROUPS = GROUP_ORDER.filter((id) => !ALWAYS_VISIBLE.has(id))

export const INITIAL_VISIBILITY = Object.fromEntries(
  GROUP_ORDER.map((id) => [id, GROUPS[id].defaultVisible]),
) as Visibility

const objectFilter = (object: string): FilterSpecification => [
  'in',
  object,
  ['get', '_objectTypes'],
]
const trackFilter = (category: 'Train' | 'Tram'): FilterSpecification => [
  'all',
  ['in', 'Track', ['get', '_objectTypes']],
  ['==', ['get', 'Category'], category],
]
const areaObjectFilter = (object: string): FilterSpecification => ['==', ['get', 'Object'], object]

/** Property that holds the trimmed district name used by the district-label layer. */
export const DISTRICT_LABEL = '_districtLabel'

/** Adds a trimmed display name to each district so labels do not render stray whitespace. */
export function withDistrictLabels<T extends Geometry>(data: FeatureCollection<T>): FeatureCollection<T> {
  return {
    ...data,
    features: data.features.map(feature => {
      const name = feature.properties?.Name
      if (feature.properties?.Object !== 'District' || typeof name !== 'string') return feature
      return { ...feature, properties: { ...feature.properties, [DISTRICT_LABEL]: name.trim() } }
    }),
  }
}

export function addWaterLayer(
  map: MapLibreMap,
  coordinates: [[number, number], [number, number], [number, number], [number, number]],
  image: HTMLImageElement,
) {
  map.addSource('water', { type: 'image', coordinates })
  map.addLayer(
    {
      id: 'water-raster',
      type: 'raster',
      source: 'water',
      layout: { visibility: 'none' },
      paint: { 'raster-fade-duration': 0 },
    },
    'building-fill',
  )
  const source = map.getSource<ImageSource>('water')
  if (!source) throw new Error('수역 이미지 소스를 만들지 못했습니다')
  source.updateImage({ image })
}

export function addBaseLayers(map: MapLibreMap) {
  map.addLayer({
    id: 'commercial-fill',
    type: 'fill',
    source: 'commercial',
    paint: { 'fill-color': '#fff2cc', 'fill-opacity': 1 },
  })
  map.addLayer({
    id: 'park-fill',
    type: 'fill',
    source: 'parks',
    paint: { 'fill-color': '#c8e6bc', 'fill-opacity': 1 },
  })
  map.addLayer({
    id: 'building-fill',
    type: 'fill',
    source: 'buildings',
    paint: {
      'fill-color': ['case', ['boolean', ['feature-state', 'commercialArea'], false], '#ffe3a3', '#edeee3'],
      'fill-opacity': ['case', ['==', ['get', '_isPark'], true], 0, 0.9],
    },
  })
  map.addLayer({
    id: 'building-outline',
    type: 'line',
    source: 'buildings',
    paint: {
      'line-color': '#c0a699',
      'line-width': 1,
      'line-opacity': ['case', ['==', ['get', '_isPark'], true], 0, 1],
    },
  })

  map.addLayer({
    id: 'waterway-casing',
    type: 'line',
    source: 'network',
    filter: objectFilter('Waterway'),
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#477a8a',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2, 15, 8],
    },
  })
  map.addLayer({
    id: 'waterway-line',
    type: 'line',
    source: 'network',
    filter: objectFilter('Waterway'),
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#a5d6dd',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 15, 6],
    },
  })
  map.addLayer({
    id: 'road-casing',
    type: 'line',
    source: 'network',
    filter: objectFilter('Road'),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#6f7977',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 15, 7],
    },
  })
  map.addLayer({
    id: 'road-line',
    type: 'line',
    source: 'network',
    filter: objectFilter('Road'),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#fffdf6',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 15, 5],
    },
  })
  map.addLayer({
    id: 'path-casing',
    type: 'line',
    source: 'network',
    filter: objectFilter('Pathway'),
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#98744c',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 15, 5],
    },
  })
  map.addLayer({
    id: 'path-line',
    type: 'line',
    source: 'network',
    filter: objectFilter('Pathway'),
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#f4dfae',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 15, 3],
    },
  })
  map.addLayer({
    id: 'track-casing',
    type: 'line',
    source: 'network',
    filter: trackFilter('Tram'),
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#534750',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 15, 6],
    },
  })
  map.addLayer({
    id: 'track-line',
    type: 'line',
    source: 'network',
    filter: trackFilter('Tram'),
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#d8cbd1',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.7, 15, 3],
    },
  })
  map.addLayer({
    id: 'train-ties',
    type: 'line',
    source: 'network',
    filter: trackFilter('Train'),
    minzoom: 12,
    layout: { visibility: 'none', 'line-cap': 'butt', 'line-join': 'round' },
    paint: {
      'line-color': '#858585',
      'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2.6, 16, 3.2],
      'line-dasharray': [0.25, 2],
    },
  })
  map.addLayer({
    id: 'train-line',
    type: 'line',
    source: 'network',
    filter: trackFilter('Train'),
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#858585',
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 16, 1],
    },
  })
}

export function addDistrictLayers(map: MapLibreMap, objects: Record<string, number>) {
  if (objects.District) {
    map.addLayer(
      {
        id: 'district-fill',
        type: 'fill',
        source: 'area',
        filter: areaObjectFilter('District'),
        layout: { visibility: 'none' },
        paint: { 'fill-color': '#81b79a', 'fill-opacity': 0.22 },
      },
      'building-fill',
    )
    map.addLayer(
      {
        id: 'district-outline',
        type: 'line',
        source: 'area',
        filter: areaObjectFilter('District'),
        layout: { visibility: 'none' },
        paint: { 'line-color': '#4e8468', 'line-width': 1.5 },
      },
      'building-fill',
    )
    map.addLayer({
      id: 'district-label',
      type: 'symbol',
      source: 'area',
      filter: ['all', ['==', ['get', 'Object'], 'District'], ['!=', ['get', DISTRICT_LABEL], '']],
      layout: {
        visibility: 'none',
        'text-field': ['get', DISTRICT_LABEL],
        'text-font': ['Segoe UI'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 9, 12, 13, 16, 16, 20],
        'text-letter-spacing': 0.08,
        'text-max-width': 8,
        'text-padding': 8,
        'text-allow-overlap': false,
        'symbol-placement': 'point',
      },
      paint: {
        'text-color': '#2f5f47',
        'text-halo-color': '#fffdf9',
        'text-halo-width': 2,
        'text-opacity': ['interpolate', ['linear'], ['zoom'], 15, 1, 17, 0.55],
      },
    })
  }
}

export function addTransportLayers(map: MapLibreMap, source: 'poi' | 'route') {
  for (const mode of TRANSPORT_MODES) {
    const group = TRANSPORT[mode]
    const depot = isStationMode(mode) ? depotCategory(mode) : undefined
    if (source === 'route' && group.route) {
      map.addLayer(
        {
          id: `transport-${mode}-route`,
          type: 'line',
          source: 'route',
          filter: ['==', ['get', '_transportMode'], mode],
          layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'Color'], group.color],
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.4, 15, 3.5],
            'line-opacity': 0.9,
          },
        },
        map.getLayer('transport-bus-poi') ? 'transport-bus-poi' : 'selected-building-fill',
      )
    }
    if (source === 'poi' && (!isStationMode(mode) || depot)) {
      map.addLayer(
        {
          id: isStationMode(mode) ? `transport-${mode}-depot` : `transport-${mode}-poi`,
          type: 'circle',
          source: 'poi',
          filter: depot
            ? ['in', depot, ['get', 'Category']]
            : ['in', mode, ['get', '_transportModes']],
          layout: { visibility: 'none' },
          paint: {
            'circle-color': [
              'interpolate',
              ['linear'],
              PRESS_PROGRESS,
              0,
              ['case', HOVERED, hoverColor(group.color), group.color],
              1,
              hoverColor(hoverColor(group.color)),
            ],
            'circle-color-transition': PRESS_TRANSITION,
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              10,
              ['*', 3, ['-', 1, ['*', 0.1, PRESS_PROGRESS]]],
              15,
              ['*', 6, ['-', 1, ['*', 0.1, PRESS_PROGRESS]]],
            ],
            'circle-radius-transition': PRESS_TRANSITION,
            'circle-stroke-color': '#fffdf9',
            'circle-stroke-width': 1.5,
          },
        },
        'selected-building-fill',
      )
    }
  }
}

export function addBuildingPlaceLayer(map: MapLibreMap, places: BuildingPlaces) {
  registerBuildingIcons(map)
  map.addSource('building-places', { type: 'geojson', data: places })
  map.addLayer({
    id: 'place-building-label',
    type: 'symbol',
    source: 'building-places',
    filter: ['==', ['get', 'tier'], 0],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-optional': false,
      'text-optional': false,
      'icon-allow-overlap': false,
      'text-allow-overlap': false,
      'icon-ignore-placement': false,
      'text-ignore-placement': false,
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.72, 15, 1.08],
      'icon-padding': ['interpolate', ['linear'], ['zoom'], 12, 10, 15, 6, 18, 3],
      'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
      'text-radial-offset': ['case', ['!=', ['get', 'icon'], ''], 1.05, 0],
      'text-field': ['get', 'label'],
      'text-font': ['Segoe UI'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11, 16, 13],
      'text-max-width': 11,
      'text-padding': ['interpolate', ['linear'], ['zoom'], 12, 14, 15, 8, 18, 4],
      'symbol-sort-key': ['get', 'sortKey'],
    },
    paint: {
      'text-color': [
        'interpolate',
        ['linear'],
        PRESS_PROGRESS,
        0,
        ['case', HOVERED, ['get', 'hoverColor'], ['get', 'color']],
        1,
        ['get', 'pressColor'],
      ],
      'text-color-transition': PRESS_TRANSITION,
      'icon-opacity': ['case', PRESSED, 0, 1],
      'icon-opacity-transition': { duration: 0, delay: 0 },
      'text-halo-color': '#fffdf9',
      'text-halo-width': 2,
    },
  })
  addHoverIconLayer(map, 'place-building-hover', 'building-places', [
    'case',
    ['==', ['get', 'icon'], ''],
    '',
    ['concat', ['get', 'icon'], '-hover'],
  ])
  addHoverIconLayer(
    map,
    'place-building-pressed',
    'building-places',
    ['case', ['==', ['get', 'icon'], ''], '', ['concat', ['get', 'icon'], '-pressed']],
    true,
  )
}

export function setBuildingPlaceTier(map: MapLibreMap, tier: number) {
  if (map.getLayer('place-building-label')) {
    map.setFilter('place-building-label', ['<=', ['get', 'tier'], tier])
  }
}

export function addSubwayPlaceLayers(map: MapLibreMap, overviewZoom: number) {
  // Place subway symbols above building labels so they win collision placement.
  map.addLayer({
    id: 'place-subway-label',
    type: 'symbol',
    source: 'subway-stations',
    minzoom: Math.max(0, overviewZoom - 1.6),
    layout: {
      'icon-image': 'subway-station',
      'icon-allow-overlap': false,
      'text-allow-overlap': false,
      'icon-ignore-placement': false,
      'text-ignore-placement': false,
      'icon-optional': false,
      'text-optional': true,
      'icon-padding': ['interpolate', ['linear'], ['zoom'], 12, 10, 15, 6, 18, 3],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.72, 15, 1.08],
      'text-field': ['get', '_mapLabel'],
      'text-font': ['Segoe UI'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11, 16, 13],
      'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
      'text-radial-offset': 1.2,
      'text-max-width': 10,
      'text-padding': ['interpolate', ['linear'], ['zoom'], 12, 14, 15, 8, 18, 4],
      'symbol-sort-key': ['get', '_labelSortKey'],
    },
    paint: {
      'text-color': [
        'interpolate',
        ['linear'],
        PRESS_PROGRESS,
        0,
        ['case', HOVERED, hoverColor(TRANSPORT.subway.color), TRANSPORT.subway.color],
        1,
        hoverColor(hoverColor(TRANSPORT.subway.color)),
      ],
      'text-color-transition': PRESS_TRANSITION,
      'icon-opacity': ['case', PRESSED, 0, 1],
      'icon-opacity-transition': { duration: 0, delay: 0 },
      'text-halo-color': '#fffdf9',
      'text-halo-width': 2,
    },
  })
  addHoverIconLayer(map, 'place-subway-hover', 'subway-stations', 'subway-station-hover')
  addHoverIconLayer(map, 'place-subway-pressed', 'subway-stations', 'subway-station-pressed', true)
}

export function addStationLayer(
  map: MapLibreMap,
  mode: StationMode,
  stations: FeatureCollection<Point>,
) {
  for (const [suffix, color] of [
    ['', TRANSPORT[mode].color],
    ['-hover', hoverColor(TRANSPORT[mode].color)],
    ['-pressed', hoverColor(hoverColor(TRANSPORT[mode].color))],
  ]) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 48
    const context = canvas.getContext('2d')
    if (!context) throw new Error(`Could not draw ${mode} station icon`)
    context.fillStyle = color
    context.beginPath()
    context.arc(24, 24, 22, 0, Math.PI * 2)
    context.fill()
    context.strokeStyle = '#fffdf9'
    context.lineWidth = 3
    context.stroke()
    context.fillStyle = '#fffdf9'
    if (mode === 'ship' || mode === 'ferry') {
      context.fillRect(19, mode === 'ferry' ? 14 : 18, 10, mode === 'ferry' ? 12 : 8)
      if (mode === 'ferry') context.fillRect(15, 21, 18, 5)
      context.beginPath()
      context.moveTo(10, 27)
      context.lineTo(38, 27)
      context.lineTo(33, 35)
      context.lineTo(16, 35)
      context.closePath()
      context.fill()
      context.strokeStyle = '#fffdf9'
      context.lineWidth = 2
      context.beginPath()
      context.moveTo(15, 39)
      context.quadraticCurveTo(19, 36, 23, 39)
      context.quadraticCurveTo(27, 42, 32, 38)
      context.stroke()
    } else {
      if (mode === 'tram') {
        context.strokeStyle = '#fffdf9'
        context.lineWidth = 2
        context.beginPath()
        context.moveTo(19, 8)
        context.lineTo(24, 12)
        context.lineTo(29, 8)
        context.stroke()
      } else if (mode === 'train') {
        context.fillRect(18, 9, 12, 2)
      }
      context.beginPath()
      context.roundRect(
        13,
        mode === 'subway' || mode === 'train' ? 10 : 12,
        22,
        mode === 'subway' || mode === 'train' ? 25 : 23,
        5,
      )
      context.fill()
      context.fillStyle = color
      if (mode === 'subway') context.fillRect(16, 15, 16, 9)
      else {
        context.fillRect(16, mode === 'train' ? 15 : 17, 7, 8)
        context.fillRect(25, mode === 'train' ? 15 : 17, 7, 8)
      }
      context.beginPath()
      context.arc(18, 30, 2, 0, Math.PI * 2)
      context.fill()
      context.beginPath()
      context.arc(30, 30, 2, 0, Math.PI * 2)
      context.fill()
      context.strokeStyle = '#fffdf9'
      context.lineWidth = 2
      context.beginPath()
      context.moveTo(17, 38)
      context.lineTo(31, 38)
      context.stroke()
    }
    map.addImage(`${mode}-station${suffix}`, context.getImageData(0, 0, 48, 48), { pixelRatio: 2 })
  }
  map.addSource(`${mode}-stations`, { type: 'geojson', data: stations })
  map.addLayer(
    {
      id: `transport-${mode}-poi`,
      type: 'symbol',
      source: `${mode}-stations`,
      // Rail stations can share an interchange with permanent subway labels.
      layout: {
        visibility: 'none',
        'icon-image': `${mode}-station`,
        'icon-allow-overlap': mode === 'train',
        'icon-ignore-placement': mode === 'train',
        'icon-padding': ['interpolate', ['linear'], ['zoom'], 12, 10, 15, 6, 18, 3],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.72, 15, 1.08],
      },
      paint: {
        'icon-opacity': ['case', PRESSED, 0, 1],
        'icon-opacity-transition': { duration: 0, delay: 0 },
      },
    },
    'selected-route',
  )
  if (mode !== 'subway') {
    addHoverIconLayer(map, `transport-${mode}-hover`, `${mode}-stations`, `${mode}-station-hover`)
    addHoverIconLayer(
      map,
      `transport-${mode}-pressed`,
      `${mode}-stations`,
      `${mode}-station-pressed`,
      true,
    )
  }
}

export function setGroupVisibility(map: MapLibreMap, id: GroupId, visible: boolean) {
  const next = ALWAYS_VISIBLE.has(id) ? true : visible
  for (const layerId of GROUPS[id].layers) {
    // Subway station icons stay with their names in place-subway-label, including when routes are shown.
    const layerVisible = next && layerId !== 'transport-subway-poi'
    if (map.getLayer(layerId))
      map.setLayoutProperty(layerId, 'visibility', layerVisible ? 'visible' : 'none')
  }
}

export type TransportFocus = {
  routes: Array<{ mode: TransportMode; routeId: number; stopIds: number[] }>
}

export function setTransportFocus(map: MapLibreMap, focus: TransportFocus | null) {
  for (const mode of TRANSPORT_MODES) {
    const routeLayer = `transport-${mode}-route`
    const poiLayer = `transport-${mode}-poi`
    const routeIds =
      focus?.routes.filter((route) => route.mode === mode).map((route) => route.routeId) ?? []
    const stopIds =
      focus?.routes.filter((route) => route.mode === mode).flatMap((route) => route.stopIds) ?? []
    if (map.getLayer(routeLayer)) {
      const filter: FilterSpecification = focus
        ? routeIds.length
          ? ['in', ['id'], ['literal', routeIds]]
          : ['==', ['id'], -1]
        : ['==', ['get', '_transportMode'], mode]
      map.setFilter(routeLayer, filter)
    }
    if (map.getLayer(poiLayer)) {
      const filter: FilterSpecification = focus
        ? stopIds.length
          ? isStationMode(mode)
            ? [
              'any',
              ...stopIds.map((id): ['in', number, ['get', string]] => [
                'in',
                id,
                ['get', '_stopIds'],
              ]),
            ]
            : ['in', ['id'], ['literal', stopIds]]
          : ['==', ['id'], -1]
        : isStationMode(mode)
          ? ['has', '_stopIds']
          : ['in', mode, ['get', '_transportModes']]
      map.setFilter(poiLayer, filter)
    }
    const depot = isStationMode(mode) ? depotCategory(mode) : undefined
    if (depot && map.getLayer(`transport-${mode}-depot`)) {
      map.setFilter(
        `transport-${mode}-depot`,
        focus ? ['==', ['id'], -1] : ['in', depot, ['get', 'Category']],
      )
    }
  }
}
