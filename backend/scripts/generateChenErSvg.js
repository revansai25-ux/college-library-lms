const fs = require('fs');
const path = require('path');

// Canvas: 1920 x 1410 high-resolution landscape Chen ER Diagram
const W = 1920;
const H = 1410;

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const linesSvg = [];
const shapesSvg = [];
const labelsSvg = [];

function drawConnection(x1, y1, x2, y2, { total = false, card = '', cardT = 0.52 } = {}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 3.2;
  const ny = (dx / len) * 3.2;

  if (total) {
    linesSvg.push(
      `<line x1="${(x1 + nx).toFixed(1)}" y1="${(y1 + ny).toFixed(1)}" x2="${(x2 + nx).toFixed(1)}" y2="${(y2 + ny).toFixed(1)}" stroke="#334155" stroke-width="2" />`
    );
    linesSvg.push(
      `<line x1="${(x1 - nx).toFixed(1)}" y1="${(y1 - ny).toFixed(1)}" x2="${(x2 - nx).toFixed(1)}" y2="${(y2 - ny).toFixed(1)}" stroke="#334155" stroke-width="2" />`
    );
  } else {
    linesSvg.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#475569" stroke-width="1.8" />`
    );
  }

  if (card) {
    const cx = x1 + dx * cardT;
    const cy = y1 + dy * cardT;
    labelsSvg.push(
      `<rect x="${(cx - 16).toFixed(1)}" y="${(cy - 11).toFixed(1)}" width="32" height="20" rx="5" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />`
    );
    labelsSvg.push(
      `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">${esc(card)}</text>`
    );
  }
}

function drawEntity(x, y, name, { weak = false, w = 136, h = 48 } = {}) {
  const rx = x - w / 2;
  const ry = y - h / 2;
  shapesSvg.push(
    `<rect x="${rx}" y="${ry}" width="${w}" height="${h}" rx="3" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2.2" />`
  );
  if (weak) {
    shapesSvg.push(
      `<rect x="${rx + 5}" y="${ry + 5}" width="${w - 10}" height="${h - 10}" rx="2" fill="none" stroke="#1d4ed8" stroke-width="1.8" />`
    );
  }
  shapesSvg.push(
    `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="13.5" font-weight="800" fill="#1e3a8a">${esc(name)}</text>`
  );
}

function drawDiamond(x, y, name, { identifying = false, rx = 68, ry = 36 } = {}) {
  const pts = `${x},${y - ry} ${x + rx},${y} ${x},${y + ry} ${x - rx},${y}`;
  shapesSvg.push(
    `<polygon points="${pts}" fill="#fef3c7" stroke="#d97706" stroke-width="2" />`
  );
  if (identifying) {
    const irx = rx - 8;
    const iry = ry - 5;
    const ipts = `${x},${y - iry} ${x + irx},${y} ${x},${y + iry} ${x - irx},${y}`;
    shapesSvg.push(
      `<polygon points="${ipts}" fill="none" stroke="#b45309" stroke-width="1.7" />`
    );
  }
  const lines = name.split('\n');
  if (lines.length === 1) {
    shapesSvg.push(
      `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#78350f">${esc(name)}</text>`
    );
  } else {
    shapesSvg.push(
      `<text x="${x}" y="${y - 3}" text-anchor="middle" font-size="10.8" font-weight="700" fill="#78350f">${esc(lines[0])}</text>`
    );
    shapesSvg.push(
      `<text x="${x}" y="${y + 11}" text-anchor="middle" font-size="10.8" font-weight="700" fill="#78350f">${esc(lines[1])}</text>`
    );
  }
}

