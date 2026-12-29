(() => {
  const pLinks = [...document.querySelectorAll('a[href*="/p/"]')];
  const sample = pLinks.slice(0, 3).map(a => ({
    href: a.getAttribute('href'),
    text: (a.closest('li,article,div')?.innerText || '').replace(/\s+/g, ' ').slice(0, 140)
  }));
  console.log({
    totalLinks: document.querySelectorAll('a[href]').length,
    pLinks: pLinks.length,
    rupeeMatches: (document.body.innerText.match(/₹|Rs\.?|INR/gi) || []).length,
    sample
  });
})();
