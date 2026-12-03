# Architecture

The browser assigns a UUID before queuing a report. SQLite binds that UUID to the submitting identity and normalized content. A retry returns its existing ID and rejects a changed payload. The browser keeps queues separate by station and resident. Coordinates are rounded to three decimals before storage and proximity checks. Only approved reports enter other residents’ views. The area plot uses relative positions within the visible reports.

## Request path

The browser sends JSON to the loopback server. The server checks the session and routes the operation to the domain module in run.py. SQLite transactions persist state in the private data directory. External executables, if used, are selected by application code.

## Engineering trade-off

The area map plots report positions without a street basemap. Offline capture requires the page to be open before connectivity is lost. Refreshing a disconnected browser cannot load the application. Persistent drafts on shared computers need a dedicated browser profile. Locality analytics count reports visible to the current role. Government routing, identity onboarding and independent Telugu usability testing are outside this release.

## Operator interaction

The map filters the pins, equivalent keyboard-accessible report list and locality counts using the same visible records. Selection updates the pinned report and its history. The snapshot still uses rounded coordinates.
