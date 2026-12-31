# Security policy

## Supported versions

Security fixes go into the latest release on npm. Older versions get no fixes: update to the latest one.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub:
[Report a vulnerability](https://github.com/Sandritsch91/yahe/security/advisories/new)
(repository → Security → Advisories → Report a vulnerability).

Include, as far as you can:

- the yahe version and the browser,
- the HTML or the steps that show the problem (for the sanitizer: the input and what came out),
- the options the editor was created with, if they matter.

You get an answer within a week. Once a fix is released, the advisory is published and names you, unless you
prefer not to be named.

## What counts

- HTML that passes the sanitizer and runs script, loads a resource from a host the options do not allow, or
  keeps an attribute, URL scheme or style the allowlists exclude. This covers the initial content, `html.set()`,
  `html.insert()`, pasting, dropping and the code view.
- A way to make the editor write unsanitized HTML into the page.
- A video embed that ends up with a URL other than the canonical one of an allowed provider.

Not a vulnerability in yahe: HTML that your server stores or shows without sanitizing it. The editor protects
the editing page only, see [Security and HTML filtering](docs/security.md).
