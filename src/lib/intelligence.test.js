import { describe, expect, it } from 'vitest'
import { isPublicIp, normalizeTarget, parseMxValue } from './intelligence.js'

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
