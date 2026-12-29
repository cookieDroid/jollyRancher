(() => {
  const ID = 'jm-smart-filter';
  document.getElementById(ID)?.remove();

  // Predefined category keyword presets (editable)
  const CATEGORIES = {
    All: [],
    Dairy: ['milk', 'curd', 'butter', 'cheese', 'paneer', 'ghee', 'yogurt'],
    Staples: ['rice', 'atta', 'flour', 'dal', 'lentil', 'oil', 'sugar', 'salt', 'spice', 'masala'],
    Snacks: ['biscuit', 'cookie', 'chips', 'namkeen', 'chocolate', 'noodle', 'maggi', 'pasta'],
    Beverages: ['tea', 'coffee', 'juice', 'cola', 'soda', 'water', 'drink', 'milkshake'],
    'Personal Care': ['soap', 'shampoo', 'toothpaste', 'face wash', 'lotion', 'deodorant', 'cream'],
    Household: ['detergent', 'dishwash', 'cleaner', 'tissue', 'foil', 'bag', 'mop'],
  };

  const RANGES = [
    { key: 'all', label: 'All', min: 0, max: Infinity },
    { key: '1-10', label: '₹1–10', min: 1, max: 10 },
    { key: '11-25', label: '₹11–25', min: 11, max: 25 },
    { key: '26-50', label: '₹26–50', min: 26, max: 50 },
    { key: '50+', label: '₹50+', min: 50, max: Infinity },
  ];

  // Scrape ONLY product cards (ignore bank/UPI offers, nav, address headers)
  const scrapeDOM = () => {
    const map = new Map();
    const links = document.querySelectorAll('a[href*="/p/"]');

    for (const a of links) {
      const href = a.href || '';
      if (/\/(page|c|collection|help|about|terms)\//i.test(href)) continue;
      if (map.has(href)) continue;

      const card =
        a.closest('li, article, [class*="plp-card"], [class*="product-card"], [class*="card"]') ||
        a.parentElement;
      if (!card || card.children.length > 18) continue;

      const text = (card.innerText || '').replace(/\s+/g, ' ').trim();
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
        .slice(0, 95);

      map.set(href, { title, price, mrp, off, url: href });
    }
    return [...map.values()];
  };

  let allItems = scrapeDOM();
  let activeRange = 'all';
  let activeCat = 'All';
  let activeSort = 'off_desc';

  // Mobile bottom-sheet UI
  const box = document.createElement('div');
  box.id = ID;
  box.style.cssText =
    'position:fixed;left:6px;right:6px;bottom:6px;z-index:2147483647;max-height:72vh;' +
    'display:flex;flex-direction:column;background:#0f172a;color:#f8fafc;' +
    'border:1px solid #334155;border-radius:14px;padding:10px;font:12px/1.35 system-ui,sans-serif;' +
    'box-shadow:0 10px 30px rgba(0,0,0,.55)';

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px">
      <strong id="jm-count" style="font-size:13px">JioMart (0)</strong>
      <div style="display:flex;gap:6px">
        <button id="jm-rescan" style="background:#0ea5e9;color:#fff;border:0;border-radius:6px;padding:5px 8px;font-weight:600">Rescan</button>
        <button id="jm-csv" style="background:#2563eb;color:#fff;border:0;border-radius:6px;padding:5px 8px;font-weight:600">CSV</button>
        <button id="jm-close" style="background:#334155;color:#fff;border:0;border-radius:6px;padding:5px 9px;font-weight:700">×</button>
      </div>
    </div>

    <div style="display:flex;gap:6px;margin-bottom:6px">
      <input id="jm-kw" type="text" placeholder="Keywords (e.g. milk, bread)" style="flex:1;min-width:0;padding:6px 8px;border-radius:7px;border:1px solid #475569;background:#1e293b;color:#f8fafc;font-size:12px">
      <select id="jm-sort" style="padding:6px;border-radius:7px;border:1px solid #475569;background:#1e293b;color:#f8fafc;font-size:12px">
        <option value="off_desc">Disc: High→Low</option>
        <option value="price_asc">Price: Low→High</option>
        <option value="price_desc">Price: High→Low</option>
      </select>
    </div>

    <div id="jm-ranges" style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px"></div>
    <div id="jm-cats" style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px"></div>
    <div id="jm-list" style="overflow:auto;flex:1;border-top:1px solid #1e293b;padding-top:4px"></div>
  `;

  document.body.append(box);

  const $ = (s) => box.querySelector(s);

  const makeChip = (label, active, onClick) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText =
      'border:1px solid ' + (active ? '#38bdf8' : '#475569') +
      ';background:' + (active ? '#0284c7' : '#1e293b') +
      ';color:#f8fafc;border-radius:999px;padding:4px 9px;font-size:11px;font-weight:600';
    b.onclick = onClick;
    return b;
  };

  const getFiltered = () => {
    const r = RANGES.find((x) => x.key === activeRange) || RANGES[0];
    const kwInput = ($('#jm-kw').value || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const catKws = CATEGORIES[activeCat] || [];

    return allItems
      .filter((item) => {
        if (item.price < r.min || item.price > r.max) return false;
        const hay = (item.title + ' ' + item.url).toLowerCase();
        if (catKws.length && !catKws.some((k) => hay.includes(k))) return false;
        if (kwInput.length && !kwInput.some((k) => hay.includes(k))) return false;
        return true;
      })
      .sort((a, b) => {
        if (activeSort === 'price_asc') return a.price - b.price || b.off - a.off;
        if (activeSort === 'price_desc') return b.price - a.price || b.off - a.off;
        return b.off - a.off || a.price - b.price;
      });
  };

  const render = () => {
    const rangesEl = $('#jm-ranges');
    rangesEl.innerHTML = '';
    for (const r of RANGES) {
      rangesEl.append(
        makeChip(r.label, activeRange === r.key, () => {
          activeRange = r.key;
          render();
        })
      );
    }

    const catsEl = $('#jm-cats');
    catsEl.innerHTML = '';
    for (const c of Object.keys(CATEGORIES)) {
      catsEl.append(
        makeChip(c, activeCat === c, () => {
          activeCat = c;
          render();
        })
      );
    }

    const filtered = getFiltered();
    $('#jm-count').textContent = `JioMart (${filtered.length}/${allItems.length})`;

    const listEl = $('#jm-list');
    listEl.innerHTML = '';
    if (!filtered.length) {
      listEl.innerHTML =
        '<div style="color:#94a3b8;padding:10px 2px">No matching products found on this view. Scroll down to load more SKUs, then tap <b>Rescan</b>.</div>';
      return;
    }

    for (const d of filtered) {
      const row = document.createElement('div');
      row.style.cssText = 'padding:6px 2px;border-bottom:1px solid #1e293b';
      const mrp = d.mrp && d.mrp > d.price ? ` <s style="color:#94a3b8">₹${d.mrp}</s>` : '';
      row.innerHTML =
        `<div style="font-weight:600;color:#e2e8f0">${d.title}</div>` +
        `<div style="color:#86efac;margin-top:2px">₹${d.price}${mrp} · ${d.off}% OFF · ` +
        `<a href="${d.url}" target="_blank" style="color:#93c5fd">open</a></div>`;
      listEl.append(row);
    }
  };

  $('#jm-kw').oninput = render;
  $('#jm-sort').onchange = (e) => {
    activeSort = e.target.value;
    render();
  };
  $('#jm-rescan').onclick = () => {
    allItems = scrapeDOM();
    render();
  };
  $('#jm-close').onclick = () => box.remove();
  $('#jm-csv').onclick = async () => {
    const filtered = getFiltered();
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      ['title', 'price', 'mrp', 'off_pct', 'url'],
      ...filtered.map((d) => [d.title, d.price, d.mrp ?? '', d.off, d.url]),
    ]
      .map((r) => r.map(esc).join(','))
      .join('\n');
    try {
      await navigator.clipboard.writeText(csv);
      alert(`Copied ${filtered.length} rows`);
    } catch {
      prompt('Copy CSV:', csv);
    }
  };

  render();
})();
