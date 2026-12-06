# Launch-Checkliste — öffentliche Instanz

Block 3 (Veröffentlichung + Deploy) ist erst **abzuhaken**, wenn alle Punkte
erledigt sind. Stand: 2026-12-06.

## Rechtliches (BLOCKIEREND)

- [ ] CH-Umzug abgeschlossen bzw. Firmendaten final
- [ ] `frontend/public/impressum.html`: alle `[ECKIGEN KLAMMERN]` ersetzt
      (Name, Adresse, Land)
- [ ] `frontend/public/datenschutz.html`: Platzhalter-Entwurf rechtlich geprüft,
      Cloudflare-Abschnitt (Abschnitt 4) final gefüllt, Datum ergänzt
- [ ] Impressum- und Datenschutz-Links in der Topbar erreichbar (Test nach Deploy)

## GitHub (Public Repo)

- [x] MIT-LICENSE vorhanden
- [x] README deutsch + englischer Abschnitt
- [ ] Repo `NPuhlmann/Raumplaner` auf GitHub anlegen (public) und pushen
- [ ] GitHub Issues aktiv (von Tag 1, per Decision Q13)
- [ ] Optional: Forgejo-Mirror (später)

## Deploy (Hetzner + Cloudflare, siehe docs/adr/0002)

- [ ] Cloudflare-Zone für die Domain angelegt (DNS + Proxied-Status)
- [ ] Hetzner-hcloud-Firewall: nur 80/443, nur von Cloudflare-IP-Ranges
- [ ] Caddy-Rate-Limits konfiguriert (zweite Linie)
- [ ] `docker-compose.yml`-Domain (`raumplan.nico-puhlmann.de` oder finale Domain) geprüft
- [ ] TLS-Zertifikat via Let's Encrypt funktioniert (DNS-only-Test, dann Proxied)
- [ ] Demo-Instanz erreichbar, Impressum/Datenschutz live

## Betrieb

- [ ] healthchecks.io-Ping für den Uptime-Check (optional, empfohlen)
- [ ] Hetzner-Cloud-API-Token rotiert (Klärung aus Backup-Session: Token lag im Klartext in Langfuse-Memory)

## Vor Launch-Verkündung

- [ ] `npm test` + `npx tsc -b` + `npm run lint` grün
- [ ] README-Links funktionieren auf GitHub (LICENSE, ADRs, GLOSSARY)