function drawAttr(ownerX, ownerY, ax, ay, label, { pk = false, partialKey = false, multi = false, derived = false, rx = 56, ry = 20 } = {}) {
  linesSvg.push(
    `<line x1="${ownerX}" y1="${ownerY}" x2="${ax}" y2="${ay}" stroke="#64748b" stroke-width="1.35" />`
  );

  let fill = '#f8fafc';
  let stroke = '#64748b';
  let dash = '';
  if (multi) {
    fill = '#fef9c3';
    stroke = '#ca8a04';
  } else if (derived) {
    fill = '#ecfdf5';
    stroke = '#059669';
    dash = 'stroke-dasharray="5,3"';
  } else if (pk || partialKey) {
    fill = '#eff6ff';
    stroke = '#2563eb';
  }

  shapesSvg.push(
    `<ellipse cx="${ax}" cy="${ay}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="1.6" ${dash} />`
  );
  if (multi) {
    shapesSvg.push(
      `<ellipse cx="${ax}" cy="${ay}" rx="${rx - 4.5}" ry="${ry - 4}" fill="none" stroke="${stroke}" stroke-width="1.3" />`
    );
  }

  const textW = label.length * 6.4;
  shapesSvg.push(
    `<text x="${ax}" y="${ay + 4}" text-anchor="middle" font-size="11.2" font-weight="${pk || partialKey ? '700' : '500'}" fill="#0f172a">${esc(label)}</text>`
  );

  if (pk) {
    shapesSvg.push(
      `<line x1="${(ax - textW / 2).toFixed(1)}" y1="${ay + 7.5}" x2="${(ax + textW / 2).toFixed(1)}" y2="${ay + 7.5}" stroke="#0f172a" stroke-width="1.5" />`
    );
  } else if (partialKey) {
    shapesSvg.push(
      `<line x1="${(ax - textW / 2).toFixed(1)}" y1="${ay + 7.5}" x2="${(ax + textW / 2).toFixed(1)}" y2="${ay + 7.5}" stroke="#0f172a" stroke-width="1.5" stroke-dasharray="4,3" />`
    );
  }
}

// ============================================================================
// ENTITY POSITIONS
// ============================================================================
const E = {
  SUPPLIER:     { x: 250,  y: 405 },
  PUBLISHER:    { x: 635,  y: 195 },
  CATEGORY:     { x: 1030, y: 195 },
  AUTHOR:       { x: 1380, y: 205 },
  BOOK:         { x: 850,  y: 405 },
  RESERVATION:  { x: 1550, y: 405 },
  BOOK_COPY:    { x: 850,  y: 690 },
  LIBRARIAN:    { x: 250,  y: 920 },
  LOAN:         { x: 850,  y: 920 },
  MEMBER:       { x: 1550, y: 920 },
  LOAN_RENEWAL: { x: 520,  y: 1210 },
  FINE:         { x: 1090, y: 1210 },
};

// RELATIONSHIP DIAMOND POSITIONS
const R = {
  SUPPLIES:       { x: 545,  y: 405, label: 'SUPPLIES' },
  PUBLISHES:      { x: 735,  y: 298, label: 'PUBLISHES' },
  CLASSIFIES:     { x: 945,  y: 298, label: 'CLASSIFIES' },
  WRITTEN_BY:     { x: 1165, y: 300, label: 'WRITTEN\nBY' },
  RESERVED_FOR:   { x: 1220, y: 405, label: 'RESERVED\nFOR' },
  HAS_COPY:       { x: 850,  y: 550, label: 'HAS\nCOPY' },
  PLACES:         { x: 1550, y: 660, label: 'PLACES' },
  CHECKED_OUT_IN: { x: 850,  y: 805, label: 'CHECKED\nOUT IN' },
  PROCESSES:      { x: 545,  y: 920, label: 'PROCESSES' },
  BORROWS:        { x: 1220, y: 920, label: 'BORROWS' },
  HAS_RENEWAL:    { x: 665,  y: 1070, label: 'HAS\nRENEWAL', identifying: true },
  INCURS:         { x: 985,  y: 1070, label: 'INCURS' },
};

// ============================================================================
// CONNECTIONS & CARDINALITIES
// ============================================================================
// SUPPLIER M --- N BOOK (SUPPLIES)
drawConnection(E.SUPPLIER.x, E.SUPPLIER.y, R.SUPPLIES.x, R.SUPPLIES.y, { card: 'M' });
drawConnection(R.SUPPLIES.x, R.SUPPLIES.y, E.BOOK.x, E.BOOK.y, { card: 'N' });

// PUBLISHER 1 --- N BOOK (total on BOOK)
drawConnection(E.PUBLISHER.x, E.PUBLISHER.y, R.PUBLISHES.x, R.PUBLISHES.y, { card: '1' });
drawConnection(R.PUBLISHES.x, R.PUBLISHES.y, E.BOOK.x, E.BOOK.y, { total: true, card: 'N' });

