import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { analyzeUrl, DNS_TYPES, parseMxValue } from './lib/intelligence.js'

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
  network: '<circle cx="5" cy="12" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="m7 11 10-5M7 13l10 5"/>',
  camera: '<path d="M4 7h4l2-3h4l2 3h4v12H4V7Z"/><circle cx="12" cy="13" r="3"/>',
  book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a3 3 0 0 0-3-3H4V4Zm16 0h-4a3 3 0 0 0-3 3v13a3 3 0 0 1 3-3h4V4Z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.7 5.5 3.7 9S14.5 18.5 12 21M12 3C9.5 5.5 8.3 8.5 8.3 12S9.5 18.5 12 21"/>',
  file: '<path d="M6 2h8l4 4v16H6V2Z"/><path d="M14 2v5h5M9 12h6M9 16h6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  external: '<path d="M14 4h6v6M20 4 10 14"/><path d="M18 13v7H4V6h7"/>',
  download: '<path d="M12 3v12m0 0 5-5m-5 5-5-5M5 21h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
}

function Icon({ name, size = 18 }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
}

function LogoMark() {
  return <span className="logo-mark" aria-hidden="true"><span /><span /></span>
}

function formatDate(value) {
  if (!value) return 'Not publicly listed'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: '2-digit', timeZone: 'UTC' }).format(parsed)
}

function Sidebar({ open, onClose, onNewLookup }) {
  const items = [
    ['search', 'New investigation', '#lookup'],
    ['database', 'Domain record', '#domain-record'],
    ['layers', 'DNS evidence', '#dns-evidence'],
    ['network', 'Network context', '#network-context'],
    ['camera', 'Page capture', '#page-capture'],
    ['book', 'Sources & caveats', '#methodology'],
  ]
  return <>
    <button className={`nav-scrim${open ? ' open' : ''}`} type="button" aria-label="Close navigation" onClick={onClose} />
    <aside className={`sidebar${open ? ' open' : ''}`} aria-label="Investigation navigation">
      <div className="brand"><LogoMark /><div><strong>SiteSummons</strong><span>URL evidence intelligence</span></div></div>
      <button className="sidebar-close" type="button" onClick={onClose} aria-label="Close navigation"><Icon name="close" /></button>
      <div className="nav-label">Investigation</div>
      <nav>{items.map(([icon, label, href], index) => <a key={label} className={`sidebar-link${index === 0 ? ' active' : ''}`} href={href} onClick={(event) => { onClose(); if (index === 0) { event.preventDefault(); onNewLookup() } }}><Icon name={icon} /><span>{label}</span>{index === 0 ? <i /> : null}</a>)}</nav>
      <div className="sidebar-status"><span className="pulse-dot" /><div><strong>Collection systems</strong><span>4 public sources online</span></div></div>
      <div className="sidebar-footer"><span>Passive collection only</span><small>No active scanning</small></div>
    </aside>
  </>
}

function TopBar({ onMenu, paused, onPause }) {
  return <header className="topbar">
    <button className="menu-button" type="button" onClick={onMenu} aria-label="Open navigation"><Icon name="menu" /></button>
    <div className="mobile-brand"><LogoMark /><strong>SiteSummons</strong></div>
    <div className="command-title"><LogoMark /><span>Evidence Command Center</span></div>
    <div className="topbar-actions"><span className="passive-status"><i />Passive collection</span><button type="button" aria-label={paused ? 'Resume activity indicators' : 'Pause activity indicators'} onClick={onPause}><Icon name="settings" /></button></div>
  </header>
}

function LookupForm({ value, onChange, onSubmit, loading, error, inputRef }) {
  return <section className="lookup" id="lookup" aria-labelledby="lookup-title">
    <p className="eyebrow">Public-source URL intelligence</p>
    <h1 id="lookup-title">Assemble the record behind a URL.</h1>
    <p className="lookup-intro">Assemble public registration, DNS, hosting, and page evidence for investigation and enforcement.</p>
    <form className="lookup-form" onSubmit={onSubmit}>
      <label className="url-field" htmlFor="target-url"><Icon name="globe" /><input id="target-url" ref={inputRef} value={value} onChange={(event) => onChange(event.target.value)} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck="false" placeholder="https://example.com" aria-describedby={error ? 'lookup-error' : 'lookup-note'} />{value ? <button type="button" onClick={() => { onChange(''); inputRef.current?.focus() }} aria-label="Clear URL"><Icon name="close" size={15} /></button> : null}</label>
      <button className="analyze-button" type="submit" disabled={loading}><span>{loading ? 'Analyzing…' : 'Analyze URL'}</span><Icon name="arrow" /></button>
    </form>
    <div className="lookup-meta" id="lookup-note"><span><i />4 public sources available</span><span>RDAP · DNS · GEOJS · THUM.IO</span></div>
    {error ? <p className="form-error" id="lookup-error" role="alert">{error}</p> : null}
  </section>
}

