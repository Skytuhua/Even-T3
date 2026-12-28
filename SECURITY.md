# Security policy: T3 Remote

Report security concerns privately: on this repository's GitHub page, open **Security** and choose **Report a vulnerability**. If that button is missing, open an issue that says only that you have a security concern, without any details, and wait for a private way to send them. For a problem that is also in Thread Lens, the app this one is built on, tell its maintainers too, in the same private way.

The same goes for unlawful content or work that was copied without permission: report it privately, or in an [issue](https://github.com/Skytuhua/Even-T3/issues) if it isn't sensitive. The owner of this repository handles every report and tells you what came of it.

Include the affected version, platform, observed behavior and potential impact. Use sample data and redact addresses, pairing links, tokens, Deepgram keys, private conversations, logs and audio. Avoid posting sensitive details in issues or pull requests.

If a phone is lost or a session may have been exposed, revoke its “T3 Remote for glasses” sessions on the T3 server, and delete the Deepgram key it held in the Deepgram Console. [Revocation instructions](docs/guide/Connections-and-privacy.md#revoke-access).

If you self-host the optional widget bridge with glasses pop-ups, keep it private to your tailnet or VPN and set `BRIDGE_PATH` to a random secret path prefix (matching `VITE_WIDGET_ENDPOINT`) so `/notify` polls require that secret in addition to the phone's Even ID.

## Maintenance

Fixes target the current main branch and the next Even Hub build. Maintainers should acknowledge reports privately, coordinate a fix, test it and publish an advisory when appropriate. Keep report details out of public CI.

Release reviews cover requested scopes, destinations for recordings and messages, changes to the network whitelist, storage, dependencies and workflow permissions. Dependabot updates receive the same checks and review as other contributions. No store credentials belong in CI.

The packages the app is built with are checked for known vulnerabilities by Dependabot, and with `npm audit` before each release and at least every six months.

The project has automated checks and a [maintainer review checklist](docs/MAINTAINING.md). No independent security audit has been completed.
