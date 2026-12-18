// Supply Chain: pick a player (health system, GPO or distributor), face five situations drawn from that
// player's set, and choose a move. Margin is the score. Heat is a risk gauge: moves that burn goodwill fill it,
// a full gauge breaks a relationship and costs money, and red-line moves (legal or patient-safety) cost money at once.
// Content: data/players.json and data/bank_*.json, checked by scripts/check_game_bank.py.

const ROUNDS = 5;
const HEAT_MAX = 4;                                   // a full gauge breaks the relationship
const HEAT = { "-2": 3, "-1": 2, "0": 0, "1": 0, "2": -1 }; // heat added by a move's trust score
const OVERHEAT_COST = 4, REDLINE_COST = 6, RENEWAL_COST = 1; // money lost per event, and per point of heat left at the end
const REPO = "https://github.com/NakhG/supply-chain-game";
const PLAYBOOK = "https://nakhg.github.io/hospital-cards/#/playbook";

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) n.append(kid);
  return n;
};
const sign = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// The best move makes the most money without burning goodwill; ties go to the move that builds more. Same rule as the checker.
const best = (s) => s.options.reduce((b, o, i, a) => {
  if (o.trust < 0) return b;
  if (b < 0) return i;
  const x = a[b];
  return o.margin > x.margin || (o.margin === x.margin && o.trust > x.trust) ? i : b;
}, -1);

async function load() {
  const get = (f, empty = []) => fetch(`data/${f}`).then((r) => (r.ok ? r.json() : empty)).catch(() => empty);
  const players = await get("players.json", {});
  const banks = (await Promise.all(players.players.flatMap((p) => [get(`bank_${p.id}_a.json`), get(`bank_${p.id}_b.json`), get(`bank_${p.id}_c.json`), get(`y2032/bank_${p.id}.json`)]))).flat();
  return { ...players, banks, trends: await get("y2032/trends.json", {}), model: await get("model.json", { tables: [], cards: {} }), glossary: (await get("glossary.json")).map((g) => ({ ...g, rx: new RegExp(g.re, "i") })) };
}

// Five situations, each from a different play, in random order.
function deal(D, role, year) {
  const byPlay = {};
  for (const s of shuffle(D.banks.filter((s) => s.role === role && (s.year || 2027) === year))) (byPlay[s.play] ||= []).push(s);
  return shuffle(Object.keys(byPlay)).slice(0, ROUNDS).map((p) => byPlay[p][0]);
}

function status(st) {
  return el("div", { class: "g-status" },
    el("div", { class: "g-money" }, el("small", {}, "Margin"), sign(st.money)),
    el("div", { class: `g-heat${st.heat >= HEAT_MAX - 1 ? " hot" : ""}`, title: `Heat ${st.heat} of ${HEAT_MAX}` },
      el("small", {}, "Heat"), ...Array.from({ length: HEAT_MAX }, (_, k) => el("span", { class: `g-cell${k < st.heat ? " on" : ""}` }))),
    el("span", { class: "muted small" }, `Situation ${Math.min(st.i + 1, st.hand.length)} of ${st.hand.length}`));
}

function verdict(st) {
  const par = st.hand.reduce((a, s) => a + s.options[best(s)].margin, 0);
  if (st.redlines) return ["You crossed a line, and it cost more than it earned.", "Legal and patient-safety lines are not part of the negotiation. Everything else is."];
  if (st.overheats) return ["You ran too hot.", "Each hard move was defensible on its own. Together they broke a relationship you needed, and that cost more than the moves made."];
  if (st.money >= par) return ["You played it like a veteran.", "You took the margin that was there and kept the relationship working, which is the job."];
  if (st.burned === 0 && st.money < par - 2) return ["Nobody is upset, and you left margin on the table.", "Goodwill keeps the gauge cool, but it does not pay the bills. Look below for the harder moves that were safe to make."];
  return ["Solid, with margin left on the table.", "Look below at the situations where the best move differed from yours."];
}

const app = document.getElementById("app");
const D = await load();
const P = Object.fromEntries(D.players.map((p) => [p.id, p]));
const playOf = (role, id) => P[role].plays.find((x) => x.id === id);
let year = location.hash === "#2032" ? 2032 : 2027;
const openModel = location.hash === "#model";

