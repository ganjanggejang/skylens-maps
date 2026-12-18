import { describe, expect, it } from 'vitest'
import type { FeatureCollection, Polygon } from 'geojson'
import { DISTRICT_LABEL, withDistrictLabels } from './layers'
import { browserLanguage, isLanguage } from '../i18n'

const square: Polygon = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }

describe('withDistrictLabels', () => {
  it('adds trimmed names to districts only', () => {
    const data: FeatureCollection<Polygon> = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: square, properties: { Object: 'District', Name: '\t启海区 ' } },
        { type: 'Feature', geometry: square, properties: { Object: 'MapTile', Name: 'Tile 1' } },
      ],
    }
    const [district, tile] = withDistrictLabels(data).features
    expect(district.properties?.[DISTRICT_LABEL]).toBe('启海区')
    expect(tile.properties?.[DISTRICT_LABEL]).toBeUndefined()
  })
})

describe('browserLanguage', () => {
  it('picks the first supported browser language', () => {
    expect(browserLanguage(['zh-CN', 'en-US'])).toBe('zh')
    expect(browserLanguage(['zh-Hans'])).toBe('zh')
    expect(browserLanguage(['fr-FR', 'ko-KR'])).toBe('ko')
    expect(browserLanguage(['fr-FR'])).toBe('en')
  })

  it('accepts only known stored languages', () => {
    expect(isLanguage('zh')).toBe(true)
    expect(isLanguage('ja')).toBe(false)
  })
})
