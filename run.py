"""Local civic reporting station. Published coordinates identify an area, not a household."""

import base64
import hashlib
import io
import json
import math
import uuid

from localapp import choice, database, decode_file, require, serve, text, timestamp
from PIL import Image, ImageOps, UnidentifiedImageError

CATEGORIES = ("Road", "Water", "Lighting", "Waste")
NEXT = {
    "Pending": ("Open", "Rejected"),
    "Open": ("In progress",),
    "In progress": ("Resolved", "Open"),
    "Resolved": ("Open",),
}


def distance(a, b, c, d):
    lat, lon, lat2, lon2 = map(math.radians, (a, b, c, d))
    h = (
        math.sin((lat2 - lat) / 2) ** 2
        + math.cos(lat) * math.cos(lat2) * math.sin((lon2 - lon) / 2) ** 2
    )
    return 6371000 * 2 * math.asin(min(1, math.sqrt(h)))


def coords(b):
    lat, lon = float(b["lat"]), float(b["lon"])
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("Enter valid coordinates.")
    return round(lat, 3), round(lon, 3)


def photo(raw):
    if not raw:
        return None
    original = decode_file(raw, 2_000_000)
    try:
        with Image.open(io.BytesIO(original), formats=["PNG", "JPEG"]) as image:
            if image.width * image.height > 8_000_000:
                raise ValueError("Choose a smaller photo.")
            clean = ImageOps.exif_transpose(image).convert("RGB")
            clean.thumbnail((960, 720))
            output = io.BytesIO()
            clean.save(output, format="JPEG", quality=78, exif=b"", icc_profile=None)
            return output.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ValueError("Invalid or oversized photograph.") from error