let side = null;                                      // chosen on the landing page before Start
function pick() {
  const choose = (fn) => () => { const y = window.scrollY; fn(); pick(); window.scrollTo(0, y); };
  const sideName = side ? D.players.find((p) => p.id === side).name.replace(/ \(.*\)$/, "").toLowerCase() : null;
  app.replaceChildren(el("article", {},
    el("p", { class: "eyebrow" }, "Three players, one supply dollar"),
    el("h1", {}, "Keep more of the hospital supply dollar without breaking the relationship"),
    el("p", { class: "deck" }, "You run supply for a hospital, its purchasing group or its distributor. All three want more of the same supply dollar. Most of what you face comes down to a simple question, such as whether you paid what you agreed for what you used. Contracts, fees, rebates and Medicare's rules make the answer hard to see."),

    el("h2", { class: "g-step" }, el("span", {}, "1"), "Choose your side"),
    el("div", { class: "g-roles" }, ...D.players.map((p) =>
      el("button", { class: `g-role${side === p.id ? " on" : ""}`, "aria-pressed": side === p.id ? "true" : "false", onclick: () => { choose(() => { side = p.id; })(); const next = app.querySelectorAll(".g-step")[1]; if (next && next.getBoundingClientRect().top > innerHeight - 120) { next.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => { if (next.getBoundingClientRect().top > innerHeight - 120) next.scrollIntoView({ block: "start" }); }, 700); } } },
        el("h3", {}, p.name),
        el("p", { class: "g-eg" }, `For example, ${p.example}`),
        el("p", {}, p.what),
        el("p", { class: "g-goal" }, el("strong", {}, "Your goal: "), p.goal)))),

    el("h2", { class: "g-step" }, el("span", {}, "2"), "Choose a year"),
    el("div", { class: "g-years" }, ...[[2027, "Today's market"], [2032, "Five years on, if current trends hold"]].map(([y, sub]) =>
      el("button", { class: `g-year${y === year ? " on" : ""}`, "aria-pressed": y === year ? "true" : "false", onclick: choose(() => { year = y; history.replaceState(null, "", y === 2032 ? "#2032" : "#"); }) },
        el("strong", {}, String(y)), el("span", {}, sub)))),
    year === 2032 ? el("p", { class: "g-goal g-2032" }, el("strong", {}, "2032 edition. "), "Surgery and heart procedures keep leaving the hospital, Medicare bundles carry the implant risk, tariffs and nearshoring reshape supply, AI agents do much of the buying, and every implant is tracked. Each situation names the trend behind it. These are projections, not forecasts.") : null,

    el("h2", { class: "g-step" }, el("span", {}, "3"), "Play five situations"),
    el("ul", { class: "rules" },
      el("li", { class: "r-money" }, el("strong", {}, "Margin"), " is your score: each move adds up to 2 or takes up to 2."),
      el("li", { class: "r-heat" }, el("strong", {}, "Heat"), ` is goodwill you burn. Fill all ${HEAT_MAX} bars and the relationship breaks: margin −${OVERHEAT_COST}.`),
      el("li", { class: "r-red" }, el("strong", {}, "Red lines"), ` (illegal or unsafe moves) cost margin −${REDLINE_COST} at once.`)),
    el("details", { class: "g-more" }, el("summary", {}, "More on the rules"),
      el("p", {}, D.rules.money), el("p", {}, D.rules.heat, " ", D.rules.renewal), el("p", {}, D.rules.redline)),
    el("button", { class: "g-start", disabled: !side, onclick: () => side && start(side) }, side ? `Start as the ${sideName} in ${year} →` : "Choose a side to start"),

    el("p", { class: "muted small g-foot" }, "Situations are illustrative, written from practitioners' experience and reviewed for accuracy; the numbers in them are examples, not data. Companies named above are examples of each type, not characters in the game. ",
      el("a", { href: PLAYBOOK, target: "_blank", rel: "noopener" }, "The playbook behind the game →")),
    el("p", { class: "g-modelink" }, el("strong", {}, "Every play has a data trail. "), `One data model of ${D.model.tables.length} tables, built from the systems hospitals, GPOs and distributors already run, would have flagged each situation early. `,
      el("a", { href: "#model", onclick: (e) => { e.preventDefault(); model(); } }, "See the data model →")),
    el("p", { class: "muted small" }, "450 situations across 36 plays, each scored by one fixed rule and checked by a script. ",
      el("a", { href: REPO, target: "_blank", rel: "noopener" }, "See how it is built →"))));
}

