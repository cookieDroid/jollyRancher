(() => {
  const ID = 'jm-deal-scanner';
  document.getElementById(ID)?.remove();

  const moneyList = (s) =>
    [...s.matchAll(/(?:₹|Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]+)?)/gi)]
      .map((m) => Number(m[1].replace(/,/g, '')))
      .filter((n) => Number.isFinite(n) && n > 0);

  const links = [...document.querySelectorAll('a[href*="/p/"]')];
  const seen = new Set();
  const items = [];

  for (const a of links) {
    const card =
      a.closest('li, article, [class*="plp"], [class*="product"], [class*="card"]') ||
      a.parentElement;
    if (!card || seen.has(card)) continue;
    seen.add(card);

    const text = (card.innerText || '').replace(/\s+/g, ' ').trim();
    const prices = moneyList(text);
    if (!prices.length) continue;

    const sorted = [...prices].sort((x, y) => x - y);
    const price = sorted[0];
    const mrp = sorted.length > 1 ? sorted[sorted.length - 1] : null;
    const offMatch = text.match(/(\d{1,2})\s*%\s*OFF/i);
    const off = offMatch
      ? Number(offMatch[1])
      : mrp && mrp > price
        ? Math.round(((mrp - price) / mrp) * 100)
        : 0;

    const title =
      (card.querySelector('h2, h3, [class*="name"], [class*="title"]')?.textContent ||
        a.getAttribute('title') ||
        a.textContent ||
        text)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 90);

    items.push({ title, price, mrp, off, url: a.href, card });
  }

  const deals = [...new Map(items.map((x) => [x.url, x])).values()].sort(
    (a, b) => b.off - a.off || a.price - b.price
  );

  const box = document.createElement('div');
  box.id = ID;
  box.style.cssText =
    'position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;max-height:55vh;' +
    'overflow:auto;background:#0f172a;color:#f8fafc;border:1px solid #334155;' +
    'border-radius:12px;padding:10px;font:12px/1.35 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45)';

  box.innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">' +
    '<strong>JioMart (' + deals.length + ')</strong>' +
    '<div style="display:flex;gap:6px;align-items:center">' +
    '<label>Min% <input id="jm-min" type="number" value="20" min="0" max="99" style="width:46px;color:#0f172a;border-radius:4px;border:0;padding:2px"></label>' +
    '<button id="jm-csv" style="background:#2563eb;color:#fff;border:0;border-radius:6px;padding:4px 8px">CSV</button>' +
    '<button id="jm-x" style="background:#334155;color:#fff;border:0;border-radius:6px;padding:4px 8px">×</button>' +
    '</div></div><div id="jm-list"></div>';

  document.body.append(box);

  const render = () => {
    const minOff = Number(document.getElementById('jm-min').value) || 0;
    const list = document.getElementById('jm-list');
    list.innerHTML = '';
    for (const d of deals) {
      const ok = d.off >= minOff;
      d.card.style.outline = ok ? '2px solid #22c55e' : '';
      if (!ok) continue;
      const row = document.createElement('div');
      row.style.cssText = 'padding:5px 0;border-top:1px solid #1e293b';
      row.innerHTML =
        '<div style="font-weight:600">' + d.title + '</div>' +
        '<div style="color:#86efac">' + d.off + '% OFF · ₹' + d.price +
        (d.mrp ? ' <s style="color:#94a3b8">₹' + d.mrp + '</s>' : '') +
        ' · <a href="' + d.url + '" style="color:#93c5fd">open</a></div>';
      list.append(row);
    }
  };

  document.getElementById('jm-min').oninput = render;
  document.getElementById('jm-x').onclick = () => box.remove();
  document.getElementById('jm-csv').onclick = async () => {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv = [['title','off_pct','price','mrp','url'], ...deals.map(d => [d.title,d.off,d.price,d.mrp??'',d.url])]
      .map(r => r.map(esc).join(',')).join('\n');
    try { await navigator.clipboard.writeText(csv); alert('CSV copied'); }
    catch { prompt('Copy CSV:', csv); }
  };

  render();
})();