// CATEGORY 1 --- N BOOK (total on BOOK)
drawConnection(E.CATEGORY.x, E.CATEGORY.y, R.CLASSIFIES.x, R.CLASSIFIES.y, { card: '1' });
drawConnection(R.CLASSIFIES.x, R.CLASSIFIES.y, E.BOOK.x, E.BOOK.y, { total: true, card: 'N' });

// AUTHOR M --- N BOOK (total on BOOK)
drawConnection(E.AUTHOR.x, E.AUTHOR.y, R.WRITTEN_BY.x, R.WRITTEN_BY.y, { card: 'M' });
drawConnection(R.WRITTEN_BY.x, R.WRITTEN_BY.y, E.BOOK.x, E.BOOK.y, { total: true, card: 'N', cardT: 0.42 });

// BOOK 1 --- N RESERVATION (total on RESERVATION)
drawConnection(E.BOOK.x, E.BOOK.y, R.RESERVED_FOR.x, R.RESERVED_FOR.y, { card: '1' });
drawConnection(R.RESERVED_FOR.x, R.RESERVED_FOR.y, E.RESERVATION.x, E.RESERVATION.y, { total: true, card: 'N' });

// MEMBER 1 --- N RESERVATION (total on RESERVATION)
drawConnection(E.MEMBER.x, E.MEMBER.y, R.PLACES.x, R.PLACES.y, { card: '1' });
drawConnection(R.PLACES.x, R.PLACES.y, E.RESERVATION.x, E.RESERVATION.y, { total: true, card: 'N' });

// BOOK 1 --- N BOOK_COPY (total on BOOK_COPY)
drawConnection(E.BOOK.x, E.BOOK.y, R.HAS_COPY.x, R.HAS_COPY.y, { card: '1' });
drawConnection(R.HAS_COPY.x, R.HAS_COPY.y, E.BOOK_COPY.x, E.BOOK_COPY.y, { total: true, card: 'N' });

// BOOK_COPY 1 --- N LOAN (total on LOAN)
drawConnection(E.BOOK_COPY.x, E.BOOK_COPY.y, R.CHECKED_OUT_IN.x, R.CHECKED_OUT_IN.y, { card: '1' });
drawConnection(R.CHECKED_OUT_IN.x, R.CHECKED_OUT_IN.y, E.LOAN.x, E.LOAN.y, { total: true, card: 'N' });

// LIBRARIAN 1 --- N LOAN (total on LOAN)
drawConnection(E.LIBRARIAN.x, E.LIBRARIAN.y, R.PROCESSES.x, R.PROCESSES.y, { card: '1' });
drawConnection(R.PROCESSES.x, R.PROCESSES.y, E.LOAN.x, E.LOAN.y, { total: true, card: 'N' });

// MEMBER 1 --- N LOAN (total on LOAN)
drawConnection(E.MEMBER.x, E.MEMBER.y, R.BORROWS.x, R.BORROWS.y, { card: '1' });
drawConnection(R.BORROWS.x, R.BORROWS.y, E.LOAN.x, E.LOAN.y, { total: true, card: 'N' });

// LOAN 1 === 0..2 LOAN_RENEWAL (Identifying relationship, total on LOAN_RENEWAL)
drawConnection(E.LOAN.x, E.LOAN.y, R.HAS_RENEWAL.x, R.HAS_RENEWAL.y, { card: '1' });
drawConnection(R.HAS_RENEWAL.x, R.HAS_RENEWAL.y, E.LOAN_RENEWAL.x, E.LOAN_RENEWAL.y, { total: true, card: '0..2' });

// LOAN 1 --- 0..1 FINE (total on FINE)
drawConnection(E.LOAN.x, E.LOAN.y, R.INCURS.x, R.INCURS.y, { card: '1' });
drawConnection(R.INCURS.x, R.INCURS.y, E.FINE.x, E.FINE.y, { total: true, card: '0..1' });