const TBL = () => Object.fromEntries(D.model.tables.map((t) => [t.id, t]));
const toModel = (id) => (e) => { e.preventDefault(); model(id); };

const reportFig = (r) => el("figure", { class: "g-report" },
  el("figcaption", {}, r.title, el("span", {}, "illustrative")),
  el("div", { class: "g-scroll" }, el("table", {},
    el("thead", {}, el("tr", {}, ...r.cols.map((h) => el("th", {}, h)))),
    el("tbody", {}, ...r.rows.map((row, i) => el("tr", { class: i === 0 ? "hit" : "" }, ...row.map((v) => el("td", {}, v))))))));

// After each answer: what data would have shown this situation coming, and how early.
function dataCard(playId) {
  const c = D.model.cards[playId], r = c && c.report;
  if (!r) return null;
  return el("details", { class: "g-data" },
    el("summary", {}, "The report that would have caught this"),
    el("p", {}, r.lead),
    reportFig(r),
    el("p", { class: "muted small" }, el("strong", {}, "Built from: "), r.from, " ",
      el("a", { href: "#model", onclick: (e) => { e.preventDefault(); model(); } }, "The data model →")));
}

function tablesLine(st) {
  const used = new Set(st.log.flatMap(({ s }) => (D.model.cards[s.play] || {}).tables || []));
  if (!used.size) return null;
  return el("p", { class: "g-modelink" }, el("strong", {}, `Your five plays draw on ${used.size} of the model's ${D.model.tables.length} tables. `),
    "The same tables serve all three players, which is the point of building them once. ",
    el("a", { href: "#model", onclick: (e) => { e.preventDefault(); model(null, st); } }, "See the data model →"));
}

const EXAMPLES = [["system", "H6"], ["gpo", "G3"], ["distributor", "D2"]];
const JOINS = [
  ["Item to item.", "The hospital, distributor and maker each number the same product differently and sell it by the each, box or case. xref_item maps them through the GS1 device identifier and GUDID's packaging levels, so a box price is never compared with an each price."],
  ["Price on the day.", "Contract prices change by tier and date. dim_contract_price keeps every price with its effective dates, so an invoice is checked against the price in force when the order was placed."],
  ["Site to member.", "Chargebacks and fees hang on which site bought and whether it was on the GPO roster that day. dim_facility and the roster events carry each site's identifiers and membership dates."],
  ["Implant to invoice.", "Bill-only implants never pass through receiving. fct_case_supply links Epic's implant log to the invoice that paid for it by catalog number, lot or serial and surgery date."],
];

