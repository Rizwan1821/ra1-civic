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
  const map = el("div", { class: "map" });
  const ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 520 240");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    t("Relative locations of visible reports", "నివేదికల సాపేక్ష స్థానాలు"),
  );
  const lats = rows.map((r) => r.lat),
    lons = rows.map((r) => r.lon);
  const south = Math.min(...lats),
    north = Math.max(...lats),
    west = Math.min(...lons),
    east = Math.max(...lons);
  for (const r of rows) {
    const x = 35 + (east === west ? 0.5 : (r.lon - west) / (east - west)) * 450,
      y =
        25 + (north === south ? 0.5 : (north - r.lat) / (north - south)) * 185;
    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
    dot.setAttribute("r", 13);
    dot.setAttribute("fill", r.id === focused ? "#a05d35" : "#475331");
    svg.append(dot);
    const label = document.createElementNS(ns, "text");
    label.setAttribute("x", x);
    label.setAttribute("y", y + 5);
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("fill", "white");
    label.textContent = r.id;
    svg.append(label);
    for (const part of [dot, label])
      part.addEventListener("click", () => attempt(() => detail(r)));
  }
  map.append(svg);
  return map;
}
async function detail(r) {
  focused = r.id;
  const d = await api("detail", { id: r.id });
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
  $("record").replaceChildren(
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
  const counts = {};
  for (const i of items) counts[i.locality] = (counts[i.locality] || 0) + 1;
  $("app").replaceChildren(
    el(
      "nav",
      {},
      button(t("తెలుగు", "English"), async () => {
        language = language === "en" ? "te" : "en";
        localStorage.setItem("civic-language", language);
        await load();
      }),
      button(t("Export reports", "నివేదికలను ఎగుమతి చేయండి"), () =>
        download("civic-reports.json", JSON.stringify(items, null, 2)),
      ),
    ),
    el(
      "div",
      { class: "grid" },
      el(
        "div",
        {},
        section(
          t("Area map", "ప్రాంత పటం"),
          mapBlock(items),
          empty(
            t(
              "North is up. Points show rounded coordinates; select a report below.",
              "ఉత్తరం పైవైపు. క్రింది నివేదికను ఎంచుకోండి.",
            ),
          ),
          items.map((i) =>
            el(
              "div",
              { class: "row" },
              button("#" + i.id + " " + i.title, () => detail(i)),
              el("small", {}, " " + show(i.category) + " · " + show(i.status)),
            ),
          ),
        ),
        section(
          t("Reports by locality", "ప్రాంతాల వారీగా నివేదికలు"),
          Object.entries(counts).map(([k, n]) => el("p", {}, k + " · " + n)),
        ),
      ),
      el(
        "div",
        {},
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
  if (items.length)
    await detail(items.find((i) => i.id === focused) || items[0]);
}
window.addEventListener("online", () => {
  if (role && role !== "moderator" && queued().length) attempt(sync);
});
attempt(load);
