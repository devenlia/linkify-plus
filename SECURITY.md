# Security policy

## Supported versions

Security fixes are made for the latest release only. Linkify+ is still at
`0.x`, so please update to the newest version before reporting.

| Version | Supported |
| --- | --- |
| Latest release | Yes |
| Anything older | No |

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately through GitHub instead:
[Report a vulnerability](https://github.com/devenlia/linkify-plus/security/advisories/new)
(the "Security" tab of the repository, then "Report a vulnerability").

Include what you found, the version you tested, and the steps or a proof of
concept that shows the impact. You can expect a first answer within a week.
Once a fix is released, the advisory is published and you are credited, unless
you would rather not be.

## What is intended behaviour

Linkify+ is a dashboard for a homelab, and a few things that would be a finding
elsewhere are deliberate here. Reports about them are still welcome if you can
show an impact beyond what is described.

- **Requests to private and LAN addresses.** The server fetches favicons and
  page titles from whatever URL a link points at, including internal hosts.
  That is the point of the app. Only an authenticated user can add links, so no
  SSRF address filtering is applied.
- **No authentication when `LINKIFY_PASSWORD` is unset.** This is meant for
  trusted networks and is warned about at startup.
- **`LINKIFY_INSECURE_TLS=1` disables certificate validation** for all
  outbound requests of the process. It is opt-in and documented.
- **Plain HTTP.** The session cookie only gets the `Secure` flag when the
  request arrived over HTTPS, because many installs run on the LAN without TLS.
  Put Linkify+ behind a TLS-terminating reverse proxy if it is reachable from
  outside your network.

Things that are in scope include, for example: bypassing the login, forging a
session cookie, script execution through a stored link, icon, logo or SVG, open
redirects, and anything that lets an unauthenticated user read or change data.
