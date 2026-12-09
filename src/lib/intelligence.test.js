import { describe, expect, it } from 'vitest'
import { isPublicIp, normalizeTarget, parseGeoJs, parseIpRdap, parseMxValue } from './intelligence.js'

describe('normalizeTarget', () => {
  it('adds HTTPS to a bare hostname', () => {
    expect(normalizeTarget('example.com').url).toBe('https://example.com/')
  })

  it('rejects local targets and embedded credentials', () => {
    expect(() => normalizeTarget('http://localhost:3000')).toThrow(/Local and private/)
    expect(() => normalizeTarget('https://user:pass@example.com')).toThrow(/credentials/)
  })
})

describe('isPublicIp', () => {
  it('rejects private and documentation ranges', () => {
    expect(isPublicIp('10.0.0.1')).toBe(false)
    expect(isPublicIp('192.168.1.1')).toBe(false)
    expect(isPublicIp('203.0.113.9')).toBe(false)
  })

  it('accepts a public IPv4 address', () => {
    expect(isPublicIp('8.8.8.8')).toBe(true)
  })
})

it('parses an MX answer', () => {
  expect(parseMxValue('10 mail.example.com.')).toEqual({ preference: '10', exchange: 'mail.example.com' })
  expect(parseMxValue('0 .')).toEqual({ preference: '0', exchange: 'No mail server' })
})

it('normalizes GeoJS location data', () => {
  expect(parseGeoJs({
    ip: '93.184.216.34',
    city: 'Los Angeles',
    region: 'California',
    country: 'United States',
    country_code: 'US',
    latitude: '34.05',
    longitude: '-118.24',
    timezone: 'America/Los_Angeles',
    accuracy: 20,
    asn: 15133,
    organization_name: 'Edgecast Networks',
  }, '93.184.216.34')).toMatchObject({
    countryCode: 'US',
    latitude: 34.05,
    longitude: -118.24,
    accuracy: '20 km',
    asn: 'AS15133',
    organization: 'Edgecast Networks',
  })
})

it('extracts ownership and abuse contacts from IP RDAP', () => {
  const result = parseIpRdap({
    handle: 'NET-93-184-216-0-1',
    name: 'EDGECAST-NETBLK-03',
    startAddress: '93.184.216.0',
    endAddress: '93.184.216.255',
    ipVersion: 'v4',
    type: 'DIRECT ALLOCATION',
    country: 'US',
    port43: 'whois.arin.net',
    cidr0_cidrs: [{ v4prefix: '93.184.216.0', length: 24 }],
    status: ['active'],
    events: [{ eventAction: 'registration', eventDate: '2008-06-02T00:00:00Z' }],
    entities: [
      { roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', 'Edgecast Inc.']]] },
      { roles: ['abuse'], vcardArray: ['vcard', [['fn', {}, 'text', 'Abuse Desk'], ['email', {}, 'text', 'abuse@example.net'], ['tel', {}, 'uri', 'tel:+1-555-0100']]] },
    ],
  }, '93.184.216.34')

  expect(result).toMatchObject({
    name: 'EDGECAST-NETBLK-03',
    cidr: '93.184.216.0/24',
    registry: 'ARIN',
    owner: 'Edgecast Inc.',
    abuseName: 'Abuse Desk',
    abuseEmails: ['abuse@example.net'],
    abusePhones: ['+1-555-0100'],
  })
})