const WAVES = [
  ["Price check", "Did we pay the contract price?", ["fct_invoice_line", "dim_contract_price", "dim_contract", "xref_item", "dim_item", "dim_facility", "dim_supplier", "fct_po_line"]],
  ["Credits, fees and savings", "Did everyone get the money they were owed, and did the savings we signed for show up?", ["fct_credit_memo", "fct_rebate_accrual", "fct_savings_initiative", "fct_fee_trace", "fct_member_roster_event", "fct_chargeback"]],
  ["Shipping and recalls", "Did what we ordered arrive, and is any of it recalled?", ["fct_receipt", "fct_shipment_service", "fct_inventory", "fct_recall"]],
  ["Cases and cost", "What did each surgery use, and what does serving each customer cost?", ["fct_case_supply", "dim_surgeon", "dim_procedure", "fct_case_cost", "fct_cost_to_serve"]],
];
const METRICS = [
  ["Savings realized", "savings measured on invoices against each initiative's baseline, over the savings expected when it was approved; the gap splits into price drift, off-contract buying and volume change", "fct_savings_initiative, fct_invoice_line, dim_contract_price"],
  ["Price variance", "invoice price minus the contract price in force on the order date, times quantity, by supplier", "fct_invoice_line, dim_contract_price, xref_item"],
  ["On-contract spend", "share of spend on items with an active contract price for that site on that day", "fct_invoice_line, dim_contract_price, dim_facility"],
  ["Unclaimed credits", "rebates earned at the tier reached minus rebates paid, plus device credits due minus credits posted", "fct_rebate_accrual, fct_credit_memo, fct_case_supply"],
  ["Admin fee gap", "fees owed on members' purchases minus fees the maker reported", "fct_fee_trace, fct_invoice_line, dim_contract"],
  ["Chargeback rejection rate", "rejected claim dollars over claimed dollars, by reason", "fct_chargeback, dim_facility"],
  ["Implant cost against cap", "paid implant cost per case minus the committee's cap, by surgeon", "fct_case_supply, fct_invoice_line, dim_surgeon"],
  ["Fill rate", "lines shipped complete on the first shipment over lines ordered", "fct_shipment_service, fct_po_line"],
];
// The price-check core as a star: the invoice line in the middle, what it joins to around it.
function starSvg() {
  const NS = "http://www.w3.org/2000/svg", mk = (n, a, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t) e.textContent = t; return e; };
  const svg = mk("svg", { viewBox: "0 0 360 300", class: "g-star", role: "img", "aria-label": "Star diagram: the invoice line joined to contract price, item crosswalk, facility, supplier, order line and case supplies" });
  const C = [180, 150], N = [
    ["dim_contract_price", 80, 40, "contract + item + date"], ["xref_item", 280, 40, "item + unit"],
    ["dim_facility", 60, 150, "site + date"], ["dim_supplier", 300, 150, "supplier"],
    ["fct_po_line", 80, 260, "PO line"], ["fct_case_supply", 280, 260, "case + lot"]];
  for (const [, x, y, k] of N) { svg.append(mk("line", { x1: C[0], y1: C[1], x2: x, y2: y, class: "edge" }));
    svg.append(mk("text", { x: (C[0] + x) / 2, y: (C[1] + y) / 2 - 4, class: "k", "text-anchor": "middle" }, k)); }
  const box = (id, x, y, w) => { const f = id.startsWith("fct"); svg.append(mk("rect", { x: x - w / 2, y: y - 14, width: w, height: 28, rx: 4, class: f ? "fct" : "dim" }));
    svg.append(mk("text", { x, y: y + 4, "text-anchor": "middle", class: "n" }, id)); };
  for (const [id, x, y] of N) box(id, x, y, 118);
  box("fct_invoice_line", C[0], C[1], 112);
  return svg;
}

