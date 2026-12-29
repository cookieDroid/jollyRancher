(() => {
  const STORE_KEY = 'jm_scraper_cache_v1';

  // Edit your predefined categories and JioMart search/listing URLs here
  const PRESET_SOURCES = [
    { name: 'Dairy', url: 'https://www.jiomart.com/search/dairy' },
    { name: 'Staples', url: 'https://www.jiomart.com/search/atta%20rice%20dal' },
    { name: 'Snacks', url: 'https://www.jiomart.com/search/biscuits%20snacks' },
    { name: 'Beverages', url: 'https://www.jiomart.com/search/tea%20coffee%20juice' },
    { name: 'Personal Care', url: 'https://www.jiomart.com/search/soap%20shampoo' },
    { name: 'Household', url: 'https://www.jiomart.com/search/detergent%20cleaner' },
  ];

  const RANGES = [
    { key: 'all', label: 'All', min: 0, max: Infinity },
    { key: '1-10', label: '₹1–10', min: 1, max: 10 },
    { key: '11-25', label: '₹11–25', min: 11, max: 25 },
    { key: '26-50', label: '₹26–50', min: 26, max: 50 },
    { key: '50+', label: '₹50+', min: 50, max: Infinity },
  ];

  // Extract product cards from a Document (works for live DOM or DOMParser output)
  const extractProducts = (doc, sourceName) => {
    const out = [];
    const seen = new Set();
    const links = doc.querySelectorAll('a[href*="/p/"]');

    for (const a of links) {
      let href = a.getAttribute('href') || '';
      if (href.startsWith('/')) href = 'https://www.jiomart.com' + href;
      if (!href.startsWith('http') || /\/(page|c|collection|help|about|terms)\//i.test(href)) continue;
      if (seen.has(href)) continue;
      seen.add(href);

      const card =
        a.closest('li, article, [class*="plp-card"], [class*="product-card"], [class*="card"]') ||
        a.parentElement;
      if (!card || card.children.length > 18) continue;

      const text = (card.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text || /cashback|upi|credit card|debit card|wallet|min\.?\s*order|pay using/i.test(text)) {
        continue;
      }

      const money = [...text.matchAll(/(?:₹|Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]+)?)/gi)]
        .map((m) => Number(m[1].replace(/,/g, '')))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (!money.length) continue;

      const price = Math.min(...money);
      const mrp = money.length > 1 ? Math.max(...money) : null;
      const offMatch = text.match(/(\d{1,2})\s*%\s*OFF/i);
      const off = offMatch
        ? Number(offMatch[1])
        : mrp && mrp > price
          ? Math.round(((mrp - price) / mrp) * 100)
          : 0;

      const title = (
        card.querySelector('h2, h3, [class*="name"], [class*="title"]')?.textContent ||
        a.getAttribute('title') ||
        a.textContent ||
        text
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100);

      out.push({ title, price, mrp, off, url: href, category: sourceName });
    }
    return out;
  };

  // Load/save cache
  const loadCache = () => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };
  const saveCache = (items) => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(items));
    } catch {}
  };

  // Open separate tab immediately inside user gesture so Android Chrome doesn't block popup
  const win = window.open('', '_blank');
  if (!win) {
    alert('Popup blocked! Allow popups for jiomart.com in Chrome settings and tap the bookmark again.');
    return;
  }

  // Also grab whatever is currently visible on the opener tab right away
  const initialItems = extractProducts(document, 'Current Page');
  const itemMap = new Map(loadCache().map((x) => [x.url, x]));
  for (const it of initialItems) itemMap.set(it.url, it);
  saveCache([...itemMap.values()]);

  // Build the dashboard HTML inside the new tab
  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>JioMart Deal Dashboard</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:12px;background:#0f172a;color:#f8fafc;font:13px/1.4 system-ui,-apple-system,sans-serif}
  h1{font-size:16px;margin:0 0 8px;display:flex;justify-content:space-between;align-items:center}
  .row{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center}
  input,select,button{font:inherit;border-radius:8px;border:1px solid #334155;padding:7px 10px}
  input,select{background:#1e293b;color:#f8fafc}
  input[type=text]{flex:1;min-width:160px}
  button{background:#1e293b;color:#f8fafc;font-weight:600;cursor:pointer}
  button.primary{background:#0284c7;border-color:#0284c7}
  button.csv{background:#2563eb;border-color:#2563eb}
  button.danger{background:#7f1d1d;border-color:#991b1b}
  .chip{border-radius:999px;padding:5px 10px;font-size:12px}
  .chip.active{background:#0284c7;border-color:#38bdf8}
  #status{font-size:12px;color:#94a3b8;margin-bottom:8px;min-height:16px}
  .card{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:10px;margin-bottom:8px}
  .title{font-weight:600;color:#e2e8f0;margin-bottom:4px}
  .meta{color:#86efac;font-weight:600;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .mrp{color:#94a3b8;text-decoration:line-through;font-weight:400}
  .tag{background:#334155;color:#cbd5e1;padding:2px 6px;border-radius:5px;font-size:11px;font-weight:500}
  a{color:#60a5fa;text-decoration:none}
</style>
</head>
<body>
  <h1>
    <span>JioMart Deals (<span id="cnt">0</span>)</span>
    <span style="display:flex;gap:6px">
      <button id="btn-csv" class="csv">CSV</button>
      <button id="btn-clear" class="danger">Clear</button>
    </span>
  </h1>

  <div class="row">
    <input id="custom-kw" type="text" placeholder="Auto-fetch keywords (e.g. milk, oil, soap)">
    <button id="btn-fetch-kw" class="primary">Fetch Keywords</button>
    <button id="btn-fetch-all" class="primary">Fetch All Categories</button>
  </div>

  <div id="status">Loaded cached items. Tap a Fetch button to pull live pages.</div>

  <div class="row">
    <input id="filter-kw" type="text" placeholder="Filter loaded items...">
    <select id="sort">
      <option value="off_desc">Discount: High → Low</option>
      <option value="price_asc">Price: Low → High</option>
      <option value="price_desc">Price: High → Low</option>
    </select>
  </div>

  <div id="ranges" class="row"></div>
  <div id="cats" class="row"></div>
  <div id="list"></div>
</body>
</html>`);
  win.document.close();

  // State inside dashboard
  let activeRange = 'all';
  let activeCat = 'All';
  let activeSort = 'off_desc';
  const d = win.document;
  const $ = (s) => d.querySelector(s);

  const setStatus = (msg) => { $('#status').textContent = msg; };

  const getFiltered = () => {
    const r = RANGES.find((x) => x.key === activeRange) || RANGES[0];
    const kw = ($('#filter-kw').value || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    return [...itemMap.values()]
      .filter((it) => {
        if (it.price < r.min || it.price > r.max) return false;
        if (activeCat !== 'All' && it.category !== activeCat) return false;
        if (kw.length) {
          const hay = (it.title + ' ' + it.category + ' ' + it.url).toLowerCase();
          if (!kw.some((k) => hay.includes(k))) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (activeSort === 'price_asc') return a.price - b.price || b.off - a.off;
        if (activeSort === 'price_desc') return b.price - a.price || b.off - a.off;
        return b.off - a.off || a.price - b.price;
      });
  };

  const render = () => {
    const rangesEl = $('#ranges');
    rangesEl.innerHTML = '';
    for (const r of RANGES) {
      const b = d.createElement('button');
      b.className = 'chip' + (activeRange === r.key ? ' active' : '');
      b.textContent = r.label;
      b.onclick = () => { activeRange = r.key; render(); };
      rangesEl.append(b);
    }

    const cats = ['All', ...new Set([...itemMap.values()].map((x) => x.category))];
    const catsEl = $('#cats');
    catsEl.innerHTML = '';
    for (const c of cats) {
      const b = d.createElement('button');
      b.className = 'chip' + (activeCat === c ? ' active' : '');
      b.textContent = c;
      b.onclick = () => { activeCat = c; render(); };
      catsEl.append(b);
    }

    const filtered = getFiltered();
    $('#cnt').textContent = `${filtered.length}/${itemMap.size}`;

    const listEl = $('#list');
    listEl.innerHTML = '';
    if (!filtered.length) {
      listEl.innerHTML = '<div style="color:#94a3b8;padding:12px 0">No items match the current filters.</div>';
      return;
    }

    for (const it of filtered) {
      const card = d.createElement('div');
      card.className = 'card';
      const mrp = it.mrp && it.mrp > it.price ? `<span class="mrp">₹${it.mrp}</span>` : '';
      card.innerHTML =
        `<div class="title">${it.title}</div>` +
        `<div class="meta"><span>₹${it.price}</span>${mrp}<span>${it.off}% OFF</span>` +
        `<span class="tag">${it.category}</span>` +
        `<a href="${it.url}" target="_blank">Open ↗</a></div>`;
      listEl.append(card);
    }
  };

  // Background page fetcher (runs from the opener origin context via fetch)
  const fetchAndMerge = async (targets) => {
    const parser = new DOMParser();
    let added = 0;

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      setStatus(`Fetching (${i + 1}/${targets.length}): ${t.name}...`);
      try {
        const res = await fetch(t.url, { credentials: 'include' });
        if (!res.ok) {
          setStatus(`Skipped ${t.name} (HTTP ${res.status})`);
          continue;
        }
        const html = await res.text();
        const doc = parser.parseFromString(html, 'text/html');
        const items = extractProducts(doc, t.name);
        for (const it of items) {
          if (!itemMap.has(it.url)) added++;
          itemMap.set(it.url, it);
        }
        saveCache([...itemMap.values()]);
        render();
      } catch (err) {
        setStatus(`Error on ${t.name}: ${err.message}`);
      }
      // Small delay to avoid hammering JioMart
      await new Promise((r) => setTimeout(r, 600));
    }
    setStatus(`Done! Total saved: ${itemMap.size} (+${added} new).`);
  };

  $('#btn-fetch-all').onclick = () => fetchAndMerge(PRESET_SOURCES);
  $('#btn-fetch-kw').onclick = () => {
    const kws = ($('#custom-kw').value || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!kws.length) {
      setStatus('Enter at least one keyword first (e.g. milk, oil).');
      return;
    }
    const targets = kws.map((k) => ({
      name: k,
      url: 'https://www.jiomart.com/search/' + encodeURIComponent(k),
    }));
    fetchAndMerge(targets);
  };

  $('#filter-kw').oninput = render;
  $('#sort').onchange = (e) => { activeSort = e.target.value; render(); };
  $('#btn-clear').onclick = () => {
    itemMap.clear();
    saveCache([]);
    activeCat = 'All';
    render();
    setStatus('Cache cleared.');
  };
  $('#btn-csv').onclick = async () => {
    const filtered = getFiltered();
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      ['title', 'price', 'mrp', 'off_pct', 'category', 'url'],
      ...filtered.map((d) => [d.title, d.price, d.mrp ?? '', d.off, d.category, d.url]),
    ]
      .map((r) => r.map(esc).join(','))
      .join('\n');
    try {
      await win.navigator.clipboard.writeText(csv);
      setStatus(`Copied ${filtered.length} rows to clipboard.`);
    } catch {
      win.prompt('Copy CSV:', csv);
    }
  };

  render();
})();
