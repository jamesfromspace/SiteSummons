import { chromium } from 'playwright-core'

const dnsAnswers = {
  A: [{ name: 'example.com.', type: 1, TTL: 300, data: '93.184.216.34' }],
  AAAA: [{ name: 'example.com.', type: 28, TTL: 300, data: '2606:2800:220:1:248:1893:25c8:1946' }],
  MX: [{ name: 'example.com.', type: 15, TTL: 300, data: '10 mail.example.com.' }],
  NS: [
    { name: 'example.com.', type: 2, TTL: 300, data: 'a.iana-servers.net.' },
    { name: 'example.com.', type: 2, TTL: 300, data: 'b.iana-servers.net.' },
  ],
  TXT: [{ name: 'example.com.', type: 16, TTL: 300, data: '"v=spf1 -all"' }],
}

const screenshotMock = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600">
    <rect width="1200" height="1600" fill="#fff"/>
    <rect width="1200" height="130" fill="#f4f5f7"/>
    <text x="70" y="82" font-family="Georgia" font-size="46" fill="#101828">IANA</text>
    <rect y="130" width="1200" height="420" fill="#183966"/>
    <text x="70" y="340" font-family="Georgia" font-size="72" fill="#fff">Example Domain</text>
    <text x="70" y="650" font-family="Arial" font-size="32" fill="#344054">Documentation example for web standards.</text>
  </svg>`

async function installMocks(page) {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())

    if (url.hostname === 'rdap.org') {
      if (url.pathname.startsWith('/ip/')) {
        return route.fulfill({
          contentType: 'application/rdap+json',
          body: JSON.stringify({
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
            events: [
              { eventAction: 'registration', eventDate: '2008-06-02T00:00:00Z' },
              { eventAction: 'last changed', eventDate: '2025-03-04T00:00:00Z' },
            ],
            entities: [
              { roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', 'Edgecast Inc.']]] },
              { roles: ['abuse'], vcardArray: ['vcard', [['fn', {}, 'text', 'Network Abuse Desk'], ['email', {}, 'text', 'abuse@example.net'], ['tel', {}, 'uri', 'tel:+1-555-0100']]] },
            ],
          }),
        })
      }
      return route.fulfill({
        contentType: 'application/rdap+json',
        body: JSON.stringify({
          handle: 'EXAMPLE-COM',
          entities: [{
            roles: ['registrar'],
            handle: 'IANA',
            vcardArray: ['vcard', [['fn', {}, 'text', 'ICANN, Inc.']]],
          }],
          events: [
            { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
            { eventAction: 'last changed', eventDate: '2025-08-14T04:00:00Z' },
            { eventAction: 'expiration', eventDate: '2027-08-13T04:00:00Z' },
          ],
          nameservers: [{ ldhName: 'A.IANA-SERVERS.NET' }, { ldhName: 'B.IANA-SERVERS.NET' }],
        }),
      })
    }

    if (url.hostname === 'dns.google') {
      const type = url.searchParams.get('type')
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ Status: 0, Answer: dnsAnswers[type] ?? [] }) })
    }

    if (url.hostname === 'get.geojs.io') {
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          ip: '93.184.216.34',
          city: 'Los Angeles',
          region: 'California',
          country: 'United States',
          country_code: 'US',
          latitude: 34.05,
          longitude: -118.24,
          timezone: 'America/Los_Angeles',
          accuracy: 20,
          asn: 15133,
          organization_name: 'Edgecast Networks',
        }),
      })
    }

    if (url.hostname === 'image.thum.io') {
      return route.fulfill({ contentType: 'image/svg+xml', body: screenshotMock })
    }

    if (url.hostname.includes('googleapis.com') || url.hostname.includes('gstatic.com')) return route.fulfill({ contentType: 'text/css', body: '' })
    return route.continue()
  })
}

async function capture(browser, name, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, colorScheme: 'dark' })
  const page = await context.newPage()
  const consoleErrors = []
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) consoleErrors.push(`${message.type()}: ${message.text()}`)
  })
  await installMocks(page)
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' })
  await page.locator('.result-state').filter({ hasText: 'Analysis complete' }).waitFor()
  const networkText = await page.locator('.evidence-workspace').textContent()
  for (const expected of ['IP registration', 'ARIN', '93.184.216.0/24', 'Published enforcement contacts', 'abuse@example.net', 'Estimated IP location', '20 km']) {
    if (!networkText.includes(expected)) throw new Error(`${name}: missing network evidence: ${expected}`)
  }
  await page.getByRole('tab', { name: /^TXT/ }).click()
  const selected = await page.getByRole('tab', { name: /^TXT/ }).getAttribute('aria-selected')
  if (selected !== 'true') throw new Error(`${name}: DNS tab did not switch`)
  await page.getByRole('tab', { name: /^MX/ }).click()

  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    reportVisible: Boolean(document.querySelector('.report')),
  }))
  if (!metrics.reportVisible || metrics.scrollWidth > metrics.clientWidth) {
    throw new Error(`${name}: responsive overflow ${JSON.stringify(metrics)}`)
  }
  if (consoleErrors.length) throw new Error(`${name}: console errors ${JSON.stringify(consoleErrors)}`)

  if (name === 'mobile') {
    await page.getByRole('button', { name: 'Open navigation' }).click()
    if (!(await page.locator('.sidebar').getAttribute('class')).includes('open')) {
      throw new Error('mobile: navigation drawer did not open')
    }
    await page.keyboard.press('Escape')
  }

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(200)

  await page.screenshot({ path: `/tmp/sitesummons-${name}.png`, fullPage: true })
  await context.close()
  return metrics
}

console.log('Launching responsive QA browser…')
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  timeout: 15000,
  env: {
    ...process.env,
    XDG_CONFIG_HOME: '/tmp/sitesummons-pw-config',
    XDG_CACHE_HOME: '/tmp/sitesummons-pw-cache',
  },
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-crash-reporter', '--disable-breakpad'],
})

try {
  const desktop = await capture(browser, 'desktop', { width: 1440, height: 1280 })
  const mobile = await capture(browser, 'mobile', { width: 390, height: 844 })
  console.log(JSON.stringify({ desktop, mobile }))
} finally {
  await browser.close()
}