// One data model behind every play: the tables, and which plays use which.
function model(focus = null, back = null) {
  const T = D.model.tables, cards = D.model.cards;
  const head = el("tr", {}, el("th", {}, "Play"), ...T.map((t) => el("th", { class: `rot${t.id === focus ? " on" : ""}`, title: t.name }, el("span", {}, t.id))));
  const rows = D.players.flatMap((p) => [el("tr", { class: "grp" }, el("th", { colspan: T.length + 1 }, p.name)),
    ...p.plays.map((pl) => { const c = cards[pl.id]; return el("tr", {}, el("th", { title: c ? c.watch : "" }, `${pl.id} ${pl.name}`),
      ...T.map((t) => el("td", { class: t.id === focus ? "on" : "" }, c && c.tables.includes(t.id) ? "●" : ""))); })]);
  const tableRow = (t) => el("tr", { id: `t-${t.id}`, class: t.id === focus ? "on" : "" },
    el("td", {}, el("code", {}, t.id), el("br"), el("span", { class: "muted small" }, t.name)), el("td", {}, t.grain, t.dated ? el("span", { class: "muted small" }, " · dated versions") : ""), el("td", {}, el("code", {}, t.key.join(" + ")), t.joins.length ? el("span", { class: "muted small" }, el("br"), "joins on ", t.joins.join(", ")) : ""), el("td", {}, t.source),
    el("td", {}, String(Object.values(cards).filter((c) => c.tables.includes(t.id)).length)));
  app.replaceChildren(el("article", {},
    el("p", { class: "eyebrow" }, "The analytics behind the game"),
    el("h1", {}, "Simple questions, records that don't line up"),
    el("p", { class: "deck" }, `Most situations in the game come down to a plain question: did we pay the price we agreed, for what we actually used, and did everyone get credited? The answer already sits in systems hospitals, GPOs and distributors run. It is hard to get because each system names items, sites and prices its own way. This is the data model that joins them: ${T.length} tables, shared by all three players.`),
    el("p", { class: "muted small" }, "It is a design. The data sits in private systems, so the tables are specified here, not built. The public half, built and tested, is on Hospital Supply Spending."),
    el("h2", {}, "Three examples, one per player"),
    ...EXAMPLES.map(([pid, playId]) => { const c = cards[playId], p = D.players.find((x) => x.id === pid), pl = p.plays.find((x) => x.id === playId);
      return el("section", { class: "g-ex" },
        el("p", { class: "eyebrow" }, `${p.name} · ${pl.name}`),
        el("p", { class: "g-ex-lead" }, c.report.lead),
        reportFig(c.report),
        el("p", { class: "small" }, el("strong", {}, "What makes it hard: "), c.catch),
        el("p", { class: "small" }, el("strong", {}, "How it's built: "), c.build),
        el("p", { class: "g-chips" }, ...c.tables.map((id) => el("a", { href: `#t-${id}`, onclick: toModel(id) }, el("code", {}, id))))); }),
    el("h2", {}, "Four joins do most of the work"),
    el("ul", { class: "g-joins" }, ...JOINS.map(([h, t]) => el("li", {}, el("strong", {}, h), " ", t))),
    el("p", { class: "muted small" }, "Table and message names come from public documentation: Epic's EHI export specification, Oracle's PeopleSoft documentation, X12 and HIDA guidance, NLM's AccessGUDID and FDA. Anything not publicly documented is described generically. The sample reports are illustrative. The public half of this, a tested pipeline from CMS files to every number on a site, is ",
      el("a", { href: "https://nakhg.github.io/hospital-cards/#/build", target: "_blank", rel: "noopener" }, "Hospital Supply Spending's build page"), "."),
    el("h2", {}, "Build it in four steps"),
    el("p", {}, "Each step answers one more plain question. The invoice line, contract price, site and item crosswalk show up in 17 to 23 of the 36 plays, so they come first."),
    starSvg(),
    el("p", { class: "muted small" }, "Step 1 as a star: the invoice line in the middle, each line labelled with the key it joins on. Plain boxes describe things; tinted boxes record what happened."),
    el("ol", { class: "g-waves" }, ...(() => { const have = new Set(); return WAVES.map(([name, q, ids]) => { ids.forEach((i) => have.add(i));
      const n = Object.values(cards).filter((c) => c.tables.every((t) => have.has(t))).length;
      return el("li", {}, el("strong", {}, `${name}. `), q, el("br"), el("span", { class: "muted small" }, `Adds ${ids.length} tables. Plays fully answerable: ${n} of 36. `),
        el("span", { class: "g-chips" }, ...ids.map((id) => el("a", { href: `#t-${id}`, onclick: toModel(id) }, el("code", {}, id))))); }); })()),
    el("h2", {}, "Metrics on top"),
    el("p", {}, "Reports read from a short list of metrics, each defined once with its unit, range and caveats, so every team and any AI assistant computes them the same way. Hospital Supply Spending does this for its public numbers on its ",
      el("a", { href: "https://nakhg.github.io/hospital-cards/#/build", target: "_blank", rel: "noopener" }, "build page"), "."),
    el("ul", { class: "g-joins" }, ...METRICS.map(([n, def, t]) => el("li", {}, el("strong", {}, `${n}: `), def, ". ", el("span", { class: "muted small" }, t)))),
    el("details", { class: "g-more" }, el("summary", {}, "Which plays use which tables"),
      el("div", { class: "g-scroll" }, el("table", { class: "g-grid" }, el("thead", {}, head), el("tbody", {}, ...rows)))),
    el("h2", {}, "The tables"),
    el("div", { class: "g-scroll" }, el("table", { class: "g-tables" },
      el("thead", {}, el("tr", {}, el("th", {}, "Table"), el("th", {}, "One row per"), el("th", {}, "Key"), el("th", {}, "Built from"), el("th", {}, "Plays"))),
      el("tbody", {}, el("tr", { class: "grp" }, el("th", { colspan: 5 }, "Dimensions: what things are")), ...T.filter((t) => t.kind === "dim").map(tableRow),
        el("tr", { class: "grp" }, el("th", { colspan: 5 }, "Facts: what happened")), ...T.filter((t) => t.kind === "fct").map(tableRow)))),
    el("div", { class: "g-again" },
      back ? el("button", { class: "g-next", onclick: () => end({ ...back, money: back.money + back.heat * RENEWAL_COST }) }, "← Back to your score") : null,
      el("button", { class: back ? "g-next alt" : "g-next", onclick: () => { history.replaceState(null, "", "#"); pick(); } }, "Play the game"))));
  history.replaceState(null, "", "#model");
  if (focus) document.getElementById(`t-${focus}`)?.scrollIntoView({ block: "center" }); else window.scrollTo(0, 0);
}

