export const DNS_TYPES = ['A', 'AAAA', 'MX', 'NS', 'TXT']

const DNS_TYPE_CODES = {
  A: 1,
  NS: 2,
  MX: 15,
  TXT: 16,
  AAAA: 28,
}

const IPV4_PATTERN = /^(\d{1,3}\.){3}\d{1,3}$/

export function normalizeTarget(input) {
  const raw = input.trim()
  if (!raw) throw new Error('Enter a public URL to analyze.')

  const withProtocol = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`
  let url

  try {
    url = new URL(withProtocol)
  } catch {
    throw new Error('Enter a valid URL, such as https://example.com.')
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only public HTTP and HTTPS URLs are supported.')
  }

  if (url.username || url.password) {
    throw new Error('URLs containing embedded credentials are not supported.')
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local')) {
    throw new Error('Local and private network targets are not supported.')
  }

  if (isIpAddress(hostname) && !isPublicIp(hostname)) {
    throw new Error('Private, reserved, and loopback IP addresses are not supported.')
  }

  url.hash = ''
  return { url: url.href, hostname, protocol: url.protocol }
}

export function isIpAddress(value) {
  return IPV4_PATTERN.test(value) || value.includes(':')
}

export function isPublicIp(value) {
  if (IPV4_PATTERN.test(value)) {
    const octets = value.split('.').map(Number)
    if (octets.some((part) => part < 0 || part > 255)) return false
    const [a, b, c] = octets

    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224
    )
  }

  const normalized = value.toLowerCase()
  return !(
    normalized === '::' ||
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb') ||
    normalized.startsWith('2001:db8:')
  )
}

export function parseMxValue(value) {
  const match = value.match(/^(\d+)\s+(.+)$/)
  if (!match) return { preference: '—', exchange: value.replace(/\.$/, '') }
  return { preference: match[1], exchange: match[2] === '.' ? 'No mail server' : match[2].replace(/\.$/, '') }
}

async function fetchJson(url, signal) {
  const response = await fetch(url, {
    signal,
    headers: { Accept: 'application/json, application/rdap+json' },
  })
  if (!response.ok) throw new Error(`Source returned ${response.status}`)
  return response.json()
}

async function fetchDns(hostname, type, signal) {
  const endpoint = new URL('https://dns.google/resolve')
  endpoint.searchParams.set('name', hostname)
  endpoint.searchParams.set('type', type)
  endpoint.searchParams.set('cd', 'false')

  const payload = await fetchJson(endpoint, signal)
  if (![0, 3].includes(payload.Status)) throw new Error(`Resolver status ${payload.Status}`)

  return (payload.Answer ?? [])
    .filter((answer) => answer.type === DNS_TYPE_CODES[type])
    .map((answer) => ({
      name: answer.name?.replace(/\.$/, '') ?? hostname,
      type,
      ttl: answer.TTL,
      value: answer.data,
    }))
}

function vcardValue(entity, property) {
  const rows = entity?.vcardArray?.[1]
  if (!Array.isArray(rows)) return null
  return rows.find((row) => row[0] === property)?.[3] ?? null
}

function vcardValues(entity, property) {
  const rows = entity?.vcardArray?.[1]
  if (!Array.isArray(rows)) return []
  return rows.filter((row) => row[0] === property).map((row) => row[3]).filter(Boolean)
}

function findEntity(payload, role) {
  return payload.entities?.find((entity) => entity.roles?.includes(role)) ?? null
}

function entityName(entity) {
  const value = vcardValue(entity, 'fn') || vcardValue(entity, 'org') || entity?.handle || null
  return Array.isArray(value) ? value.filter(Boolean).join(' ') : value
}

function entityCountry(entity) {
  const address = vcardValue(entity, 'adr')
  if (Array.isArray(address)) return address.at(-1) || null
  return null
}

function eventDate(payload, action) {
  return payload.events?.find((event) => event.eventAction === action)?.eventDate ?? null
}

async function fetchRegistration(hostname, signal) {
  if (isIpAddress(hostname)) return null
  const payload = await fetchJson(`https://rdap.org/domain/${encodeURIComponent(hostname)}`, signal)
  const registrar = findEntity(payload, 'registrar')
  const registrant = findEntity(payload, 'registrant')

  return {
    registrar: entityName(registrar) || 'Not publicly listed',
    registrarId: registrar?.publicIds?.[0]?.identifier ?? null,
    created: eventDate(payload, 'registration'),
    updated: eventDate(payload, 'last changed') || eventDate(payload, 'last update of RDAP database'),
    expires: eventDate(payload, 'expiration'),
    registrantCountry: entityCountry(registrant) || 'Not publicly listed',
    nameservers: (payload.nameservers ?? []).map((item) => item.ldhName?.toLowerCase()).filter(Boolean),
    status: payload.status ?? [],
    handle: payload.handle ?? null,
  }
}

function findEntityByRoles(payload, roles) {
  const queue = [...(payload.entities ?? [])]
  while (queue.length) {
    const entity = queue.shift()
    if (entity.roles?.some((role) => roles.includes(role))) return entity
    queue.push(...(entity.entities ?? []))
  }
  return null
}

function formatCidr(payload) {
  const cidr = payload.cidr0_cidrs?.[0]
  if (!cidr) return null
  const prefix = cidr.v4prefix || cidr.v6prefix
  return prefix && cidr.length != null ? `${prefix}/${cidr.length}` : null
}

