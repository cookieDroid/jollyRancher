(() => {
  const OVERLAY_ID = 'jr-jiomart-filter-overlay';
  const existing = document.getElementById(OVERLAY_ID);
  if (existing) {
    existing.remove();
    return;
  }

  // Price buckets
  const BUCKETS = [
    { key: '1-10', label: '₹1–10', min: 1, max: 10 },
    { key: '11-25', label: '₹11–25', min: 11, max: 25 },
    { key: '26-50', label: '₹26–50', min: 26, max: 50 },
    { key: '51+', label: '₹51+', min: 51, max: Infinity }
  ];

  // Parse currently loaded product cards from the DOM
  function parseProducts() {
    const seen = new Set();
    const products = [];

    // JioMart renders product titles in <h5> inside cards
    const titleEls = document.querySelectorAll('h5');
    for (const h5 of titleEls) {
      const name = h5.textContent.trim();
      if (!name || name.length < 2) continue;

      // Walk up to find the card container containing a ₹ price
      let card = h5.parentElement;
      let depth = 0;
      while (card && depth < 5) {
        if (card.textContent.includes('₹') && card.querySelector('img')) break;
        card = card.parentElement;
        depth++;
      }
      if (!card) continue;

      // Extract the selling price (first ₹ amount found in the card)
      const priceMatches = [...card.textContent.matchAll(/₹\s*([\d,]+(?:\.\d{1,2})?)/g)];
      if (!priceMatches.length) continue;

      const price = parseFloat(priceMatches[0][1].replace(/,/g, ''));
      if (isNaN(price) || price <= 0) continue;

      const mrp = priceMatches.length > 1 ? parseFloat(priceMatches[1][1].replace(/,/g, '')) : null;
      const dedupeKey = `${name.toLowerCase()}|${price}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const linkEl = card.closest('a') || card.querySelector('a');
      const url = linkEl ? linkEl.href : null;

      products.push({ name, price, mrp, url });
    }

    return products.sort((a, b) => a.price - b.price);
  }

  // Group products by bucket
  function groupByBucket(products) {
    const grouped = { '1-10': [], '11-25': [], '26-50': [], '51+': [] };
    for (const p of products) {
      const bucket = BUCKETS.find(b => p.price >= b.min && p.price <= b.max);
      if (bucket) grouped[bucket.key].push(p);
    }
    return grouped;
  }

  // Create overlay UI
  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 999999;
    background: #fff; display: flex; flex-direction: column;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #111;
  `;

  overlay.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:#0c5273;color:#fff;">
      <strong style="font-size:15px;">JioMart Price Filter</strong>
      <div style="display:flex;gap:8px;align-items:center;">
        <button id="jr-load-more" style="background:#fff;color:#0c5273;border:none;border-radius:6px;padding:6px 10px;font-size:12px;font-weight:600;">Load More</button>
        <button id="jr-close" style="background:transparent;color:#fff;border:1px solid rgba(255,255,255,0.5);border-radius:6px;padding:5px 10px;font-size:13px;">✕</button>
      </div>
    </div>
    <div id="jr-tabs" style="display:flex;gap:6px;padding:10px 12px;border-bottom:1px solid #e5e7eb;overflow-x:auto;background:#f8fafc;"></div>
    <div style="padding:8px 12px;border-bottom:1px solid #f1f5f9;">
      <input id="jr-search" type="search" placeholder="Filter by product name..." style="width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;" />
    </div>
    <div id="jr-list" style="flex:1;overflow-y:auto;padding:8px 12px;"></div>
  `;

  document.body.appendChild(overlay);

  let activeBucket = '1-10';
  let searchTerm = '';

  function render() {
    const products = parseProducts();
    const grouped = groupByBucket(products);

    // Render tabs with counts
    const tabsEl = overlay.querySelector('#jr-tabs');
    tabsEl.innerHTML = '';
    for (const b of BUCKETS) {
      const count = grouped[b.key].length;
      const btn = document.createElement('button');
      const isActive = activeBucket === b.key;
      btn.textContent = `${b.label} (${count})`;
      btn.style.cssText = `
        flex: 1; white-space: nowrap; padding: 7px 10px; border-radius: 999px;
        border: 1px solid ${isActive ? '#0c5273' : '#cbd5e1'};
        background: ${isActive ? '#0c5273' : '#fff'};
        color: ${isActive ? '#fff' : '#334155'};
        font-size: 12px; font-weight: 600;
      `;
      btn.onclick = () => {
        activeBucket = b.key;
        render();
      };
      tabsEl.appendChild(btn);
    }

    // Filter active bucket by search term
    const items = grouped[activeBucket].filter(p =>
      !searchTerm || p.name.toLowerCase().includes(searchTerm)
    );

    const listEl = overlay.querySelector('#jr-list');
    if (!items.length) {
      listEl.innerHTML = `<div style="padding:24px 12px;text-align:center;color:#64748b;font-size:14px;">No products in this range yet. Tap <strong>Load More</strong> to scroll the page and fetch more.</div>`;
      return;
    }

    listEl.innerHTML = items.map(p => {
      const mrpHtml = p.mrp && p.mrp > p.price
        ? `<span style="text-decoration:line-through;color:#94a3b8;font-size:12px;margin-left:6px;">₹${p.mrp}</span>`
        : '';
      const titleHtml = p.url
        ? `<a href="${p.url}" target="_blank" style="color:#0f172a;text-decoration:none;font-weight:500;">${p.name}</a>`
        : `<span style="font-weight:500;">${p.name}</span>`;
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid #f1f5f9;">
          <div style="font-size:13px;line-height:1.35;">${titleHtml}</div>
          <div style="white-space:nowrap;font-size:14px;font-weight:700;color:#0c5273;">₹${p.price}${mrpHtml}</div>
        </div>
      `;
    }).join('');
  }

  overlay.querySelector('#jr-close').onclick = () => overlay.remove();
  overlay.querySelector('#jr-search').oninput = (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    render();
  };
  overlay.querySelector('#jr-load-more').onclick = async (e) => {
    const btn = e.target;
    btn.textContent = 'Loading...';
    btn.disabled = true;
    // Scroll down in steps to trigger JioMart's infinite scroll
    for (let i = 0; i < 4; i++) {
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise(r => setTimeout(r, 900));
    }
    btn.textContent = 'Load More';
    btn.disabled = false;
    render();
  };

  render();
})();