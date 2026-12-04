import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { analyzeUrl, DNS_TYPES, parseMxValue } from './lib/intelligence.js'

const THEME_STORAGE_KEY = 'sitesummons:theme:v1'

function ArrowUpRightIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 15 15 5M7 5h8v8" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3v10m0 0 4-4m-4 4L6 9M4 16h12" />
    </svg>
  )
}

function PinIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 18s6-5 6-11a6 6 0 1 0-12 0c0 6 6 11 6 11Z" />
      <circle cx="10" cy="7" r="2" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 15.4A8 8 0 0 1 8.6 4 8.2 8.2 0 1 0 20 15.4Z" />
    </svg>
  )
}

function formatDate(value) {
  if (!value) return 'Not publicly listed'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: '2-digit' }).format(parsed)
}

function formatCheckedAt(value) {
  if (!value) return 'Checked moments ago'
  return `Checked ${new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(new Date(value))}`
}

function Header({ theme, onThemeChange, onNewLookup }) {
  return (
    <header className="site-header">
      <a className="wordmark" href="#top" aria-label="SiteSummons home">SiteSummons</a>
      <span className="header-rule" aria-hidden="true" />
      <nav aria-label="Primary navigation">
        <button type="button" className="nav-link active" onClick={onNewLookup}>New lookup</button>
        <a className="nav-link" href="#methodology">Methodology</a>
      </nav>
      <button
        className="theme-toggle"
        type="button"
        aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        onClick={onThemeChange}
      >
        {theme === 'light' ? <SunIcon /> : <MoonIcon />}
      </button>
    </header>
  )
}

function LoadingDots() {
  return (
    <span className="loading-dots" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  )
}

