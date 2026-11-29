# RA1 Civic

Log a public tap leak or broken streetlamp, find open reports within 250 metres, and follow the moderator’s updates. Residents can support an existing report. A browser outbox retains an unsent draft while the open page is disconnected.

![RA1 Civic running locally with demonstration data](screenshots/desktop.png)

## Try the demo

Install Python 3.12. Open a terminal in this repository. These PowerShell commands also work in the VS Code terminal.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.lock
.\.venv\Scripts\python.exe run.py --demo --port 8782
```

Open the complete local link printed in the terminal. It includes a temporary role credential. The demonstration data stays in a separate folder from personal records.

1. Open a resident link. Choose English or తెలుగు. Select a numbered point on the local map or its corresponding issue in the list.
2. Open **Report a local issue**. Choose a category, locality and coordinates. Check nearby reports, then submit or confirm an existing report.
3. Open the moderator link in another tab. Review the pending submission and move it to Open, In progress and Resolved. Return to the resident link and reload to see the published updates.

## Personal setup

For a real local station use `python run.py --port 8782`. Use a stable port and browser profile so the offline outbox remains available. Two local resident identities and one moderator are printed. Give each person only the link for their role. Default launch identities are intended for a trusted kiosk demonstration.

## Implementation and scope

The browser assigns a UUID before queuing a report. SQLite binds that UUID to the submitting identity and normalized content. A retry returns its existing ID and rejects a changed payload. The browser keeps queues separate by station and resident. Coordinates are rounded to three decimals before storage and proximity checks. Only approved reports enter other residents’ views. The area plot uses relative positions within the visible reports.

The area map plots report positions without a street basemap. Offline capture requires the page to be open before connectivity is lost. Refreshing a disconnected browser cannot load the application. Persistent drafts on shared computers need a dedicated browser profile. Locality analytics count reports visible to the current role. Government routing, identity onboarding and independent Telugu usability testing are outside this release.

## Verification

Run the following command inside the virtual environment.

```sh
python -m unittest discover -s tests -v
```

An identical offline replay produces one report and repeated community confirmation counts once.

[Linux setup, backup and recovery](docs/deployment.md) · [Security model](SECURITY.md) · [Verification](docs/testing.md) · [Mobile screenshot](screenshots/mobile.png)

Released under the MIT license. Implementation and documentation were developed with AI assistance.
