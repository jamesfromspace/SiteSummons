# SiteSummons

SiteSummons is a static, browser-based URL evidence report designed for GitHub Pages. Enter a public HTTP or HTTPS URL to assemble registration, DNS, hosting, IP-location, and page-capture evidence for investigations, cease-and-desist notices, and takedown preparation.

## What it collects

- Domain registration plus IP allocation and abuse-contact records through RDAP
- A, AAAA, MX, NS, and TXT records through DNS-over-HTTPS
- Resolved IP, network range, RIR, allocation owner/type/country, status, and published abuse contacts
- GeoJS-estimated ASN, organization, city/region/country, timezone, accuracy radius, and coordinates
- A full-page website capture with open and download actions
- Shareable report URLs using the `?url=` query parameter

All analysis is passive. The app does not scan ports, enumerate vulnerabilities, or attempt authentication. Results support investigative workflows but are not legal advice and do not independently establish identity, ownership, infringement, or admissibility.

## Run locally

```bash
npm install
npm run dev
```

Quality checks:

```bash
npm run lint
npm run test
npm run build
npm run visual:qa
```

The visual QA script expects the development server at `http://127.0.0.1:3000` and uses deterministic mocked public responses.

## Deploy to GitHub Pages

1. Create a GitHub repository and push this project to its `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **GitHub Actions** as the source.
4. Push to `main` or run the **Deploy to GitHub Pages** workflow manually.

The Vite build uses relative asset paths, so it works both at `username.github.io` and at `username.github.io/repository-name/`.

## Public providers and privacy

The browser sends the entered hostname or URL to these public providers:

- [RDAP.org](https://www.rdap.org/) for domain and IP registration records
- [Google Public DNS](https://developers.google.com/speed/public-dns/docs/doh) for DNS records
- [GeoJS](https://www.geojs.io/) for approximate IP-location metadata
- [Thum.io](https://www.thum.io/) for page captures

These providers have their own availability, rate limits, retention practices, and terms. Results can be cached, incomplete, or stale. IP geolocation describes an approximate network location—not a person’s location. For sensitive, high-volume, or commercial use, put provider calls behind a backend you control and review each provider’s terms.

Legacy raw WHOIS is not included because GitHub Pages cannot open WHOIS TCP/43 connections. RDAP provides structured domain and IP allocation data over HTTPS without requiring a private backend.