class Civic:
    roles = ("resident-a", "resident-b", "moderator")

    def __init__(self, folder, args):
        self.path = folder / "civic.sqlite"
        with database(self.path) as db:
            db.executescript("""CREATE TABLE IF NOT EXISTS issue(
              id INTEGER PRIMARY KEY,client TEXT UNIQUE, bodyhash TEXT,owner TEXT,category TEXT,title TEXT,locality TEXT,
              lat REAL,lon REAL,status TEXT,photo BLOB,created TEXT);
              CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,issue INTEGER REFERENCES issue(id),state TEXT,note TEXT,at TEXT);
              CREATE TABLE IF NOT EXISTS feedback(issue INTEGER REFERENCES issue(id),actor TEXT,PRIMARY KEY(issue,actor));
              CREATE TABLE IF NOT EXISTS initialized(id INTEGER PRIMARY KEY);""")
            db.execute(
                "CREATE TABLE IF NOT EXISTS station(id INTEGER PRIMARY KEY CHECK(id=1),station_key TEXT)"
            )
            db.execute("INSERT OR IGNORE INTO station VALUES(1,?)", (uuid.uuid4().hex,))
            if args.demo and not db.execute("SELECT 1 FROM initialized").fetchone():
                db.execute("INSERT INTO initialized VALUES(1)")
                for cat, title, locality, lat, lon, state in [
                    (
                        "Water",
                        "Leaking public tap",
                        "Market lane",
                        16.434,
                        81.698,
                        "Open",
                    ),
                    (
                        "Lighting",
                        "Streetlamp at the bus stop",
                        "Bus stand",
                        16.437,
                        81.701,
                        "In progress",
                    ),
                    (
                        "Road",
                        "Pothole near the junction",
                        "College road",
                        16.432,
                        81.704,
                        "Resolved",
                    ),
                ]:
                    num = self.report(
                        db,
                        "resident-a",
                        dict(
                            client=str(uuid.uuid4()),
                            category=cat,
                            title=title,
                            locality=locality,
                            lat=lat,
                            lon=lon,
                        ),
                    )["id"]
                    for step in ("Open", "In progress", "Resolved"):
                        self.transition(db, num, step, "Synthetic demonstration.")
                        if step == state:
                            break

    def report(self, db, actor, b):
        key = str(uuid.UUID(b["client"]))
        lat, lon = coords(b)
        cat = choice(b["category"], CATEGORIES)
        title = text(b["title"], "Issue", 180)
        locality = text(b["locality"], "Locality", 80)
        picture = photo(b.get("photo"))
        digest = hashlib.sha256(
            json.dumps(
                [
                    actor,
                    cat,
                    title,
                    locality,
                    lat,
                    lon,
                    hashlib.sha256(picture or b"").hexdigest(),
                ]
            ).encode()
        ).hexdigest()
        old = db.execute(
            "SELECT id,bodyhash FROM issue WHERE client=?", (key,)
        ).fetchone()
        if old:
            if old["bodyhash"] != digest:
                raise ValueError("A queued report changed. Start a new report.")
            return {"id": old["id"], "replayed": True}
        num = db.execute(
            "INSERT INTO issue(client,bodyhash,owner,category,title,locality,lat,lon,status,photo,created) VALUES(?,?,?,?,?,?,?,?,'Pending',?,?)",
            (key, digest, actor, cat, title, locality, lat, lon, picture, timestamp()),
        ).lastrowid
        db.execute(
            "INSERT INTO history(issue,state,note,at) VALUES(?,'Pending','',?)",
            (num, timestamp()),
        )
        return {"id": num, "replayed": False}

    def transition(self, db, num, state, note):
        old = db.execute("SELECT status FROM issue WHERE id=?", (num,)).fetchone()
        if not old or state not in NEXT.get(old[0], ()):
            raise ValueError("Invalid status transition.")
        db.execute("UPDATE issue SET status=? WHERE id=?", (state, num))
        db.execute(
            "INSERT INTO history(issue,state,note,at) VALUES(?,?,?,?)",
            (num, state, note, timestamp()),
        )

    def action(self, actor, op, b):
        with database(self.path) as db:
            if op == "report":
                require(actor, "resident-a", "resident-b")
                return self.report(db, actor, b)
            if op == "transition":
                require(actor, "moderator")
                self.transition(
                    db,
                    int(b["id"]),
                    b["state"],
                    text(b.get("note", ""), "Public update", 180, False),
                )
                return {"ok": True}
            visible = (
                "(status NOT IN ('Pending','Rejected') OR owner=? OR ?='moderator')"
            )
            fields = "id,category,title,locality,lat,lon,status,created,photo IS NOT NULL AS has_photo,(SELECT count(*) FROM feedback f WHERE f.issue=issue.id) AS supporters"
            if op in ("state", "nearby", "export"):
                rows = [
                    dict(x)
                    for x in db.execute(
                        "SELECT "
                        + fields
                        + " FROM issue WHERE "
                        + visible
                        + " ORDER BY id DESC",
                        (actor, actor),
                    )
                ]
                if op == "nearby":
                    lat, lon = coords(b)
                    return {
                        "issues": [
                            r
                            for r in rows
                            if r["status"] in ("Open", "In progress")
                            and r["category"] == b["category"]
                            and distance(lat, lon, r["lat"], r["lon"]) <= 250
                        ]
                    }
                return {
                    "role": actor,
                    "station": db.execute(
                        "SELECT station_key FROM station WHERE id=1"
                    ).fetchone()[0],
                    "issues": rows,
                }
            num = int(b["id"])
            row = db.execute(
                "SELECT * FROM issue WHERE id=? AND " + visible, (num, actor, actor)
            ).fetchone()
            if not row:
                raise ValueError("Issue unavailable.")
            if op == "detail":
                return {
                    "history": [
                        dict(x)
                        for x in db.execute(
                            "SELECT state,note,at FROM history WHERE issue=? ORDER BY id",
                            (num,),
                        )
                    ],
                    "photo": base64.b64encode(row["photo"]).decode()
                    if row["photo"]
                    else None,
                    "next": NEXT.get(row["status"], ()),
                }
            if op == "support":
                require(actor, "resident-a", "resident-b")
                if row["status"] not in ("Open", "In progress"):
                    raise ValueError("Report must be open.")
                db.execute("INSERT OR IGNORE INTO feedback VALUES(?,?)", (num, actor))
                return {"ok": True}
            raise ValueError("Unknown operation.")


if __name__ == "__main__":
    serve(Civic, "ra1-civic")