function start(role) {
  play({ role, year, hand: deal(D, role, year), i: 0, money: 0, heat: 0, burned: 0, overheats: 0, redlines: 0, log: [] });
  window.scrollTo(0, 0);
}

// Glossary terms get a small superscript "i" right after the word; tapping it opens the definition.
let pop = null, popFor = null;
const closePop = () => { pop?.remove(); pop = popFor = null; };
document.addEventListener("click", (e) => { if (pop && !pop.contains(e.target) && !e.target.closest(".g-i")) closePop(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePop(); });
window.addEventListener("resize", closePop);
function openPop(btn, g) {
  if (popFor === btn) return closePop();
  closePop();
  pop = el("div", { class: "g-pop", role: "tooltip" }, el("strong", {}, g.term), ": ", g.def, ".");
  document.body.append(pop); popFor = btn;
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.top = `${r.bottom + window.scrollY + 6}px`;
  pop.style.left = `${Math.max(8, Math.min(r.left + window.scrollX - 12, window.scrollX + document.documentElement.clientWidth - w - 8))}px`;
}
// Split text at the first mention of each glossary term not already marked on this card.
function annotate(text, used, inButton) {
  const hits = [];
  for (const g of D.glossary) {
    if (used.has(g.term)) continue;
    const m = g.rx.exec(text);
    if (!m) continue;
    let end = m.index + m[0].length;
    while (end < text.length && /[\w'’-]/.test(text[end])) end++;
    hits.push({ start: m.index, end, g });
  }
  hits.sort((a, b) => a.start - b.start);
  const out = []; let at = 0;
  for (const h of hits) {
    if (h.start < at) continue;
    used.add(h.g.term);
    out.push(text.slice(at, h.end));
    const open = (e) => { e.preventDefault(); e.stopPropagation(); openPop(e.currentTarget, h.g); };
    out.push(inButton
      ? el("span", { class: "g-i", role: "button", tabindex: "0", "aria-label": `What is ${h.g.term}?`, onclick: open, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") open(e); } }, "i")
      : el("button", { class: "g-i", type: "button", "aria-label": `What is ${h.g.term}?`, onclick: open }, "i"));
    at = h.end;
  }
  out.push(text.slice(at));
  return out;
}

function play(st) {
  closePop();
  const s = st.hand[st.i], order = shuffle(s.options.map((_, i) => i)), b = best(s);
  const used = new Set();
  const card = el("section", { class: "panel g-sit" },
    el("p", { class: "eyebrow" }, `${P[st.role].name} · ${playOf(st.role, s.play).name}`),
    el("h2", {}, s.title), el("p", {}, ...annotate(s.situation, used, false)),
    el("div", { class: "g-opts" }, ...order.map((i) => el("button", { class: "g-opt", onclick: () => choose(i) }, ...annotate(s.options[i].text, used, true)))));

  const choose = (i) => {
    closePop();
    const o = s.options[i], pl = playOf(st.role, s.play), isBest = i === b;
    const dh = o.redline ? 0 : HEAT[String(o.trust)];
    let event = null;
    st.money += o.margin;
    if (o.trust < 0) st.burned++;
    if (o.redline) {
      st.money -= REDLINE_COST; st.redlines++;
      event = el("div", { class: "g-event" }, el("strong", {}, `Red line, margin −${REDLINE_COST}. `), D.redline_event);
    } else {
      st.heat = Math.max(0, st.heat + dh);
      if (st.heat >= HEAT_MAX) {
        st.money -= OVERHEAT_COST; st.overheats++; st.heat = 0;
        event = el("div", { class: "g-event" }, el("strong", {}, `Overheated, margin −${OVERHEAT_COST}. `), P[st.role].overheat);
      }
    }
    st.log.push({ s, i, b, event: !!event });
    card.querySelectorAll(".g-opt").forEach((btn, k) => { btn.disabled = true; const idx = order[k]; btn.classList.toggle("chosen", idx === i); btn.classList.toggle("best", idx === b); if (idx === b || idx === i) btn.prepend(el("span", { class: "g-tag" }, idx === b ? (idx === i ? "Your move · best" : "Best move") : "Your move")); });
    const last = st.i + 1 >= st.hand.length;
    card.append(el("div", { class: `g-result${isBest ? " good" : ""}` },
      el("p", {}, el("strong", {}, `${isBest ? "Best move." : "Your move."} Margin ${sign(o.margin)}, heat ${o.redline ? "n/a" : sign(dh)}${dh > 0 ? " (goodwill burned)" : dh < 0 ? " (goodwill built)" : ""}. `), o.why),
      isBest ? null : el("p", {}, el("strong", {}, `Best move: ${s.options[b].text} `), s.options[b].why),
      s.kind === "close" && s.flip ? el("p", { class: "g-flip" }, el("strong", {}, "Close call. "), "What would change the answer: ", s.flip) : null,
      s.kind === "easy" ? el("p", { class: "g-flip easy" }, el("strong", {}, "Easy money. "), s.miss || "The fix is known. Most organizations still miss it.") : null,
      el("p", { class: "muted small" }, el("strong", {}, `The play: ${pl.name}. `), pl.summary),
      dataCard(s.play),
      s.trend && D.trends[s.trend] ? el("p", { class: "muted small" }, el("strong", {}, "The 2032 trend: "), D.trends[s.trend], ".") : null,
      event,
      el("button", { class: "g-next", onclick: () => { st.i++; last ? end(st) : play(st); window.scrollTo(0, 0); } }, last ? "See how you did →" : "Next situation →")));
    app.querySelector(".g-status").replaceWith(status(st));
    card.querySelector(".g-result").scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  app.replaceChildren(el("article", {},
    el("p", { class: "eyebrow" }, `Playing as ${P[st.role].name} · ${st.year}`),
    el("p", { class: "g-goal" }, el("strong", {}, "Goal: "), P[st.role].goal),
    status(st), card));
}

function end(st) {
  const renewal = st.heat * RENEWAL_COST;
  st.money -= renewal;
  const [head, sub] = verdict(st);
  const par = st.hand.reduce((a, s) => a + s.options[best(s)].margin, 0), found = st.log.filter((x) => x.i === x.b).length;
  const shareText = `Supply Chain ${st.year}, ${P[st.role].name}: margin ${sign(st.money)} of a possible ${sign(par)}, ${found}/${st.hand.length} best moves. ${location.origin}${location.pathname}`;
  app.replaceChildren(el("article", {},
    el("p", { class: "eyebrow" }, `${P[st.role].name} · ${st.year} · final score`),
    el("h1", {}, head), el("p", { class: "deck" }, sub),
    status({ ...st, i: st.hand.length - 1 }),
    el("p", { class: "g-par" }, `Your margin: ${sign(st.money)}. Best possible on this hand: ${sign(par)}. Best moves found: ${found} of ${st.hand.length}.`),
    renewal ? el("p", { class: "muted small" }, `Heat left on the gauge came due at renewal: margin −${renewal}.`) : null,
    el("ol", { class: "g-log" }, ...st.log.map(({ s, i, b }) => {
      const pl = playOf(st.role, s.play);
      return el("li", {}, el("strong", {}, `${s.title}. `), i === b ? "You found the best move. " : `Best move: ${s.options[b].text} `,
        el("span", { class: "muted" }, `The play: ${pl.name}. ${pl.summary}`));
    })),
    tablesLine(st),
    el("div", { class: "g-again" },
      el("button", { class: "g-next", onclick: () => start(st.role) }, "Play again with new situations"),
      el("button", { class: "g-next alt", onclick: pick }, "Switch player or year"),
      el("button", { class: "g-next alt", onclick: (e) => share(e.currentTarget, shareText) }, "Share your score")),
    el("p", { class: "muted small" }, el("a", { href: PLAYBOOK, target: "_blank", rel: "noopener" }, "Read the playbook behind the game →"))));
}

async function share(btn, text) {
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); btn.textContent = "Copied to clipboard"; }
  } catch { /* the reader closed the share sheet */ }
}

openModel ? model() : pick();
