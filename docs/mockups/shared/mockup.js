/* Accountable mockups: shared sample data, formats, charts and board behaviour.
   Used only by the mockups in docs/mockups. The app itself will use Recharts and dnd-kit.
   "Today" is fixed at 15 Dec 2026 so the figures match the screenshots. */
(function () {
  'use strict';

  const TODAY = new Date(2026, 11, 15);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let uid = 0;

  // ---------- Formats ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad2 = n => String(n).padStart(2, '0');
  const parseDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const parseDateTime = s => { const [a, b] = s.split('T'); const d = parseDate(a); const [h, mi] = b.split(':').map(Number); d.setHours(h, mi); return d; };
  const fmtDate = d => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const fmtDateTime = d => `${fmtDate(d)}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const fmtMoney = n => '$' + Math.round(n).toLocaleString('en-US');
  const fmtCount = n => Math.round(n).toLocaleString('en-US');
  function fmtMoneyShort(n) {
    if (n >= 1e6) return '$' + +(n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + +(n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  const sum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const plural = (n, one, many) => `${fmtCount(n)} ${n === 1 ? one : many}`;

  // A colour laid over white: amount 1 is the colour itself, 0 is white.
  function mix(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    return '#' + [n >> 16, (n >> 8) & 255, n & 255]
      .map(v => Math.round(255 - (255 - v) * amount).toString(16).padStart(2, '0')).join('');
  }

  // ---------- Stages (concern 5 of the spec) ----------
  const STAGES = [
    { key: 'new', name: 'New', prob: 10, fill: '#118AB2', ink: '#0D6E8E', open: true },
    { key: 'qualified', name: 'Qualified', prob: 25, fill: '#FFC145', ink: '#8A5A00', open: true },
    { key: 'proposal', name: 'Proposal', prob: 50, fill: '#F78C6B', ink: '#B4461F', open: true },
    { key: 'negotiation', name: 'Negotiation', prob: 75, fill: '#073B4C', ink: '#073B4C', open: true },
    { key: 'won', name: 'Won', prob: 100, fill: '#06D6A0', ink: '#037A5B', open: false },
    { key: 'lost', name: 'Lost', prob: 0, fill: '#CDD8DB', ink: '#4F6D78', open: false },
  ];
  STAGES.forEach((s, i) => {
    s.index = i;
    s.pale = s.key === 'lost' ? mix(s.fill, 0.55) : mix(s.fill, s.key === 'negotiation' ? 0.22 : 0.34);
    s.tint = s.key === 'lost' ? mix(s.fill, 0.4) : mix(s.fill, s.key === 'negotiation' ? 0.09 : 0.14);
  });
  const STAGE = Object.fromEntries(STAGES.map(s => [s.key, s]));

  // ---------- Sample data (section 8 of the spec, in miniature) ----------
  // [stage, name, organization, main contact, value, close date, probability set by hand, lost from]
  const DEALS = [
    ['new', 'Dock scanner refresh', 'Harbourline Freight', 'Luis Ortega', 18500, '2027-02-12'],
    ['new', 'Shop floor Wi-Fi survey', 'Pellham Plastics', 'Ben Carter', 4200, '2027-01-20'],
    ['new', 'Classroom laptops, 120 units', 'Elmstead Academy Trust', 'Hannah Price', 96000, '2027-04-30'],
    ['new', 'Managed backup service', 'Fernway Analytics', 'Kenji Mori', 14400, '2027-03-05'],
    ['new', 'Point-of-sale upgrade, 6 stores', 'Fairway Outdoor', 'Olivia Grant', 38000, '2027-03-15'],
    ['new', 'Phone system replacement', 'Riverside Physio', 'Amara Obi', 7800, '2027-02-10'],
    ['new', 'Site CCTV, 3 depots', 'Kestrel Civil', 'Patrick Doyle', 27500, '2027-02-26'],
    ['new', 'Home office kit', null, 'Sam Whitaker', 2400, '2027-01-22'],
    ['new', 'Developer workstations', 'Tessellate Labs', 'Zoe Hartmann', 31000, '2027-03-19'],

    ['qualified', 'Brightline renewal', 'Brightline Logistics', 'Sarah Chen', 64000, '2027-01-29'],
    ['qualified', 'Machine monitoring sensors', 'Calder Precision', 'Robert Ashcroft', 45500, '2027-02-26'],
    ['qualified', 'Handheld stock counters', 'Oakmont Home Stores', 'Chloe Dubois', 22800, '2026-12-04'],
    ['qualified', 'Document management setup', 'Whitlock Legal', 'Victor Hale', 16000, '2027-01-12'],
    ['qualified', 'Reception kiosks, 4 sites', 'Meadowvale Clinics', 'Grace Mensah', 33600, '2027-04-09'],
    ['qualified', 'Support contract, year 1', 'Quillsoft', 'Ravi Patel', 12000, '2027-01-15', 30],
    ['qualified', 'Show home AV fit-out', 'Larchfield Homes', 'Ethan Brooks', 9750, '2027-02-18'],
    ['qualified', 'Cold store temperature logging', 'Halden Foods', 'Fatima Khalil', 19200, '2027-03-23'],

    ['proposal', 'Fleet tablets, 85 units', 'Northgate Logistics', 'Marcus Webb', 71400, '2027-01-22'],
    ['proposal', 'Site office network', 'Stonecrest Builders', 'Owen Fletcher', 13900, '2026-12-01'],
    ['proposal', 'Managed IT, 3 years', 'Ashby & Partners', 'Lucy Fenwick', 54000, '2027-02-08'],
    ['proposal', 'Imaging workstation upgrade', 'Clearwater Dental Group', 'Isabel Duarte', 26300, '2027-01-18'],
    ['proposal', 'Library self-service kiosks', 'Brookfield College', 'Nora Lindqvist', 41000, '2027-03-26'],
    ['proposal', 'Rugged laptops for the workshop', 'Ironbridge Fabrication', 'Tom Okafor', 17600, '2027-02-05', 40],
    ['proposal', 'Card terminals, 12 tills', 'Juniper & Co', 'Jasmine Reid', 8400, '2026-12-30'],

    ['negotiation', 'Laptop leasing, 60 seats', 'Tidewater Consulting', 'Priya Natarajan', 88000, '2026-12-21'],
    ['negotiation', 'Server room rebuild', 'Nimbus Ledger', 'Daniel Kowalski', 142000, '2027-01-27'],
    ['negotiation', 'Warehouse Wi-Fi extension', 'Harbourline Freight', 'Mei Lin Tan', 23500, '2026-12-10'],
    ['negotiation', 'Annual maintenance renewal', 'Meadowvale Clinics', 'Aisha Rahman', 11200, '2026-11-28'],
    ['negotiation', 'Training programme, 40 staff', 'Calder Precision', 'Elena Rossi', 6800, '2027-01-08', 90],
    ['negotiation', 'Video conferencing rooms', 'Fernway Analytics', 'James Holloway', 29900, '2027-02-03'],

    ['won', 'Office printers, 3 floors', 'Whitlock Legal', 'Victor Hale', 12400, '2026-01-14'],
    ['won', 'Annual support renewal', 'Quillsoft', 'Ravi Patel', 9600, '2026-01-28'],
    ['won', 'Warehouse scanners, 40 units', 'Northgate Logistics', 'Marcus Webb', 36000, '2026-02-19'],
    ['won', 'Clinic laptops, 25 units', 'Meadowvale Clinics', 'Grace Mensah', 31250, '2026-03-06'],
    ['won', 'Network switch upgrade', 'Ironbridge Fabrication', 'Tom Okafor', 18900, '2026-03-17'],
    ['won', 'Staff training days', 'Ashby & Partners', 'Lucy Fenwick', 4500, '2026-03-27'],
    ['won', 'Fleet telematics, phase 1', 'Harbourline Freight', 'Luis Ortega', 58000, '2026-04-09'],
    ['won', 'Store Wi-Fi, 4 sites', 'Fairway Outdoor', 'Olivia Grant', 14800, '2026-04-23'],
    ['won', 'Server replacement', 'Tidewater Consulting', 'Priya Natarajan', 47500, '2026-05-05'],
    ['won', 'CCTV upgrade, head office', 'Stonecrest Builders', 'Owen Fletcher', 11200, '2026-05-13'],
    ['won', 'Managed print, 2 years', 'Brookfield College', 'Nora Lindqvist', 22000, '2026-05-21'],
    ['won', 'Barcode printers', 'Halden Foods', 'Fatima Khalil', 6300, '2026-05-29'],
    ['won', 'Classroom displays, 30 units', 'Elmstead Academy Trust', 'Hannah Price', 54000, '2026-06-11'],
    ['won', 'Dental chair tablets', 'Clearwater Dental Group', 'Isabel Duarte', 8700, '2026-06-24'],
    ['won', 'Data centre move', 'Nimbus Ledger', 'Daniel Kowalski', 126000, '2026-07-16'],
    ['won', 'Site radios, 60 units', 'Kestrel Civil', 'Patrick Doyle', 21600, '2026-08-04'],
    ['won', 'POS terminals, 8 tills', 'Juniper & Co', 'Jasmine Reid', 9800, '2026-08-18'],
    ['won', 'Backup appliance', 'Fernway Analytics', 'James Holloway', 15400, '2026-08-27'],
    ['won', 'Depot scanners', 'Brightline Logistics', 'Sarah Chen', 44000, '2026-09-03'],
    ['won', 'Factory floor tablets', 'Calder Precision', 'Robert Ashcroft', 38500, '2026-09-12'],
    ['won', 'Remote support plan', 'Riverside Physio', 'Amara Obi', 5400, '2026-09-22'],
    ['won', 'Meeting room AV', 'Larchfield Homes', 'Ethan Brooks', 16900, '2026-09-30'],
    ['won', 'Hybrid working kit, 50 seats', 'Tessellate Labs', 'Zoe Hartmann', 67000, '2026-10-08'],
    ['won', 'Stockroom label printers', 'Oakmont Home Stores', 'Chloe Dubois', 7200, '2026-10-21'],
    ['won', 'Fleet telematics, phase 2', 'Harbourline Freight', 'Mei Lin Tan', 72000, '2026-11-05'],
    ['won', 'Lab PCs, 2 rooms', 'Brookfield College', 'Kofi Asante', 28400, '2026-11-12'],
    ['won', 'Firewall upgrade', 'Whitlock Legal', 'Victor Hale', 13600, '2026-11-19'],
    ['won', 'Handheld scanners, 20 units', 'Northgate Logistics', 'Rachel Burns', 19800, '2026-11-26'],
    ['won', 'Support contract renewal', 'Ashby & Partners', 'Lucy Fenwick', 10800, '2026-12-08'],
    ['won', 'Time clock kiosks', 'Halden Foods', 'Gareth Lowe', 24600, '2026-12-14'],

    ['lost', 'Reception refit', 'Larchfield Homes', 'Ethan Brooks', 8200, '2026-01-21', null, 'proposal'],
    ['lost', 'Phone system, 2 sites', 'Pellham Plastics', 'Ben Carter', 14500, '2026-02-06', null, 'qualified'],
    ['lost', 'Laptop refresh', 'Fernway Analytics', 'James Holloway', 39000, '2026-02-24', null, 'negotiation'],
    ['lost', 'Digital signage', 'Fairway Outdoor', 'Olivia Grant', 11000, '2026-03-19', null, 'new'],
    ['lost', 'Warehouse robotics pilot', 'Northgate Logistics', 'Marcus Webb', 150000, '2026-04-15', null, 'proposal'],
    ['lost', 'Patient Wi-Fi', 'Riverside Physio', 'Amara Obi', 6400, '2026-05-08', null, 'qualified'],
    ['lost', 'Fleet dashcams', 'Kestrel Civil', 'Patrick Doyle', 27000, '2026-05-27', null, 'proposal'],
    ['lost', 'Tablet carts', 'Elmstead Academy Trust', 'Hannah Price', 18200, '2026-06-17', null, 'negotiation'],
    ['lost', 'CRM migration', 'Tidewater Consulting', 'Priya Natarajan', 22500, '2026-07-08', null, 'qualified'],
    ['lost', 'Shop fit AV', 'Juniper & Co', 'Jasmine Reid', 5900, '2026-07-29', null, 'new'],
    ['lost', 'Cold room sensors', 'Halden Foods', 'Fatima Khalil', 9300, '2026-08-21', null, 'proposal'],
    ['lost', 'Rugged tablets', 'Stonecrest Builders', 'Owen Fletcher', 24000, '2026-09-16', null, 'proposal'],
    ['lost', 'Imaging server', 'Clearwater Dental Group', 'Isabel Duarte', 33000, '2026-10-14', null, 'negotiation'],
    ['lost', 'Server room cooling', 'Quillsoft', 'Ravi Patel', 17800, '2026-11-20', null, 'qualified'],
    ['lost', 'Fleet tablets pilot', 'Brightline Logistics', 'Dev Sharma', 12600, '2026-12-11', null, 'proposal'],
  ];

  const deals = DEALS.map((r, i) => ({
    id: i + 1, stage: r[0], name: r[1], org: r[2], contact: r[3], value: r[4],
    close: parseDate(r[5]), prob: r[6] == null ? STAGE[r[0]].prob : r[6], lostFrom: r[7] || null,
  }));
  const byId = Object.fromEntries(deals.map(d => [d.id, d]));
  const order = Object.fromEntries(STAGES.map(s => [s.key, []]));
  deals.forEach(d => order[d.stage].push(d.id));
  ['won', 'lost'].forEach(k => order[k].sort((a, b) => byId[b].close - byId[a].close));
  const customers = new Set(deals.filter(d => d.stage === 'won').map(d => d.contact));

  // [type, description, relates to (deal or contact), its name, follow-up date]
  const followUps = [
    ['call', 'Chase the signed order form', 'deal', 'Annual maintenance renewal', '2026-12-02'],
    ['email', 'Send the revised quote with a 3-year option', 'deal', 'Site office network', '2026-12-07'],
    ['call', 'Check budget sign-off for the stock counters', 'contact', 'Chloe Dubois', '2026-12-09'],
    ['note', 'Confirm install dates with the depot manager', 'deal', 'Warehouse Wi-Fi extension', '2026-12-11'],
    ['email', 'Share the Northgate case study', 'contact', 'Grace Mensah', '2026-12-14'],
    ['call', 'Agree the final price for the leasing', 'deal', 'Laptop leasing, 60 seats', '2026-12-15'],
    ['email', 'Send the renewal terms', 'deal', 'Brightline renewal', '2026-12-16'],
    ['call', 'Intro call with their new IT lead', 'contact', 'Zoe Hartmann', '2026-12-17'],
    ['note', 'Prepare a demo kit for the kiosks', 'deal', 'Library self-service kiosks', '2026-12-18'],
    ['email', 'Follow up on the site survey', 'contact', 'Ben Carter', '2026-12-21'],
    ['call', 'Go through the proposal with their finance team', 'deal', 'Managed IT, 3 years', '2026-12-22'],
    ['email', 'Send the holiday support hours', 'contact', 'Ravi Patel', '2026-12-22'],
  ].map((r, i) => ({ id: i + 1, type: r[0], text: r[1], relKind: r[2], rel: r[3], date: parseDate(r[4]), done: false }));

  // [kind, text, relates to, its name, when, new stage for stage changes]
  const recent = [
    ['stage', 'Moved from Proposal to Negotiation', 'deal', 'Laptop leasing, 60 seats', '2026-12-15T11:42', 'negotiation'],
    ['call', 'Talked through delivery dates for the tablets', 'deal', 'Fleet tablets, 85 units', '2026-12-15T10:15'],
    ['email', 'Sent the course outline and trainer details', 'deal', 'Training programme, 40 staff', '2026-12-15T09:05'],
    ['stage', 'Moved from Negotiation to Won', 'deal', 'Time clock kiosks', '2026-12-14T16:30', 'won'],
    ['customer', 'Became a customer when Time clock kiosks was won', 'contact', 'Gareth Lowe', '2026-12-14T16:30'],
    ['email', 'Sent the quote for 12 card terminals', 'deal', 'Card terminals, 12 tills', '2026-12-14T14:05'],
    ['note', 'Prefers delivery after 6 Jan, when term starts', 'contact', 'Hannah Price', '2026-12-14T11:20'],
    ['stage', 'Moved from New to Qualified', 'deal', 'Cold store temperature logging', '2026-12-12T15:48', 'qualified'],
    ['stage', 'Moved from Proposal to Lost', 'deal', 'Fleet tablets pilot', '2026-12-11T17:10', 'lost'],
    ['call', 'Left a voicemail about the renewal terms', 'deal', 'Brightline renewal', '2026-12-11T09:30'],
  ].map(r => ({ kind: r[0], text: r[1], relKind: r[2], rel: r[3], when: parseDateTime(r[4]), stage: r[5] || null }));

  // ---------- Figures ----------
  const isLate = d => STAGE[d.stage].open && d.close < TODAY;
  const expectedOf = d => d.value * d.prob / 100;

  function stageStats(key) {
    const ds = order[key].map(id => byId[id]);
    return { count: ds.length, value: sum(ds, d => d.value), expected: sum(ds, expectedOf) };
  }

  function boardTotals() {
    const open = deals.filter(d => STAGE[d.stage].open);
    return { count: open.length, value: sum(open, d => d.value), expected: sum(open, expectedOf) };
  }

  function months() {
    const out = [];
    for (let i = 11; i >= 0; i--) {
      const start = new Date(TODAY.getFullYear(), TODAY.getMonth() - i, 1);
      out.push({ year: start.getFullYear(), month: start.getMonth(), current: i === 0, revenue: 0, won: 0, lost: 0 });
    }
    deals.forEach(d => {
      if (d.stage !== 'won' && d.stage !== 'lost') return;
      const m = out.find(o => o.year === d.close.getFullYear() && o.month === d.close.getMonth());
      if (!m) return;
      if (d.stage === 'won') { m.revenue += d.value; m.won += 1; } else m.lost += 1;
    });
    out.forEach((m, i) => {
      m.name = `${MONTHS[m.month]} ${m.year}`;
      m.tick = MONTHS[m.month];
      m.tick2 = i === 0 || m.month === 0 ? String(m.year) : m.current ? 'so far' : '';
    });
    return out;
  }

  function figures() {
    const ms = months();
    const won = sum(ms, m => m.won), lost = sum(ms, m => m.lost);
    const t = boardTotals();
    return {
      months: ms, revenueWon: sum(ms, m => m.revenue), won, lost,
      winRate: won + lost ? Math.round(won / (won + lost) * 100) : 0,
      openValue: t.value, expected: t.expected, openCount: t.count,
    };
  }

  // Value reaching each stage (concern 8): a deal counts at its stage and every stage before it.
  function funnelData() {
    const keys = ['new', 'qualified', 'proposal', 'negotiation', 'won'];
    const vals = keys.map(() => 0);
    deals.forEach(d => {
      const reach = d.stage === 'lost' ? STAGE[d.lostFrom].index : STAGE[d.stage].index;
      for (let i = 0; i <= reach && i < keys.length; i++) vals[i] += d.value;
    });
    return keys.map((k, i) => ({ stage: STAGE[k], value: vals[i], pct: vals[0] ? Math.round(vals[i] / vals[0] * 100) : 0 }));
  }

  // ---------- Icons (Lucide shapes) ----------
  const ICONS = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    organizations: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    deals: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
    pipeline: '<path d="M6 5v11"/><path d="M12 5v6"/><path d="M18 5v14"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
    customer: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/>',
    calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
  };
  const icon = (name, cls) => `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

  function logo(size = 28) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true"><rect width="28" height="28" rx="8" fill="#06D6A0"/><path d="M8 14.5l4 4 8-9" fill="none" stroke="#073B4C" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  const SECTIONS = [['dashboard', 'Dashboard'], ['organizations', 'Organizations'], ['contacts', 'Contacts'], ['deals', 'Deals'], ['pipeline', 'Pipeline']];
  function nav() {
    return SECTIONS.map(([k, label]) => {
      const live = k === 'dashboard' || k === 'pipeline';
      return `<a href="#${k}" data-nav="${k}"${live ? '' : ' data-inert title="Not part of this mockup"'}>${icon(k)}<span>${label}</span></a>`;
    }).join('');
  }

  // ---------- Panel contents ----------
  function pipelineLegendHTML() {
    return `<div class="legend"><span class="key"><span class="sw" style="background:${mix('#073B4C', 0.22)}"></span>Value</span><span class="key"><span class="sw" style="background:#073B4C"></span>Expected revenue</span></div>`;
  }

  function pipelineRowsHTML() {
    const rows = STAGES.filter(s => s.open).map(s => ({ s, ...stageStats(s.key) }));
    const max = Math.max(1, ...rows.map(r => r.value));
    const t = boardTotals();
    const head = '<div class="pl-row pl-h"><span>Stage</span><span class="r">Deals</span><span></span><span class="r">Value</span><span class="r">Expected</span></div>';
    const body = rows.map(r => {
      const tip = `<b>${r.s.name}</b>: ${plural(r.count, 'deal', 'deals')}<br><span class="num">${fmtMoney(r.value)}</span> <span class="t-sub">value</span><br><span class="num">${fmtMoney(r.expected)}</span> <span class="t-sub">expected revenue</span>`;
      return `<div class="pl-row">
        <span class="pl-name"><span class="dot" style="background:${r.s.fill}"></span>${r.s.name}</span>
        <span class="r num">${r.count}</span>
        <span class="pl-bar" data-tip="${esc(tip)}"><span class="pl-value" style="width:${(r.value / max * 100).toFixed(2)}%;background:${r.s.pale}"><span class="pl-exp" style="width:${(r.value ? r.expected / r.value * 100 : 0).toFixed(2)}%;background:${r.s.fill}"></span></span></span>
        <span class="r num">${fmtMoney(r.value)}</span>
        <span class="r num">${fmtMoney(r.expected)}</span>
      </div>`;
    }).join('');
    const total = `<div class="pl-row pl-total"><span>All open stages</span><span class="r num">${t.count}</span><span></span><span class="r num">${fmtMoney(t.value)}</span><span class="r num">${fmtMoney(t.expected)}</span></div>`;
    return `<div class="pl">${head}${body}${total}</div>`;
  }

  function funnelHTML() {
    const f = funnelData();
    const max = f[0].value || 1;
    return `<div class="fn">${f.map(r => {
      const tip = `<b>${r.stage.name}</b>: <span class="num">${fmtMoney(r.value)}</span> <span class="t-sub">(${r.pct}% of the value at New)</span>`;
      return `<div class="fn-row"><span class="fn-name">${r.stage.name}</span><span class="fn-track"><span class="fn-bar" style="width:${Math.max(r.value / max * 100, 1).toFixed(2)}%;background:${r.stage.fill}" data-tip="${esc(tip)}"></span></span><span class="r num fn-val">${fmtMoney(r.value)}</span><span class="r num fn-pct">${r.pct}%</span></div>`;
    }).join('')}</div>`;
  }

  function followUpGroups() {
    const open = followUps.filter(f => !f.done);
    const week = addDays(TODAY, 7);
    return {
      overdue: open.filter(f => f.date < TODAY).sort((a, b) => a.date - b.date),
      soon: open.filter(f => f.date >= TODAY && f.date <= week).sort((a, b) => a.date - b.date),
    };
  }

  function followUpsHTML() {
    const { overdue, soon } = followUpGroups();
    if (!overdue.length && !soon.length) return '<p class="fu-empty">No follow-ups due in the next 7 days</p>';
    const item = (f, late) => `<li class="fu">
      <button class="check" data-done="${f.id}" aria-label="Mark done" title="Mark done">${icon('check')}</button>
      <div class="fu-main">
        <div class="fu-line">${icon(f.type)}<span class="fu-text">${esc(f.text)}</span></div>
        <div class="fu-meta"><a href="#">${icon(f.relKind === 'deal' ? 'deals' : 'user')}${esc(f.rel)}</a><span class="fu-date${late ? ' is-late' : ''}">${fmtDate(f.date)}</span></div>
      </div></li>`;
    const group = (title, list, late, countCls) => `<section class="fu-group"><h3 class="fu-title">${title}<span class="${countCls}">${list.length}</span></h3>${list.length ? `<ul>${list.map(f => item(f, late)).join('')}</ul>` : '<p class="fu-empty">Nothing here.</p>'}</section>`;
    return group('Overdue', overdue, true, 'count-alert') + group('Next 7 days', soon, false, 'count-quiet');
  }

  function activityHTML(limit = 10) {
    return `<ul class="act-list">${recent.slice(0, limit).map(a => {
      const app = a.kind === 'stage' || a.kind === 'customer';
      const mark = a.kind === 'stage'
        ? `<span class="act-icon"><span class="dot" style="background:${STAGE[a.stage].fill}"></span></span>`
        : `<span class="act-icon${a.kind === 'customer' ? ' customer' : ''}">${icon(a.kind)}</span>`;
      return `<li class="act${app ? ' is-app' : ''}">${mark}<div class="act-body"><div class="act-text">${esc(a.text)}</div><div class="act-meta"><a href="#">${esc(a.rel)}</a><span>·</span><span>${fmtDateTime(a.when)}</span></div></div></li>`;
    }).join('')}</ul>`;
  }

  // ---------- Tooltip and messages ----------
  const tip = document.createElement('div');
  tip.className = 'mk-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);

  function showTip(html, pageX, pageY) {
    tip.innerHTML = html;
    tip.style.display = 'block';
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(8 + scrollX, Math.min(pageX - w / 2, scrollX + document.documentElement.clientWidth - w - 8));
    tip.style.left = left + 'px';
    tip.style.top = (pageY - h - 12) + 'px';
  }
  function hideTip() { tip.style.display = 'none'; }

  document.addEventListener('mouseover', e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) return;
    const r = t.getBoundingClientRect();
    showTip(t.dataset.tip, r.left + scrollX + r.width / 2, r.top + scrollY);
  });
  document.addEventListener('mouseout', e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t && !t.contains(e.relatedTarget)) hideTip();
  });

  function toast(text, action) {
    let host = document.querySelector('.toasts');
    if (!host) { host = document.createElement('div'); host.className = 'toasts'; document.body.appendChild(host); }
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.innerHTML = `<span>${esc(text)}</span>`;
    if (action) {
      const b = document.createElement('button');
      b.textContent = action.label;
      b.onclick = () => { if (action.run) action.run(); t.remove(); };
      t.appendChild(b);
    }
    host.appendChild(t);
    setTimeout(() => t.remove(), 6000);
  }

  // ---------- Charts ----------
  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function scale(max, ticks, whole) {
    let step = niceStep(max / ticks);
    if (whole) step = Math.max(1, Math.ceil(step));
    const top = Math.ceil(max / step) * step;
    const vals = [];
    for (let v = 0; v <= top + 1e-9; v += step) vals.push(v);
    return { top, vals };
  }
  function gridLines(vals, y, P, W, fmt) {
    return vals.map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'baseline' : 'gridline'}"/>` +
      (fmt ? `<text x="${P.l - 12}" y="${y(v)}" dy="0.35em" text-anchor="end" class="tick">${fmt(v)}</text>` : '')).join('');
  }
  function monthAxis(data, x, y0) {
    return data.map((m, i) => `<text x="${x(i)}" y="${y0 + 20}" text-anchor="middle" class="tick-x">${m.tick}</text>` +
      (m.tick2 ? `<text x="${x(i)}" y="${y0 + 35}" text-anchor="middle" class="tick-x2">${m.tick2}</text>` : '')).join('');
  }
  function padding(o) {
    return { l: o.left == null ? 56 : o.left, r: o.right == null ? 12 : o.right, t: o.top == null ? 24 : o.top, b: o.axis === false ? (o.bottom == null ? 8 : o.bottom) : 44 };
  }

  // Line chart with a faint fill under it (the one gradient the spec allows).
  function lineChart(el, o) {
    const data = o.data, n = data.length;
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    const P = padding(o);
    const values = data.map(o.value);
    const { top, vals } = scale(Math.max(1, ...values), o.ticks || 4);
    const bw = (W - P.l - P.r) / n;
    const x = i => P.l + bw * (i + 0.5);
    const y = v => P.t + (H - P.t - P.b) * (1 - v / top);
    const pts = values.map((v, i) => [x(i), y(v)]);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    const gid = 'mkg' + (++uid);
    let s = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(o.label)}">`;
    s += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.color}" stop-opacity="0.22"/><stop offset="1" stop-color="${o.color}" stop-opacity="0"/></linearGradient></defs>`;
    s += gridLines(vals, y, P, W, o.fmtTick);
    if (o.axis !== false) s += monthAxis(data, x, H - P.b);
    s += `<line class="hov-line" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" stroke="#9FB2B8" stroke-width="1" visibility="hidden"/>`;
    if (o.area !== false) s += `<path d="${line}L${pts[n - 1][0].toFixed(1)},${y(0)}L${pts[0][0].toFixed(1)},${y(0)}Z" fill="url(#${gid})"/>`;
    s += `<path d="${line}" fill="none" stroke="${o.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    pts.forEach((p, i) => {
      const partial = i === n - 1 && data[i].current;
      if (o.dots || i === n - 1) {
        s += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${partial ? '#fff' : o.color}" stroke="${partial ? o.color : '#fff'}" stroke-width="2"/>`;
      }
    });
    if (o.peakLabel) {
      const mi = values.indexOf(Math.max(...values));
      s += `<text x="${pts[mi][0]}" y="${pts[mi][1] - 13}" text-anchor="middle" class="peak">${o.peakLabel(values[mi])}</text>`;
    }
    s += `<circle class="hov-dot" r="5" fill="${o.color}" stroke="#fff" stroke-width="2" visibility="hidden"/>`;
    s += `<rect x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}" fill="transparent"/></svg>`;
    el.innerHTML = s;

    const svg = el.firstChild, ln = svg.querySelector('.hov-line'), dot = svg.querySelector('.hov-dot');
    svg.addEventListener('mousemove', e => {
      const r = svg.getBoundingClientRect();
      const i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - P.l) / bw)));
      ln.setAttribute('x1', pts[i][0]); ln.setAttribute('x2', pts[i][0]); ln.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', pts[i][0]); dot.setAttribute('cy', pts[i][1]); dot.setAttribute('visibility', 'visible');
      showTip(o.tip(data[i]), r.left + scrollX + pts[i][0], r.top + scrollY + pts[i][1]);
    });
    svg.addEventListener('mouseleave', () => { ln.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); hideTip(); });
  }

  function barPath(x, y, w, h, color) {
    const r = Math.min(4, w / 2, h);
    return `<path d="M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z" fill="${color}"/>`;
  }

  // Grouped bars, one group per month.
  function barChart(el, o) {
    const data = o.data, n = data.length, series = o.series, k = series.length;
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    const P = padding(o);
    const max = Math.max(1, ...data.flatMap(d => series.map(sr => d[sr.key])));
    const { top, vals } = scale(max, o.ticks || 4, true);
    const bw = (W - P.l - P.r) / n, gap = 2;
    const barW = Math.min(o.barWidth || 14, (bw * 0.66 - gap * (k - 1)) / k);
    const gw = barW * k + gap * (k - 1);
    const y = v => P.t + (H - P.t - P.b) * (1 - v / top);
    let s = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(o.label)}">`;
    s += gridLines(vals, y, P, W, o.fmtTick === undefined ? fmtCount : o.fmtTick);
    if (o.axis !== false) s += monthAxis(data, i => P.l + bw * (i + 0.5), H - P.b);
    data.forEach((d, i) => {
      const x0 = P.l + bw * i + (bw - gw) / 2;
      s += `<g class="bar-g" data-i="${i}">`;
      series.forEach((sr, j) => {
        const v = d[sr.key];
        if (v) s += barPath(x0 + j * (barW + gap), y(v), barW, y(0) - y(v), sr.color);
      });
      s += `<rect x="${P.l + bw * i}" y="${P.t}" width="${bw}" height="${H - P.t - P.b}" fill="transparent"/></g>`;
    });
    s += '</svg>';
    el.innerHTML = s;
    el.querySelectorAll('.bar-g').forEach(g => {
      g.addEventListener('mouseenter', () => {
        const i = +g.dataset.i, r = el.getBoundingClientRect();
        const peak = Math.max(...series.map(sr => data[i][sr.key]));
        showTip(o.tip(data[i]), r.left + scrollX + P.l + bw * (i + 0.5), r.top + scrollY + y(peak));
        g.classList.add('on'); el.classList.add('hovering');
      });
      g.addEventListener('mouseleave', () => { hideTip(); g.classList.remove('on'); el.classList.remove('hovering'); });
    });
  }

  function sparkline(el, values, color) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    const max = Math.max(1, ...values);
    const x = i => 4 + (W - 8) * i / (values.length - 1);
    const y = v => 4 + (H - 8) * (1 - v / max);
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const li = values.length - 1;
    el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(li)}" cy="${y(values[li])}" r="3.5" fill="#fff" stroke="${color}" stroke-width="2"/></svg>`;
  }

  const monthTip = m => `<b>${m.name}${m.current ? ' (so far)' : ''}</b>: <span class="num">${fmtMoney(m.revenue)}</span> from ${plural(m.won, 'deal', 'deals')}`;
  const closedTip = m => `<b>${m.name}${m.current ? ' (so far)' : ''}</b>: ${m.won} won, ${m.lost} lost`;

  // ---------- Board ----------
  function moveDeal(id, to, index) {
    const d = byId[id], from = d.stage;
    order[from].splice(order[from].indexOf(id), 1);
    order[to].splice(Math.max(0, Math.min(index, order[to].length)), 0, id);
    if (from === to) return null;
    d.stage = to;
    d.prob = STAGE[to].prob;
    const now = new Date(TODAY); const clock = new Date(); now.setHours(clock.getHours(), clock.getMinutes());
    recent.unshift({ kind: 'stage', text: `Moved from ${STAGE[from].name} to ${STAGE[to].name}`, relKind: 'deal', rel: d.name, when: now, stage: to });
    if (to === 'won') {
      d.close = new Date(TODAY);
      let msg = `Marked as won. Close date set to ${fmtDate(TODAY)}.`;
      if (!customers.has(d.contact)) {
        customers.add(d.contact);
        recent.unshift({ kind: 'customer', text: `Became a customer when ${d.name} was won`, relKind: 'contact', rel: d.contact, when: now });
        msg += ` ${d.contact} is now a customer.`;
      }
      return { text: msg };
    }
    if (to === 'lost') { d.close = new Date(TODAY); return { text: `Marked as lost. Close date set to ${fmtDate(TODAY)}.` }; }
    if (!STAGE[from].open && d.close < TODAY) return { text: `${d.name} is open again, and its close date has passed.`, action: { label: 'Edit deal' } };
    return null;
  }

  function cardInfo(d) {
    return {
      late: isLate(d), value: fmtMoney(d.value), prob: d.prob + '%', close: fmtDate(d.close),
      org: d.org, contact: d.contact, stage: STAGE[d.stage], expected: fmtMoney(expectedOf(d)),
    };
  }

  function renderBoard(el, tpl) {
    const scrolls = {};
    el.querySelectorAll('[data-drop]').forEach(b => { scrolls[b.dataset.drop] = b.scrollTop; });
    el.innerHTML = STAGES.map(s => tpl.column(s, stageStats(s.key), order[s.key].map(id => tpl.card(byId[id], cardInfo(byId[id]))).join(''))).join('');
    el.querySelectorAll('[data-drop]').forEach(b => { b.scrollTop = scrolls[b.dataset.drop] || 0; });
    if (!el.dataset.wired) { wireBoard(el); el.dataset.wired = '1'; }
  }

  function wireBoard(el) {
    let dragId = null;
    const slot = document.createElement('div');
    slot.className = 'drop-slot';
    el.addEventListener('dragstart', e => {
      const card = e.target.closest('[data-deal]');
      if (!card) return;
      dragId = +card.dataset.deal;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(dragId));
      slot.style.height = card.offsetHeight + 'px';
      requestAnimationFrame(() => card.classList.add('dragging'));
    });
    el.addEventListener('dragend', () => {
      dragId = null;
      slot.remove();
      el.querySelectorAll('.dragging').forEach(c => c.classList.remove('dragging'));
    });
    el.addEventListener('dragover', e => {
      const body = e.target.closest('[data-drop]');
      if (!body || dragId == null) return;
      e.preventDefault();
      const cards = [...body.querySelectorAll('[data-deal]')].filter(c => +c.dataset.deal !== dragId);
      const before = cards.find(c => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      if (before) { if (slot.nextSibling !== before) body.insertBefore(slot, before); }
      else if (slot.parentNode !== body || slot.nextSibling) body.appendChild(slot);
    });
    el.addEventListener('drop', e => {
      const body = e.target.closest('[data-drop]');
      if (!body || dragId == null) return;
      e.preventDefault();
      const index = [...body.children].filter(c => c === slot || (c.dataset.deal && +c.dataset.deal !== dragId)).indexOf(slot);
      const result = moveDeal(dragId, body.dataset.drop, index < 0 ? 0 : index);
      slot.remove();
      dragId = null;
      api.refresh();
      if (result) toast(result.text, result.action);
    });
  }

  // ---------- Start ----------
  function start(views) {
    const show = () => {
      const route = location.hash === '#pipeline' ? 'pipeline' : 'dashboard';
      document.body.dataset.route = route;
      document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === route));
      hideTip();
      views[route]();
    };
    api.refresh = () => views[document.body.dataset.route]();
    document.querySelectorAll('[data-today]').forEach(e => { e.textContent = fmtDate(TODAY); });
    addEventListener('hashchange', show);
    let t;
    addEventListener('resize', () => { clearTimeout(t); t = setTimeout(api.refresh, 120); });
    document.addEventListener('click', e => {
      if (e.target.closest('[data-inert]') || e.target.closest('a[href="#"]')) e.preventDefault();
      const b = e.target.closest('[data-done]');
      if (!b) return;
      const f = followUps.find(x => x.id === +b.dataset.done);
      f.done = true;
      api.refresh();
      toast('Follow-up marked done', { label: 'Undo', run: () => { f.done = false; api.refresh(); } });
    });
    show();
    if (document.fonts) document.fonts.ready.then(() => api.refresh());
  }

  const api = {
    TODAY, STAGES, STAGE, mix, esc, icon, logo, nav, plural,
    fmtDate, fmtDateTime, fmtMoney, fmtMoneyShort, fmtCount,
    figures, stageStats, boardTotals, funnelData, followUpGroups,
    pipelineRowsHTML, pipelineLegendHTML, funnelHTML, followUpsHTML, activityHTML,
    lineChart, barChart, sparkline, monthTip, closedTip, renderBoard, toast, start,
    refresh: () => {},
  };
  window.Mock = api;
})();
