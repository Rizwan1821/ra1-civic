# Security model

Public rows exclude the reporting identity. Rejected and pending issues remain visible only to the submitter and moderator. JPEG/PNG inputs are decoded, reduced in size and re-encoded without original metadata. Location rounding still reveals a general location. Faces, addresses or identifiers visible inside the picture require moderator review. Unsent drafts live in the browser profile until synced or cleared.

## Access boundary

The launcher binds to IPv4 loopback. Each role receives a freshly generated bearer credential in the launch URL fragment. The browser removes the fragment from the address bar and uses the tab session to send the credential in a request header. Restarting the process invalidates all previous links.

The HTTP handler checks the expected host, same-origin browser requests, JSON content type, request size and app role. The browser renders user-supplied strings through text nodes. The local operating system, browser profile and other processes running as the same OS user are inside the trust boundary.

Keep launcher links, actual input files, exports and backups private. For a security report, share a minimal synthetic reproduction through the repository owner's private security contact or GitHub private reporting when available. Keep personal records and credentials out of public issues.