function ResultIdentity({ result, loading }) {
  return <div className="result-identity" aria-live="polite"><div><span className="target-icon"><Icon name="globe" /></span><div><p>Target domain</p><h2>{result.target.hostname}</h2></div></div><div className="result-state"><span className={`state-dot${loading ? ' loading' : ''}`} />{loading ? 'Refreshing analysis' : 'Analysis complete'}<small>Checked moments ago</small></div></div>
}

function SummaryRail({ result }) {
  const mx = result.dns.MX?.[0] ? parseMxValue(result.dns.MX[0].value).exchange : 'No MX record'
  const country = result.geo ? `${result.geo.country}${result.geo.countryCode ? ` · ${result.geo.countryCode}` : ''}` : 'Not available'
  const items = [['Registrar', result.registration?.registrar ?? 'Not available'], ['IP address', result.resolvedIp ?? 'Not resolved'], ['Jurisdiction', country], ['Mail route', mx]]
  return <div className="summary-rail">{items.map(([label, value], index) => <div className="summary-item" key={label}><span>0{index + 1} / {label}</span><strong title={value}>{value}</strong></div>)}</div>
}

function SectionHeader({ index, title, source }) {
  return <div className="section-header"><div className="section-index">{index}</div><h3>{title}</h3>{source ? <span className="source-tag">{source}</span> : null}</div>
}

function DataRows({ rows }) {
  return <dl className="data-rows">{rows.map(([label, value]) => <div className="data-row" key={label}><dt>{label}</dt><dd>{value || 'Not publicly listed'}</dd></div>)}</dl>
}

function RegistrationSection({ registration }) {
  const rows = registration ? [['Registrar', registration.registrar], ['Created', formatDate(registration.created)], ['Updated', formatDate(registration.updated)], ['Expires', formatDate(registration.expires)], ['Registrant country', registration.registrantCountry], ['Nameservers', registration.nameservers.join(', ') || 'Not publicly listed']] : [['Registration', 'RDAP registration data was not available.']]
  return <section className="evidence-panel domain-panel" id="domain-record"><SectionHeader index="01" title="Domain record" source="RDAP / WHOIS" /><DataRows rows={rows} /></section>
}

function DnsTable({ type, records }) {
  if (!records.length) return <div className="empty-row">No public {type} records were returned.</div>
  if (type === 'MX') return <div className="table-wrap"><table><thead><tr><th>Pref.</th><th>Exchange</th><th>TTL</th></tr></thead><tbody>{records.map((record, index) => { const mx = parseMxValue(record.value); return <tr key={`${record.value}-${index}`}><td>{mx.preference}</td><td>{mx.exchange}</td><td>{record.ttl}s</td></tr> })}</tbody></table></div>
  const heading = type === 'A' || type === 'AAAA' ? 'Address' : type === 'NS' ? 'Nameserver' : 'Value'
  return <div className="table-wrap"><table><thead><tr><th>{heading}</th><th>TTL</th></tr></thead><tbody>{records.map((record, index) => <tr key={`${record.value}-${index}`}><td>{record.value.replace(/\.$/, '')}</td><td>{record.ttl}s</td></tr>)}</tbody></table></div>
}

function DnsSection({ dns, selectedType, onTypeChange }) {
  return <section className="evidence-panel dns-panel" id="dns-evidence"><SectionHeader index="02" title="DNS evidence" source="PUBLIC RESOLVER" /><div className="dns-tabs" role="tablist" aria-label="DNS record types">{DNS_TYPES.map((type) => <button key={type} type="button" role="tab" aria-selected={selectedType === type} className={selectedType === type ? 'active' : ''} onClick={() => onTypeChange(type)}>{type}<span>{dns[type]?.length ?? 0}</span></button>)}</div><div role="tabpanel" aria-label={`${selectedType} records`}><DnsTable type={selectedType} records={dns[selectedType] ?? []} /></div></section>
}

function NetworkPanel({ ip, registration }) {
  const range = registration?.cidr || [registration?.startAddress, registration?.endAddress].filter(Boolean).join(' — ')
  const rows = registration ? [['IP address', registration.ip], ['Network', registration.name], ['CIDR / range', range], ['Network owner', registration.owner], ['RIR', registration.registry], ['IP version', registration.ipVersion], ['Allocation type', registration.type], ['Allocation country', registration.country], ['Status', registration.status.join(', ') || 'Not publicly listed'], ['Registered', formatDate(registration.registered)], ['Last changed', formatDate(registration.updated)]] : [['IP address', ip || 'Not resolved'], ['IP registration', 'IP RDAP data was not available.']]
  return <section className="evidence-panel network-panel" id="network-context"><SectionHeader index="03" title="IP registration" source="RDAP" /><DataRows rows={rows} /></section>
}

