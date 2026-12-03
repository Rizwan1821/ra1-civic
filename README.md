# RA1 Civic

A resident and a moderator look at the same neighbourhood issue from different roles. Open the map to find an existing streetlight, road, waste or water report before submitting a duplicate. Select a pin with the mouse or keyboard to open its status history. The report list offers the same selection when pins overlap.

![The synthetic bus-stop issue selected on the running map](screenshots/desktop.png)

## Open a sample neighbourhood

From a Python 3.12 virtual environment, run:

```sh
python -m pip install -r requirements.lock
python run.py --demo --port 8782
```

Open the printed **resident-a** and **moderator** links in separate tabs. Use **Map category** to narrow the visible reports. Select the bus-stop streetlight and inspect the changes under its title. Open **Report a local issue** to check for open reports within 250 metres of the selected coordinates. The moderator can publish a pending report and record each status change. The demo store is separate from a personal store.

## Drafts and location data

The map plots rounded coordinates relative to visible reports. It has no street basemap. Search radius is calculated on the server. Drafts can queue in the open browser tab during a connection loss and are retried after reconnecting. Clear any unsent drafts before sharing a browser profile. Reports use local SQLite storage and role links are bearer credentials. Treat report coordinates, photos and role links as private.

See [local operation and data recovery](docs/deployment.md), [test commands](docs/testing.md) and [security boundaries](SECURITY.md).
