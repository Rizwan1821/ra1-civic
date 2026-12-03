import {
  $,
  el,
  api,
  form,
  field,
  input,
  select,
  encode,
  button,
  section,
  empty,
  notify,
  attempt,
  download,
} from "./client.js";
let language = localStorage.getItem("civic-language") || "en",
  role = "",
  station = "",
  items = [],
  focused = 0;
let detailRequest = 0;
let categoryFilter = "";
const t = (en, te) => (language === "te" ? te : en);
const categories = {
  Road: "రోడ్డు",
  Water: "నీరు",
  Lighting: "వీధి దీపాలు",
  Waste: "వ్యర్థాలు",
};
const states = {
  Pending: "సమీక్షలో",
  Open: "నమోదైంది",
  "In progress": "పని జరుగుతోంది",
  Resolved: "పరిష్కరించబడింది",
  Rejected: "తిరస్కరించబడింది",
};
const show = (word) => t(word, categories[word] || states[word] || word);
const queueKey = () => "civic-outbox-" + station + "-" + role;
const queued = () => JSON.parse(localStorage.getItem(queueKey()) || "[]");
function keep(list) {
  localStorage.setItem(queueKey(), JSON.stringify(list));
}
async function sync() {
  let list = queued();
  while (list.length) {
    await api("report", list[0]);
    list = list.slice(1);
    keep(list);
  }
  await load();
  notify(t("Outbox sent.", "నివేదికలు పంపబడ్డాయి."));
}
function mapBlock(rows) {
  const map = el("div", { class: "map", role: "group",
    "aria-label": t("Relative locations of visible reports", "నివేదికల సాపేక్ష స్థానాలు") });
  if (!rows.length) {
    map.append(empty(t("No matching reports.", "సరిపోలే నివేదికలు లేవు.")));
    return map;
  }
  const lats = rows.map((r) => r.lat);
  const lons = rows.map((r) => r.lon);
  const south = Math.min(...lats), north = Math.max(...lats);
  const west = Math.min(...lons), east = Math.max(...lons);
  for (const r of rows) {
    const x = 9 + (east === west ? 0.5 : (r.lon - west) / (east - west)) * 82;
    const y = 11 + (north === south ? 0.5 : (north - r.lat) / (north - south)) * 78;
    const pin = button(String(r.id), () => detail(r), "map-pin");
    pin.setAttribute("aria-label", "#" + r.id + " " + r.title);
    pin.dataset.report = r.id;
    pin.style.left = x + "%";
    pin.style.top = y + "%";
    map.append(pin);
  }
  return map;
}
async function detail(r) {
  const request = ++detailRequest;
  const record = $("record");
  const d = await api("detail", { id: r.id });
  if (request !== detailRequest || !record?.isConnected) return;
  focused = r.id;
  document.querySelectorAll("[data-report]").forEach((control) =>
    control.setAttribute("aria-pressed", String(control.dataset.report === String(r.id))));
  const editor =
    role === "moderator" && d.next.length
      ? form(
          t("Update status", "స్థితి మార్చండి"),
          [
            field(
              t("Next state", "తదుపరి స్థితి"),
              select(
                "state",
                d.next.map((x) => [x, show(x)]),
              ),
            ),
            field(t("Public note", "గమనిక"), input("note")),
          ],
          async (b) => {
            await api("transition", { id: r.id, ...b });
            await load();
          },
        )
      : null;
  record.replaceChildren(
    section(
      "#" + r.id + " · " + r.title,
      el("span", { class: "tag" }, show(r.status)),
      el("p", {}, r.locality + " · " + r.lat + ", " + r.lon),
      d.photo
        ? el("img", {
            src: "data:image/jpeg;base64," + d.photo,
            alt: t("Submitted issue photograph", "నివేదిక ఫోటో"),
          })
        : null,
      d.history.map((h) =>
        el("p", { class: "row" }, show(h.state), h.note ? " · " + h.note : ""),
      ),
      el(
        "p",
        {},
        t("Community confirmations: ", "స్థానిక నిర్ధారణలు: ") + r.supporters,
      ),
      role !== "moderator" && ["Open", "In progress"].includes(r.status)
        ? button(t("I see this too", "నేనూ గమనించాను"), async () => {
            await api("support", { id: r.id });
            await load();
          })
        : null,
      editor,
    ),
  );
}
async function load() {
  const r = await api("state");
  role = r.role;
  station = r.station;
  items = r.issues;
  $("role").textContent = role;
  document.documentElement.lang = language;
  document.querySelector("h1").textContent = t(
    "Local issue map",
    "స్థానిక సమస్యల పటం",
  );
  const near = el("div", {});
  const controls = [
    field(
      t("Issue", "సమస్య"),
      input("title", "text", { required: true, maxlength: 180 }),
    ),
    field(
      t("Locality", "ప్రాంతం"),
      input("locality", "text", { required: true }),
    ),
    field(
      t("Category", "వర్గం"),
      select(
        "category",
        Object.keys(categories).map((k) => [k, show(k)]),
      ),
    ),
    field(
      t("Latitude", "అక్షాంశం"),
      input("lat", "number", { step: "any", required: true }),
    ),
    field(
      t("Longitude", "రేఖాంశం"),
      input("lon", "number", { step: "any", required: true }),
    ),
    field(
      t("Optional photo · 2 MB", "ఐచ్ఛిక ఫోటో · 2 MB"),
      input("photo", "file", { accept: "image/jpeg,image/png" }),
    ),
  ];
  const report = form(
    t("Queue and submit", "నమోదు చేసి పంపండి"),
    controls,
    async (b) => {
      const entry = {
        ...b,
        client: crypto.randomUUID(),
        photo: b.photo.size ? await encode(b.photo, 2000000) : "",
      };
      const list = queued();
      list.push(entry);
      keep(list);
      notify(t("Saved to the outbox on this device.", "ఈ పరికరంలో భద్రపరచబడింది."));
      await sync();
    },
  );
  const nearby = button(
    t("Check for reports within 250 m", "250 మీటర్లలో నివేదికలు చూడండి"),
    async () => {
      const b = Object.fromEntries(new FormData(report));
      const v = await api("nearby", {
        lat: b.lat,
        lon: b.lon,
        category: b.category,
      });
      near.replaceChildren(
        ...(v.issues.length
          ? v.issues.map((x) => button(x.title, () => detail(x)))
          : [empty(t("No nearby open reports.", "సమీపంలో నివేదికలు లేవు."))]),
      );
    },
  );
  const visible = items.filter((issue) => !categoryFilter || issue.category === categoryFilter);
  const counts = new Map();
  for (const issue of visible) counts.set(issue.locality, (counts.get(issue.locality) || 0) + 1);
  const filter = select("map-category", [["", t("All categories", "అన్ని వర్గాలు")],
    ...Object.keys(categories).map((key) => [key, show(key)])]);
  filter.value = categoryFilter;
  filter.addEventListener("change", () => {
    categoryFilter = filter.value;
    attempt(async () => {
      await load();
      document.querySelector('[name="map-category"]').focus();
    });
  });
  $("app").replaceChildren(
    el("nav", { "aria-label": t("Report tools", "నివేదిక సాధనాలు") },
      button(t("తెలుగు", "English"), async () => {
        language = language === "en" ? "te" : "en";
        localStorage.setItem("civic-language", language);
        await load();
      }),
      button(t("Export reports", "నివేదికలను ఎగుమతి చేయండి"), () =>
        download("civic-reports.json", JSON.stringify(items, null, 2)))),
    el("div", { class: "field-map" },
      el("div", { class: "map-stage" },
        el("div", { class: "map-controls" },
          field(t("Map category", "పటం వర్గం"), filter),
          el("span", { role: "status" }, String(visible.length) + " " + t("shown", "కనిపిస్తున్నాయి"))),
        mapBlock(visible),
        empty(t("North is up. Coordinates are rounded. Use a pin or the list to open a report.",
          "ఉత్తరం పైన ఉంది. సమస్యను తెరవడానికి పటంలో లేదా జాబితాలో ఎంచుకోండి.")),
        el("ul", { class: "map-list" }, visible.map((issue) => {
          const control = button("#" + issue.id + " " + issue.title, () => detail(issue));
          control.dataset.report = issue.id;
          return el("li", {}, control,
            el("small", {}, show(issue.category) + " · " + show(issue.status)));
        })),
        el("details", {}, el("summary", {}, t("Reports by locality", "ప్రాంతాల వారీగా నివేదికలు")),
          [...counts].map(([locality, count]) => el("p", {}, locality + " · " + count)))),
      el("aside", { class: "field-notes" },
        el("div", { id: "record" }),
        role !== "moderator"
          ? el(
              "details",
              { class: "panel" },
              el("summary", {}, t("Report a local issue", "సమస్యను నమోదు చేయండి")),
              report,
              nearby,
              near,
              button(
                t("Retry outbox", "మళ్లీ పంపండి") + " (" + queued().length + ")",
                sync,
              ),
              button(
                t("Clear unsent drafts", "పంపని ముసాయిదాలను తొలగించండి"),
                async () => {
                  if (
                    confirm(
                      t(
                        "Remove unsent reports from this browser?",
                        "పంపని నివేదికలను తొలగించాలా?",
                      ),
                    )
                  ) {
                    keep([]);
                    await load();
                  }
                },
              ),
            )
          : null,
      ),
    ),
  );
  if (visible.length) {
    await detail(visible.find((i) => i.id === focused) || visible[0]);
  } else {
    $("record").append(empty(t("Select a category with reports.", "నివేదికలు ఉన్న వర్గాన్ని ఎంచుకోండి.")));
  }
}
window.addEventListener("online", () => {
  if (role && role !== "moderator" && queued().length) attempt(sync);
});
attempt(load);