function GeoPanel({ geo }) {
  const rows = geo ? [['City / region', [geo.city, geo.region].filter((value) => value && value !== 'Not available').join(', ') || 'Not available'], ['Country', `${geo.country}${geo.countryCode ? ` (${geo.countryCode})` : ''}`], ['Coordinates', geo.latitude != null && geo.longitude != null ? `${geo.latitude}, ${geo.longitude}` : 'Not available'], ['Timezone', geo.timezone], ['Accuracy radius', geo.accuracy], ['ASN', geo.asn], ['Organization', geo.organization]] : [['Estimated location', 'GeoJS location data was not available.']]
  return <section className="evidence-panel geo-panel"><SectionHeader index="06" title="Estimated IP location" source="GEOJS" /><DataRows rows={rows} /><p className="evidence-caveat">Location is approximate and should not be treated as proof of a person or organization’s physical location.</p></section>
}

function EnforcementContactPanel({ registration }) {
  const rows = registration ? [['Network owner', registration.owner], ['Abuse contact', registration.abuseName], ['Abuse email', registration.abuseEmails.join(', ') || 'Not publicly listed'], ['Abuse phone', registration.abusePhones.join(', ') || 'Not publicly listed'], ['RDAP handle', registration.handle || 'Not publicly listed']] : [['Published contacts', 'IP RDAP contact data was not available.']]
  return <section className="evidence-panel contact-panel"><SectionHeader index="07" title="Published enforcement contacts" source="RDAP VCARD" /><DataRows rows={rows} /></section>
}

function CollectionOverview({ result }) {
  const dnsCount = Object.values(result.dns).reduce((sum, records) => sum + records.length, 0)
  const sources = [
    ['database', 'Domain registry', result.registration ? 'Collected' : 'Unavailable', result.registration?.registrar || 'RDAP response'],
    ['layers', 'DNS resolver', `${dnsCount} records`, 'Five record classes'],
    ['network', 'IP registry', result.ipRegistration ? 'Collected' : 'Unavailable', result.ipRegistration?.registry || result.resolvedIp || 'RDAP response'],
    ['globe', 'Estimated location', result.geo ? 'Collected' : 'Unavailable', result.geo?.organization || result.resolvedIp || 'GeoJS response'],
    ['camera', 'Page renderer', result.screenshotUrl ? 'Queued' : 'Unavailable', result.target.hostname],
  ]
  return <section className="evidence-panel collection-panel"><SectionHeader index="04" title="Collection overview" source="LIVE SOURCE STATUS" /><div className="collection-flow">{sources.map(([icon, name, status, detail], index) => <div className="source-row" key={name}><span className="source-icon"><Icon name={icon} /></span><div className="source-copy"><strong>{name}</strong><small>{detail}</small></div><span className="flow-line"><i style={{ '--delay': `${index * 180}ms` }} /></span><span className={`source-state${status === 'Unavailable' ? ' warning' : ''}`}><Icon name={status === 'Unavailable' ? 'close' : 'check'} size={14} />{status}</span></div>)}</div><div className="collection-summary"><div><strong>4</strong><span>Public sources</span></div><div><strong>6</strong><span>Evidence classes</span></div><div><strong>{result.warnings.length}</strong><span>Collection warnings</span></div></div></section>
}

function CapturePanel({ result }) {
  const [imageState, setImageState] = useState('loading')
  const [downloading, setDownloading] = useState(false)
  const downloadCapture = async () => { if (!result.screenshotUrl) return; setDownloading(true); try { const response = await fetch(result.screenshotUrl); if (!response.ok) throw new Error(); const blob = await response.blob(); const objectUrl = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = objectUrl; anchor.download = `${result.target.hostname}-capture.png`; anchor.click(); URL.revokeObjectURL(objectUrl) } catch { window.open(result.screenshotUrl, '_blank', 'noopener,noreferrer') } finally { setDownloading(false) } }
  return <section className="evidence-panel capture-panel" id="page-capture"><SectionHeader index="05" title="Page capture" source="THUM.IO" /><div className={`capture-frame ${imageState}`}>{result.screenshotUrl ? <img src={result.screenshotUrl} alt={`Full-page capture of ${result.target.hostname}`} onLoad={() => setImageState('loaded')} onError={() => setImageState('error')} /> : null}{imageState === 'loading' ? <span>Generating full-page capture…</span> : null}{imageState === 'error' || !result.screenshotUrl ? <span>Capture unavailable for this target.</span> : null}</div><div className="capture-actions"><a className={!result.screenshotUrl ? 'disabled' : ''} href={result.screenshotUrl || undefined} target="_blank" rel="noreferrer" aria-disabled={!result.screenshotUrl}>Open capture <Icon name="external" /></a><button type="button" onClick={downloadCapture} disabled={!result.screenshotUrl || downloading}>{downloading ? 'Downloading…' : 'Download image'} <Icon name="download" /></button></div></section>
}