// ============================================================================
// ATTRIBUTES
// ============================================================================
// SUPPLIER
drawAttr(E.SUPPLIER.x, E.SUPPLIER.y, 105, 320, 'Supplier_ID', { pk: true, rx: 58 });
drawAttr(E.SUPPLIER.x, E.SUPPLIER.y, 245, 300, 'Name', { rx: 46 });
drawAttr(E.SUPPLIER.x, E.SUPPLIER.y, 375, 320, 'Contact_No', { rx: 56 });
drawAttr(E.SUPPLIER.x, E.SUPPLIER.y, 105, 485, 'Email', { rx: 46 });
drawAttr(E.SUPPLIER.x, E.SUPPLIER.y, 255, 503, 'Address', { rx: 50 });

// SUPPLIES relationship attributes
drawAttr(R.SUPPLIES.x, R.SUPPLIES.y, 445, 500, 'Supply_Date', { partialKey: true, rx: 58 });
drawAttr(R.SUPPLIES.x, R.SUPPLIES.y, 540, 528, 'Unit_Cost', { rx: 50 });
drawAttr(R.SUPPLIES.x, R.SUPPLIES.y, 628, 500, 'Quantity', { rx: 48 });

// PUBLISHER
drawAttr(E.PUBLISHER.x, E.PUBLISHER.y, 485, 132, 'Publisher_ID', { pk: true, rx: 58 });
drawAttr(E.PUBLISHER.x, E.PUBLISHER.y, 630, 118, 'Name', { rx: 44 });
drawAttr(E.PUBLISHER.x, E.PUBLISHER.y, 760, 132, 'Address', { rx: 48 });

// CATEGORY
drawAttr(E.CATEGORY.x, E.CATEGORY.y, 950, 122, 'Category_ID', { pk: true, rx: 58 });
drawAttr(E.CATEGORY.x, E.CATEGORY.y, 1115, 122, 'Name', { rx: 44 });

// AUTHOR
drawAttr(E.AUTHOR.x, E.AUTHOR.y, 1315, 128, 'Author_ID', { pk: true, rx: 54 });
drawAttr(E.AUTHOR.x, E.AUTHOR.y, 1475, 136, 'Name', { rx: 44 });

// BOOK
drawAttr(E.BOOK.x, E.BOOK.y, 705, 455, 'ISBN', { pk: true, rx: 44 });
drawAttr(E.BOOK.x, E.BOOK.y, 755, 510, 'Title', { rx: 44 });
drawAttr(E.BOOK.x, E.BOOK.y, 922, 516, 'Edition', { rx: 46 });
drawAttr(E.BOOK.x, E.BOOK.y, 1032, 504, 'Pub_Year', { rx: 50 });
drawAttr(E.BOOK.x, E.BOOK.y, 1085, 452, 'Language', { rx: 50 });
drawAttr(E.BOOK.x, E.BOOK.y, 678, 352, 'Available_Copies', { derived: true, rx: 72 });

// RESERVATION
drawAttr(E.RESERVATION.x, E.RESERVATION.y, 1445, 310, 'Reservation_ID', { pk: true, rx: 66 });
drawAttr(E.RESERVATION.x, E.RESERVATION.y, 1615, 310, 'Reservation_Date', { rx: 72 });
drawAttr(E.RESERVATION.x, E.RESERVATION.y, 1735, 405, 'Status', { rx: 46 });

// BOOK_COPY
drawAttr(E.BOOK_COPY.x, E.BOOK_COPY.y, 685, 650, 'Copy_ID', { pk: true, rx: 50 });
drawAttr(E.BOOK_COPY.x, E.BOOK_COPY.y, 680, 720, 'Copy_Number', { rx: 62 });
drawAttr(E.BOOK_COPY.x, E.BOOK_COPY.y, 1025, 650, 'Shelf_Location', { rx: 64 });
drawAttr(E.BOOK_COPY.x, E.BOOK_COPY.y, 1020, 720, 'Condition', { rx: 52 });

// LIBRARIAN
drawAttr(E.LIBRARIAN.x, E.LIBRARIAN.y, 105, 845, 'Librarian_ID', { pk: true, rx: 58 });
drawAttr(E.LIBRARIAN.x, E.LIBRARIAN.y, 250, 825, 'Name', { rx: 44 });
drawAttr(E.LIBRARIAN.x, E.LIBRARIAN.y, 105, 995, 'Email', { rx: 46 });
drawAttr(E.LIBRARIAN.x, E.LIBRARIAN.y, 255, 1015, 'Phone', { rx: 46 });