function LookupForm({ value, onChange, onSubmit, loading, error, inputRef }) {
  return (
    <section className="lookup" id="lookup" aria-labelledby="lookup-title">
      <h1 id="lookup-title">Build the record behind a URL.</h1>
      <p className="lookup-intro">Assemble public registration, DNS, mail, hosting, and page evidence for investigation and enforcement.</p>
      <form className="lookup-form" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="target-url">Public URL</label>
        <input
          id="target-url"
          ref={inputRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck="false"
          placeholder="https://example.com"
          aria-describedby={error ? 'lookup-error' : 'lookup-note'}
        />
        <button className="primary-button" type="submit" disabled={loading}>
          {loading ? 'Analyzing…' : 'Analyze URL'}
        </button>
        <div className="lookup-note" id="lookup-note">
          <LoadingDots />
          <span>Public sources only · No active scanning</span>
        </div>
      </form>
      {error ? <p className="form-error" id="lookup-error" role="alert">{error}</p> : null}
      {loading ? <p className="loading-status" role="status">Reading public registry, DNS, and host sources…</p> : null}
    </section>
  )
}

function StatusLine({ result, loading }) {
  return (
    <div className="status-line" aria-live="polite">
      <span className="status-accent" aria-hidden="true" />
      <h2>{result.target.hostname}</h2>
      <span className="status-divider" aria-hidden="true" />
      <span className={`status-chip${loading ? ' is-loading' : ''}`}>
        <span className="status-dot" />
        {loading ? 'Refreshing analysis' : 'Analysis complete'}
      </span>
      <span className="status-divider" aria-hidden="true" />
      <span className="checked-time">{formatCheckedAt(result.checkedAt)}</span>
    </div>
  )
}

function SummaryRail({ result }) {
  const registrar = result.registration?.registrar ?? 'Not available'
  const ip = result.resolvedIp ?? 'Not resolved'
  const country = result.geo ? `${result.geo.country}${result.geo.countryCode ? ` (${result.geo.countryCode})` : ''}` : 'Not available'
  const mx = result.dns.MX?.[0] ? parseMxValue(result.dns.MX[0].value).exchange : 'No MX record'

  const items = [
    ['Registrar', registrar],
    ['IP address', ip],
    ['Country', country],
    ['Mail provider', mx],
  ]

  return (
    <div className="summary-rail">
      {items.map(([label, value]) => (
        <div className="summary-item" key={label}>
          <span>{label}</span>
          <strong title={value}>{value}</strong>
        </div>
      ))}
    </div>
  )
}

function EvidenceTitle({ title, description, source }) {
  return (
    <div className="evidence-title">
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <span className="source-label">Source: {source}</span>
    </div>
  )
}

function DataRows({ rows }) {
  return (
    <dl className="data-rows">
      {rows.map(([label, value]) => (
        <div className="data-row" key={label}>
          <dt>{label}</dt>
          <dd>{value || 'Not publicly listed'}</dd>
        </div>
      ))}
    </dl>
  )
}

function RegistrationSection({ registration }) {
  const rows = registration
    ? [
        ['Registrar', registration.registrar],
        ['Created', formatDate(registration.created)],
        ['Updated', formatDate(registration.updated)],
        ['Expires', formatDate(registration.expires)],
        ['Registrant country', registration.registrantCountry],
        ['Nameservers', registration.nameservers.join(', ') || 'Not publicly listed'],
      ]
    : [
        ['Registration', 'RDAP registration data was not available for this target.'],
      ]

  return (
    <section className="evidence-section registration-section">
      <EvidenceTitle
        title="Registration"
        description="Domain registration details from public RDAP/WHOIS records."
        source="RDAP / WHOIS"
      />
      <DataRows rows={rows} />
    </section>
  )
}

function DnsTable({ type, records }) {
  if (!records.length) {
    return <div className="empty-row">No public {type} records were returned.</div>
  }

  if (type === 'MX') {
    return (
      <div className="table-wrap">
        <table>
          <thead><tr><th>Preference</th><th>Exchange</th><th>TTL</th></tr></thead>
          <tbody>
            {records.map((record, index) => {
              const mx = parseMxValue(record.value)
              return <tr key={`${record.value}-${index}`}><td>{mx.preference}</td><td>{mx.exchange}</td><td>{record.ttl}s</td></tr>
            })}
          </tbody>
        </table>
      </div>
    )
  }

  const heading = type === 'A' || type === 'AAAA' ? 'Address' : type === 'NS' ? 'Nameserver' : 'Value'
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>{heading}</th><th>TTL</th></tr></thead>
        <tbody>
          {records.map((record, index) => (
            <tr key={`${record.value}-${index}`}><td>{record.value.replace(/\.$/, '')}</td><td>{record.ttl}s</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function DnsSection({ dns, hostname, selectedType, onTypeChange }) {
  return (
    <section className="evidence-section dns-section">
      <EvidenceTitle
        title="DNS records"
        description={`Public DNS records for ${hostname}.`}
        source="DNS (public resolver)"
      />
      <div className="dns-content">
        <div className="dns-tabs" role="tablist" aria-label="DNS record types">
          {DNS_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={selectedType === type}
              className={selectedType === type ? 'active' : ''}
              onClick={() => onTypeChange(type)}
            >
              {type}
              <span>{dns[type]?.length ?? 0}</span>
            </button>
          ))}
        </div>
        <div role="tabpanel" aria-label={`${selectedType} records`}>
          <DnsTable type={selectedType} records={dns[selectedType] ?? []} />
        </div>
      </div>
    </section>
  )
}

function LocationPanel({ geo, ip }) {
  const rows = geo
    ? [
        ['IP address', geo.ip],
        ['City', geo.city],
        ['Region', geo.region],
        ['Country', `${geo.country}${geo.countryCode ? ` (${geo.countryCode})` : ''}`],
        ['ASN', geo.asn],
        ['Organization', geo.organization],
        ['Timezone', `${geo.timezone}${geo.utc ? ` (${geo.utc})` : ''}`],
        ['Coordinates', geo.latitude != null && geo.longitude != null ? `${geo.latitude}, ${geo.longitude}` : 'Not available'],
      ]
    : [['IP address', ip || 'Not resolved'], ['Location', 'Location data was not available.']]

  return (
    <section className="split-panel location-panel">
      <EvidenceTitle title="IP location" description="Hosting and network location derived from the resolved IP address." source="IPWHO.IS" />
      <DataRows rows={rows} />
      {geo?.latitude != null ? (
        <div className="coordinates-field">
          <PinIcon />
          <span>{geo.latitude}, {geo.longitude}</span>
        </div>
      ) : null}
    </section>
  )
}

function CapturePanel({ result }) {
  const [imageState, setImageState] = useState('loading')
  const [downloading, setDownloading] = useState(false)

  const downloadCapture = async () => {
    if (!result.screenshotUrl) return
    setDownloading(true)
    try {
      const response = await fetch(result.screenshotUrl)
      if (!response.ok) throw new Error('Capture download failed')
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = `${result.target.hostname}-capture.png`
      anchor.click()
      URL.revokeObjectURL(objectUrl)
    } catch {
      window.open(result.screenshotUrl, '_blank', 'noopener,noreferrer')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section className="split-panel capture-panel">
      <EvidenceTitle title="Full-page capture" description="A full-page screenshot of the resolved public web page." source="THUM.IO" />
      <div className={`capture-frame ${imageState}`}>
        {result.screenshotUrl ? (
          <img
            src={result.screenshotUrl}
            alt={`Full-page capture of ${result.target.hostname}`}
            onLoad={() => setImageState('loaded')}
            onError={() => setImageState('error')}
          />
        ) : null}
        {imageState === 'loading' ? <span className="capture-message">Generating full-page capture…</span> : null}
        {imageState === 'error' || !result.screenshotUrl ? <span className="capture-message">Capture unavailable for this target.</span> : null}
      </div>
      <div className="capture-actions">
        <a
          className={`primary-button button-link${result.screenshotUrl ? '' : ' disabled'}`}
          href={result.screenshotUrl || undefined}
          target="_blank"
          rel="noreferrer"
          aria-disabled={!result.screenshotUrl}
        >
          Open capture <ArrowUpRightIcon />
        </a>
        <button className="secondary-button" type="button" onClick={downloadCapture} disabled={!result.screenshotUrl || downloading}>
          {downloading ? 'Downloading…' : 'Download image'} <DownloadIcon />
        </button>
      </div>
    </section>
  )
}

function Sources({ warnings }) {
  return (
    <details className="sources" id="methodology" open>
      <summary>Sources &amp; legal caveats</summary>
      <div className="sources-body">
        <p>
          SiteSummons makes passive browser requests to public endpoints: <a href="https://www.rdap.org/" target="_blank" rel="noreferrer">RDAP</a>,{' '}
          <a href="https://developers.google.com/speed/public-dns/docs/doh" target="_blank" rel="noreferrer">Google DNS-over-HTTPS</a>,{' '}
          <a href="https://ipwhois.io/" target="_blank" rel="noreferrer">IPWhois</a>, and{' '}
          <a href="https://www.thum.io/" target="_blank" rel="noreferrer">Thum.io</a>. The URL is shared with those providers to produce the report.
        </p>
        <p>Results can be incomplete, cached, or change over time. SiteSummons is not legal advice and does not establish identity, ownership, infringement, or admissibility. Preserve original files and consult counsel before sending notices or pursuing takedowns.</p>
        {warnings.length ? (
          <ul>
            {warnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        ) : null}
      </div>
    </details>
  )
}

function Report({ result, loading, selectedDns, onDnsChange }) {
  return (
    <main className={`report${loading ? ' is-refreshing' : ''}`} aria-busy={loading}>
      <StatusLine result={result} loading={loading} />
      <SummaryRail result={result} />
      <RegistrationSection registration={result.registration} />
      <DnsSection dns={result.dns} hostname={result.target.hostname} selectedType={selectedDns} onTypeChange={onDnsChange} />
      <div className="evidence-split">
        <LocationPanel geo={result.geo} ip={result.resolvedIp} />
        <CapturePanel key={result.screenshotUrl || result.target.url} result={result} />
      </div>
      <Sources warnings={result.warnings} />
    </main>
  )
}

function App() {
  const initialUrl = useMemo(() => new URLSearchParams(window.location.search).get('url') || 'https://example.com', [])
  const [input, setInput] = useState(initialUrl)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedDns, setSelectedDns] = useState('MX')
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_STORAGE_KEY) || 'light')
  const requestRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

  const runAnalysis = useCallback(async (value, updateLocation = true) => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setError('')

    try {
      const nextResult = await analyzeUrl(value, { signal: controller.signal })
      if (controller.signal.aborted) return
      setResult(nextResult)
      setInput(nextResult.target.url)
      setSelectedDns('MX')

      if (updateLocation) {
        const pageUrl = new URL(window.location.href)
        pageUrl.searchParams.set('url', nextResult.target.url)
        window.history.replaceState({}, '', pageUrl)
      }
    } catch (caught) {
      if (caught.name !== 'AbortError') setError(caught.message || 'The analysis could not be completed.')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(() => runAnalysis(initialUrl, false), 0)
    return () => {
      window.clearTimeout(timeout)
      requestRef.current?.abort()
    }
  }, [initialUrl, runAnalysis])

  const submitLookup = (event) => {
    event.preventDefault()
    runAnalysis(input)
  }

  const focusLookup = () => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }

  return (
    <div className="app-shell" id="top">
      <Header
        theme={theme}
        onThemeChange={() => setTheme((current) => current === 'light' ? 'dark' : 'light')}
        onNewLookup={focusLookup}
      />
      <LookupForm
        value={input}
        onChange={setInput}
        onSubmit={submitLookup}
        loading={loading}
        error={error}
        inputRef={inputRef}
      />
      {result ? <Report result={result} loading={loading} selectedDns={selectedDns} onDnsChange={setSelectedDns} /> : (
        <div className="report-skeleton" aria-hidden="true"><i /><i /><i /></div>
      )}
      <footer>
        <strong>SiteSummons</strong>
        <span aria-hidden="true" />
        <p>Public-source evidence for enforcement workflows.</p>
      </footer>
    </div>
  )
}

export default App
