# Security policy

## Supported versions

| Package | Supported |
| --- | --- |
| `uniku` | The latest stable release and the latest `rc` |
| `@uniku/cli` | The latest release |

Fixes ship in a new release of the current major version. Older versions do not get backports.

## Report a vulnerability

Do not describe the vulnerability in a public issue.

Open the repository's [Security tab](https://github.com/jkomyno/uniku/security) and choose **Report a vulnerability**. If that button is missing, open an issue that asks for a private contact and leaves out every detail of the problem.

Include the affected version, the runtime, and the smallest code that shows the problem.

## What counts

These are vulnerabilities:

- output that is more predictable than its format allows, including any use of a source other than `crypto.getRandomValues`
- two IDs that repeat although the [stability contract](docs/STABILITY.md#monotonic-state) says they cannot
- input to a parser or validator that hangs the process or exhausts its memory
- a published package or CLI binary whose contents do not match its source commit

These are properties of the formats, not vulnerabilities:

- time-ordered IDs reveal when they were made
- anyone who knows the name and namespace can compute a UUID v5
- Sqids are encodings that anyone can decode, not secrets
- holding an ID does not prove permission to use what it names