// LOAN
drawAttr(E.LOAN.x, E.LOAN.y, 705, 853, 'Loan_ID', { pk: true, rx: 48 });
drawAttr(E.LOAN.x, E.LOAN.y, 1000, 853, 'Issue_Date', { rx: 54 });
drawAttr(E.LOAN.x, E.LOAN.y, 705, 987, 'Due_Date', { rx: 52 });
drawAttr(E.LOAN.x, E.LOAN.y, 1005, 987, 'Return_Date', { rx: 58 });

// MEMBER
drawAttr(E.MEMBER.x, E.MEMBER.y, 1735, 845, 'Member_ID', { pk: true, rx: 56 });
drawAttr(E.MEMBER.x, E.MEMBER.y, 1755, 920, 'Name', { rx: 44 });
drawAttr(E.MEMBER.x, E.MEMBER.y, 1735, 995, 'Email', { rx: 46 });
drawAttr(E.MEMBER.x, E.MEMBER.y, 1605, 1040, 'Department', { rx: 56 });
drawAttr(E.MEMBER.x, E.MEMBER.y, 1465, 1040, 'Joined_On', { rx: 52 });
drawAttr(E.MEMBER.x, E.MEMBER.y, 1365, 830, 'Phone_Numbers', { multi: true, rx: 72, ry: 23 });

// LOAN_RENEWAL (Weak Entity)
drawAttr(E.LOAN_RENEWAL.x, E.LOAN_RENEWAL.y, 335, 1170, 'Renewal_No', { partialKey: true, rx: 58 });
drawAttr(E.LOAN_RENEWAL.x, E.LOAN_RENEWAL.y, 340, 1250, 'Renewed_On', { rx: 58 });
drawAttr(E.LOAN_RENEWAL.x, E.LOAN_RENEWAL.y, 515, 1300, 'Prev_Due_Date', { rx: 64 });
drawAttr(E.LOAN_RENEWAL.x, E.LOAN_RENEWAL.y, 685, 1275, 'New_Due_Date', { rx: 64 });

// FINE
drawAttr(E.FINE.x, E.FINE.y, 925, 1275, 'Fine_ID', { pk: true, rx: 48 });
drawAttr(E.FINE.x, E.FINE.y, 1070, 1300, 'Amount', { rx: 48 });
drawAttr(E.FINE.x, E.FINE.y, 1235, 1285, 'Payment_Status', { rx: 68 });
drawAttr(E.FINE.x, E.FINE.y, 1265, 1205, 'Paid_On', { rx: 48 });

// ============================================================================
// DRAW ENTITIES & RELATIONSHIP DIAMONDS ON TOP OF LINES
// ============================================================================
Object.entries(E).forEach(([key, pos]) => {
  drawEntity(pos.x, pos.y, key, {
    weak: key === 'LOAN_RENEWAL',
    w: key === 'LOAN_RENEWAL' ? 154 : 136,
  });
});

Object.values(R).forEach((rel) => {
  drawDiamond(rel.x, rel.y, rel.label, { identifying: Boolean(rel.identifying) });
});