function registryName(payload) {
  if (payload.port43) return payload.port43.replace(/^whois\./, '').split('.')[0].toUpperCase()
  const href = payload.links?.find((link) => link.rel === 'self')?.href
  let host = ''
  try {
    host = href ? new URL(href).hostname : ''
  } catch {
    host = ''
  }
  const known = [['arin', 'ARIN'], ['ripe', 'RIPE NCC'], ['apnic', 'APNIC'], ['lacnic', 'LACNIC'], ['afrinic', 'AFRINIC']]
  return known.find(([needle]) => host.includes(needle))?.[1] || 'Not available'
}

export function parseIpRdap(payload, ip) {
  const owner = findEntityByRoles(payload, ['registrant', 'administrative', 'technical'])
  const abuse = findEntityByRoles(payload, ['abuse'])
  const abuseEmails = vcardValues(abuse, 'email')
  const abusePhones = vcardValues(abuse, 'tel').map((value) => typeof value === 'string' ? value.replace(/^tel:/, '') : value)

  return {
    ip,
    name: payload.name || payload.handle || 'Not publicly listed',
    handle: payload.handle || null,
    cidr: formatCidr(payload),
    startAddress: payload.startAddress || null,
    endAddress: payload.endAddress || null,
    ipVersion: payload.ipVersion || null,
    type: payload.type || 'Not publicly listed',
    country: payload.country || 'Not publicly listed',
    registry: registryName(payload),
    owner: entityName(owner) || 'Not publicly listed',
    status: payload.status ?? [],
    registered: eventDate(payload, 'registration'),
    updated: eventDate(payload, 'last changed') || eventDate(payload, 'last update of RDAP database'),
    abuseName: entityName(abuse) || 'Not publicly listed',
    abuseEmails,
    abusePhones,
  }
}

async function fetchIpRegistration(ip, signal) {
  const payload = await fetchJson(`https://rdap.org/ip/${encodeURIComponent(ip)}`, signal)
  return parseIpRdap(payload, ip)
}

export function parseGeoJs(payload, ip) {
  if (payload.error) throw new Error(payload.error)

  return {
    ip: payload.ip || ip,
    city: payload.city || 'Not available',
    region: payload.region || 'Not available',
    country: payload.country || 'Not available',
    countryCode: payload.country_code || payload.country_code3 || '',
    latitude: payload.latitude != null ? Number(payload.latitude) : null,
    longitude: payload.longitude != null ? Number(payload.longitude) : null,
    timezone: payload.timezone || 'Not available',
    accuracy: payload.accuracy != null ? `${payload.accuracy} km` : 'Not published',
    asn: payload.asn ? `${String(payload.asn).toUpperCase().startsWith('AS') ? '' : 'AS'}${payload.asn}` : 'Not available',
    organization: payload.organization_name || payload.organization || 'Not available',
  }
}

async function fetchGeo(ip, signal) {
  const payload = await fetchJson(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, signal)
  return parseGeoJs(payload, ip)
}

function settledValue(result, fallback) {
  return result.status === 'fulfilled' ? result.value : fallback
}

export function makeScreenshotUrl(url) {
  return `https://image.thum.io/get/fullpage/noanimate/${encodeURI(url)}`
}

export async function analyzeUrl(input, { signal } = {}) {
  const target = normalizeTarget(input)
  const directIp = isIpAddress(target.hostname) ? target.hostname : null

  const aRequest = directIp ? Promise.resolve([]) : fetchDns(target.hostname, 'A', signal)
  const otherDnsRequests = DNS_TYPES.slice(1).map((type) => fetchDns(target.hostname, type, signal))
  const registrationRequest = fetchRegistration(target.hostname, signal)

  const aResult = await Promise.allSettled([aRequest]).then(([result]) => result)
  const aRecords = settledValue(aResult, [])
  const resolvedIp = directIp || aRecords.find((record) => isPublicIp(record.value))?.value || null

  if (resolvedIp && !isPublicIp(resolvedIp)) {
    throw new Error('This host resolves to a private or reserved address, so it was not analyzed.')
  }

  const geoRequest = resolvedIp ? fetchGeo(resolvedIp, signal) : Promise.resolve(null)
  const ipRegistrationRequest = resolvedIp ? fetchIpRegistration(resolvedIp, signal) : Promise.resolve(null)
  const [otherDnsResults, registrationResult, geoResult, ipRegistrationResult] = await Promise.all([
    Promise.allSettled(otherDnsRequests),
    Promise.allSettled([registrationRequest]).then(([result]) => result),
    Promise.allSettled([geoRequest]).then(([result]) => result),
    Promise.allSettled([ipRegistrationRequest]).then(([result]) => result),
  ])

  const dns = { A: aRecords }
  DNS_TYPES.slice(1).forEach((type, index) => {
    dns[type] = settledValue(otherDnsResults[index], [])
  })

  const warnings = []
  if (aResult.status === 'rejected') warnings.push('A records could not be read.')
  if (registrationResult.status === 'rejected') warnings.push('Registration data was unavailable.')
  if (geoResult.status === 'rejected') warnings.push('Estimated IP location data was unavailable.')
  if (ipRegistrationResult.status === 'rejected') warnings.push('IP registration data was unavailable.')
  otherDnsResults.forEach((result, index) => {
    if (result.status === 'rejected') warnings.push(`${DNS_TYPES[index + 1]} records could not be read.`)
  })

  return {
    target,
    checkedAt: new Date().toISOString(),
    resolvedIp,
    registration: settledValue(registrationResult, null),
    dns,
    geo: settledValue(geoResult, null),
    ipRegistration: settledValue(ipRegistrationResult, null),
    screenshotUrl: resolvedIp ? makeScreenshotUrl(target.url) : null,
    warnings,
  }
}
