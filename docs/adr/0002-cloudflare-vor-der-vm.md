# Härtung der öffentlichen Instanz: Cloudflare vor der Hetzner-VM

Die öffentliche Demo-Instanz soll ohne Anmeldung jedem erreichbar sein und muss gegen übermäßige Nutzung/Missbrauch gehärtet werden. Entscheidung: Cloudflare (Free-Tier) als DNS + Reverse-Protection vor der Hetzner-VM — Bot-Management und Rate-Limits auf Cloudflare-Ebene, Caddy-Rate-Limits als zweite Linie, hcloud-Firewall lässt nur 80/443 von Cloudflare-IPs zu.

**Considered Options:**
- Nur hcloud-Firewall + Caddy-Limits: einfacher, aber die VM-IP liegt ungeschützt offen und Rate-Limits greifen erst auf dem eigenen Webserver.

**Consequences:** Besucher-IPs laufen über Cloudflare (im Datenschutz/Impressum zu berücksichtigen); VM-IP ist optional änderbar, solange DNS bei Cloudflare bleibt.