// Zwei kleine Diagramme (Kurve, Säulen) als SVG, mit Antippen für den genauen Wert und Tabelle darunter.
const NS = 'http://www.w3.org/2000/svg';
const s = (name, attr = {}, text) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
};
const el = (name, klasse, text) => { const e = document.createElement(name); if (klasse) e.className = klasse; if (text != null) e.textContent = text; return e; };

const B = 340, H = 170, LINKS = 40, RECHTS = 10, OBEN = 14, UNTEN = 24;
const PB = B - LINKS - RECHTS, PH = H - OBEN - UNTEN;

function tabelle(kopf, zeilen) {
  const d = el('details', 'tabelle');
  d.append(el('summary', '', 'Als Tabelle'));
  const t = el('table');
  const k = el('tr');
  kopf.forEach((x) => k.append(el('th', '', x)));
  t.append(k);
  for (const z of zeilen) { const r = el('tr'); z.forEach((x) => r.append(el('td', '', x))); t.append(r); }
  d.append(t);
  return d;
}

function rahmen(beschreibung) {
  const halter = el('div', 'diagramm');
  const wert = el('div', 'diagramm-wert');
  wert.setAttribute('aria-live', 'polite');
  const svg = s('svg', { viewBox: `0 0 ${B} ${H}`, role: 'img', 'aria-label': beschreibung });
  halter.append(wert, svg);
  return { halter, wert, svg };
}

function raster(svg, max, schritte, einheit) {
  for (let i = 0; i <= schritte; i++) {
    const v = (max / schritte) * i, y = OBEN + PH - (v / max) * PH;
    svg.append(s('line', { x1: LINKS, x2: B - RECHTS, y1: y, y2: y, class: i ? 'raster' : 'grundlinie' }));
    svg.append(s('text', { x: LINKS - 6, y: y + 3.5, class: 'achse', 'text-anchor': 'end' }, `${v}${i === schritte ? einheit : ''}`));
  }
}

/** punkte: [{x, y, text}], marken: [{x, text}], luecke: ab so viel Abstand wird die Linie unterbrochen */
export function kurve({ punkte, von, bis, marken, max, einheit, luecke, beschreibung, kopf, zeile, ruhe }) {
  const { halter, wert, svg } = rahmen(beschreibung);
  raster(svg, max, 4, einheit);
  const X = (x) => LINKS + ((x - von) / (bis - von)) * PB;
  const Y = (y) => OBEN + PH - (y / max) * PH;
  for (const m of marken) {
    svg.append(s('line', { x1: X(m.x), x2: X(m.x), y1: OBEN, y2: OBEN + PH, class: 'raster' }));
    if (X(m.x) < B - 40) svg.append(s('text', { x: X(m.x) + 4, y: H - 7, class: 'achse' }, m.text));
  }
  let pfad = '', vorher = null;
  for (const p of punkte) {
    pfad += `${!vorher || p.x - vorher.x > luecke ? 'M' : 'L'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`;
    vorher = p;
  }
  svg.append(s('path', { d: pfad, class: 'linie' }));
  const letzter = punkte.at(-1);
  const strich = s('line', { y1: OBEN, y2: OBEN + PH, class: 'zeiger', visibility: 'hidden' });
  const punkt = s('circle', { r: 4.5, class: 'punkt', cx: X(letzter.x), cy: Y(letzter.y) });
  svg.append(strich, punkt);
  const zurueck = () => { strich.setAttribute('visibility', 'hidden'); punkt.setAttribute('cx', X(letzter.x)); punkt.setAttribute('cy', Y(letzter.y)); wert.textContent = ruhe; };
  zurueck();
  const zeige = (ev) => {
    const r = svg.getBoundingClientRect();
    const x = von + ((((ev.clientX - r.left) / r.width) * B - LINKS) / PB) * (bis - von);
    const p = punkte.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    strich.setAttribute('x1', X(p.x)); strich.setAttribute('x2', X(p.x)); strich.setAttribute('visibility', 'visible');
    punkt.setAttribute('cx', X(p.x)); punkt.setAttribute('cy', Y(p.y));
    wert.textContent = p.text;
  };
  svg.addEventListener('pointerdown', zeige);
  svg.addEventListener('pointermove', zeige);
  svg.addEventListener('pointerleave', zurueck);
  halter.append(tabelle(kopf, punkte.slice().reverse().map(zeile)));
  return halter;
}

/** werte: [{name, wert, text}] – wert null = keine Angabe */
export function saeulen({ werte, einheit, beschreibung, kopf, ruhe, kurz }) {
  const { halter, wert, svg } = rahmen(beschreibung);
  const groesster = Math.max(1, ...werte.map((w) => w.wert ?? 0));
  const schritt = [1, 2, 5, 10, 15, 30, 45, 60, 90, 120, 180, 240].find((x) => x * 4 >= groesster) ?? Math.ceil(groesster / 4);
  const max = schritt * 4;
  raster(svg, max, 4, einheit);
  const feld = PB / werte.length, breite = Math.min(24, feld - 8);
  const hoechste = werte.reduce((a, b) => ((b.wert ?? -1) > (a.wert ?? -1) ? b : a));
  wert.textContent = ruhe;
  werte.forEach((w, i) => {
    const mitte = LINKS + feld * (i + 0.5), h = ((w.wert ?? 0) / max) * PH, y = OBEN + PH - h, x = mitte - breite / 2, r = Math.min(4, h);
    const g = s('g', { class: 'saeule' });
    if (h > 0) g.append(s('path', { class: 'balken', d: `M${x} ${OBEN + PH}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + breite - r}Q${x + breite} ${y} ${x + breite} ${y + r}V${OBEN + PH}Z` }));
    if (w.wert && (w === hoechste || i === werte.length - 1)) svg.append(s('text', { x: mitte, y: y - 4, class: 'zahl', 'text-anchor': 'middle' }, kurz(w.wert)));
    svg.append(s('text', { x: mitte, y: H - 7, class: 'achse', 'text-anchor': 'middle' }, w.name));
    g.append(s('rect', { x: LINKS + feld * i, y: OBEN, width: feld, height: PH + UNTEN, fill: 'transparent' }));
    const zeige = () => { svg.querySelectorAll('.saeule').forEach((q) => q.classList.toggle('blass', q !== g)); wert.textContent = w.text; };
    g.addEventListener('pointerenter', zeige);
    g.addEventListener('pointerdown', zeige);
    svg.append(g);
  });
  svg.addEventListener('pointerleave', () => { svg.querySelectorAll('.saeule').forEach((q) => q.classList.remove('blass')); wert.textContent = ruhe; });
  halter.append(tabelle(kopf, werte.slice().reverse().map((w) => [w.lang ?? w.name, w.wert == null ? 'keine Angabe' : w.text.replace(/^[^:]*: /, '')])));
  return halter;
}