function Sources({ warnings }) {
  return <details className="sources" id="methodology" open><summary><span><Icon name="file" />Sources &amp; legal caveats</span><small>Public-source methodology</small></summary><div className="sources-body"><p>SiteSummons makes passive browser requests to public RDAP, Google DNS-over-HTTPS, GeoJS, and Thum.io endpoints. Domain and IP registration are sourced from RDAP; GeoJS supplies approximate IP location. The submitted URL and resolved IP are shared with those providers to produce this report.</p><p>Results may be incomplete, cached, or change over time. IP allocation country and estimated location are not proof of an operator’s identity or physical location. This is not legal advice. Preserve original files and consult counsel before taking action.</p>{warnings.length ? <ul>{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}</div></details>
}

function Report({ result, loading, selectedDns, onDnsChange }) {
  return <main className={`report${loading ? ' is-refreshing' : ''}`} aria-busy={loading}><ResultIdentity result={result} loading={loading} /><SummaryRail result={result} /><div className="evidence-workspace"><RegistrationSection registration={result.registration} /><DnsSection dns={result.dns} selectedType={selectedDns} onTypeChange={onDnsChange} /><NetworkPanel ip={result.resolvedIp} registration={result.ipRegistration} /><CollectionOverview result={result} /><CapturePanel key={result.screenshotUrl || result.target.url} result={result} /><GeoPanel geo={result.geo} /><EnforcementContactPanel registration={result.ipRegistration} /></div><Sources warnings={result.warnings} /></main>
}

function App() {
  const initialUrl = useMemo(() => new URLSearchParams(window.location.search).get('url') || 'https://example.com', [])
  const [input, setInput] = useState(initialUrl)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedDns, setSelectedDns] = useState('MX')
  const [menuOpen, setMenuOpen] = useState(false)
  const [signalsPaused, setSignalsPaused] = useState(false)
  const requestRef = useRef(null)
  const inputRef = useRef(null)

  const runAnalysis = useCallback(async (value, updateLocation = true) => { requestRef.current?.abort(); const controller = new AbortController(); requestRef.current = controller; setLoading(true); setError(''); try { const nextResult = await analyzeUrl(value, { signal: controller.signal }); if (controller.signal.aborted) return; setResult(nextResult); setInput(nextResult.target.url); setSelectedDns('MX'); if (updateLocation) { const pageUrl = new URL(window.location.href); pageUrl.searchParams.set('url', nextResult.target.url); window.history.replaceState({}, '', pageUrl) } } catch (caught) { if (caught.name !== 'AbortError') setError(caught.message || 'The analysis could not be completed.') } finally { if (!controller.signal.aborted) setLoading(false) } }, [])
  useEffect(() => { const timeout = window.setTimeout(() => runAnalysis(initialUrl, false), 0); return () => { window.clearTimeout(timeout); requestRef.current?.abort() } }, [initialUrl, runAnalysis])
  useEffect(() => { const handleKey = (event) => { if (event.key === 'Escape') setMenuOpen(false) }; window.addEventListener('keydown', handleKey); return () => window.removeEventListener('keydown', handleKey) }, [])
  const focusLookup = () => { setMenuOpen(false); inputRef.current?.focus(); inputRef.current?.select(); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  return <div className={`app-shell${signalsPaused ? ' signals-paused' : ''}`} id="top"><Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} onNewLookup={focusLookup} /><div className="app-main"><TopBar onMenu={() => setMenuOpen(true)} paused={signalsPaused} onPause={() => setSignalsPaused((current) => !current)} /><div className="content-shell"><LookupForm value={input} onChange={setInput} onSubmit={(event) => { event.preventDefault(); runAnalysis(input) }} loading={loading} error={error} inputRef={inputRef} />{result ? <Report result={result} loading={loading} selectedDns={selectedDns} onDnsChange={setSelectedDns} /> : <div className="report-skeleton" aria-hidden="true"><i /><i /><i /></div>}<footer><strong>SiteSummons</strong><span>Public-source evidence for enforcement workflows.</span></footer></div></div></div>
}

export default App