// ============================================================================
// LEGEND BOX (Bottom-Right)
// ============================================================================
const legendSvg = `
  <g transform="translate(1390, 1125)">
    <rect x="0" y="0" width="490" height="245" rx="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.6" />
    <text x="18" y="28" font-size="14" font-weight="800" fill="#1e293b">Chen ER Notation Legend (26AM3IPDBM Unit 1)</text>

    <rect x="20" y="45" width="76" height="26" rx="2" fill="#dbeafe" stroke="#1d4ed8" stroke-width="1.8" />
    <text x="110" y="62" font-size="12" fill="#334155">Strong Entity Type</text>

    <rect x="260" y="45" width="82" height="28" rx="2" fill="#dbeafe" stroke="#1d4ed8" stroke-width="1.8" />
    <rect x="264" y="49" width="74" height="20" rx="1" fill="none" stroke="#1d4ed8" stroke-width="1.4" />
    <text x="354" y="63" font-size="12" fill="#334155">Weak Entity Type</text>

    <polygon points="58,86 96,102 58,118 20,102" fill="#fef3c7" stroke="#d97706" stroke-width="1.7" />
    <text x="110" y="106" font-size="12" fill="#334155">Relationship Type</text>

    <polygon points="301,84 342,102 301,120 260,102" fill="#fef3c7" stroke="#d97706" stroke-width="1.7" />
    <polygon points="301,89 333,102 301,115 269,102" fill="none" stroke="#b45309" stroke-width="1.3" />
    <text x="354" y="106" font-size="12" fill="#334155">Identifying Rel.</text>

    <ellipse cx="58" cy="144" rx="40" ry="14" fill="#eff6ff" stroke="#2563eb" stroke-width="1.5" />
    <text x="58" y="148" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">Key_Attr</text>
    <line x1="35" y1="151" x2="81" y2="151" stroke="#0f172a" stroke-width="1.4" />
    <text x="110" y="148" font-size="12" fill="#334155">Primary Key</text>

    <ellipse cx="301" cy="144" rx="42" ry="14" fill="#eff6ff" stroke="#2563eb" stroke-width="1.5" />
    <text x="301" y="148" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">Part_Key</text>
    <line x1="276" y1="151" x2="326" y2="151" stroke="#0f172a" stroke-width="1.4" stroke-dasharray="4,2" />
    <text x="354" y="148" font-size="12" fill="#334155">Partial Key</text>

    <ellipse cx="58" cy="184" rx="42" ry="15" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.5" />
    <ellipse cx="58" cy="184" rx="38" ry="11.5" fill="none" stroke="#ca8a04" stroke-width="1.2" />
    <text x="110" y="188" font-size="12" fill="#334155">Multivalued Attr.</text>

    <ellipse cx="301" cy="184" rx="42" ry="14" fill="#ecfdf5" stroke="#059669" stroke-width="1.5" stroke-dasharray="5,3" />
    <text x="354" y="188" font-size="12" fill="#334155">Derived Attribute</text>

    <line x1="22" y1="220" x2="94" y2="220" stroke="#334155" stroke-width="2" />
    <line x1="22" y1="226" x2="94" y2="226" stroke="#334155" stroke-width="2" />
    <text x="110" y="227" font-size="12" fill="#334155">Total Participation</text>

    <line x1="262" y1="223" x2="338" y2="223" stroke="#475569" stroke-width="1.8" />
    <text x="354" y="227" font-size="12" fill="#334155">Partial Participation</text>
  </g>
`;

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="font-family: 'Segoe UI', Inter, Arial, sans-serif; background: #ffffff;">
  <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />
  <rect x="16" y="14" width="${W - 32}" height="${H - 28}" rx="14" fill="none" stroke="#cbd5e1" stroke-width="2" />
  <text x="42" y="48" font-size="20" font-weight="800" fill="#1e1b4b">Refined Entity-Relationship (ER) Diagram — College Library Management System</text>
  <text x="42" y="70" font-size="13" fill="#475569">Chen Notation · Separates Bibliographic BOOK from Physical BOOK_COPY · Includes Weak Entity LOAN_RENEWAL, Multivalued Phone_Numbers &amp; Derived Available_Copies</text>
  ${linesSvg.join('\n  ')}
  ${shapesSvg.join('\n  ')}
  ${labelsSvg.join('\n  ')}
  ${legendSvg}
</svg>
`;

const outPath = path.join(__dirname, '..', '..', 'docs', 'er_diagram_chen.svg');
fs.writeFileSync(outPath, svg, 'utf8');
console.log('Generated Chen ER Diagram SVG at:', outPath);

const { Resvg } = require('@resvg/resvg-js');
const resvg = new Resvg(svg, {
  fitTo: { mode: 'width', value: 2400 },
  font: { loadSystemFonts: true },
});
const pngData = resvg.render().asPng();
const pngPath = path.join(__dirname, '..', '..', 'docs', 'er_diagram_chen.png');
fs.writeFileSync(pngPath, pngData);
console.log('Generated Chen ER Diagram PNG at:', pngPath, `(${pngData.length} bytes)`);

