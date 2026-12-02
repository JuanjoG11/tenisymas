const fs = require('fs');
const path = require('path');

function auditHtml(file) {
  const h = fs.readFileSync(file, 'utf8');
  const imgs = [...h.matchAll(/<img[^>]+>/gi)].map(tag => {
    const src = (tag[0].match(/src=['"]([^'"]+)['"]/i) || [])[1];
    const loading = (tag[0].match(/loading=['"]([^'"]+)['"]/i) || [])[1] || 'eager';
    return { src, loading };
  }).filter(x => x.src && !x.src.startsWith('http') && !x.src.startsWith('data:'));

  const bgs = [...h.matchAll(/(?:data-bg|background-image:\s*url\()['"]?([^'")\s]+)['"]?/gi)]
    .map(m => m[1])
    .filter(s => !s.startsWith('http') && !s.startsWith('data:'));

  const vids = [...h.matchAll(/<(?:video|source)[^>]+src=['"]([^'"]+)['"]/gi)]
    .map(m => m[1]);

  let eagerKB = 0, lazyKB = 0, bgKB = 0;
  const heavy = [];
  for (const im of imgs) {
    const p = im.src.split('?')[0];
    if (fs.existsSync(p)) {
      const kb = Math.round(fs.statSync(p).size / 1024);
      if (im.loading === 'lazy') lazyKB += kb;
      else eagerKB += kb;
      if (kb > 150) heavy.push({ type: `img(${im.loading})`, src: p, kb });
    }
  }
  for (const bg of bgs) {
    const p = bg.split('?')[0];
    if (fs.existsSync(p)) {
      const kb = Math.round(fs.statSync(p).size / 1024);
      bgKB += kb;
      if (kb > 150) heavy.push({ type: 'bg', src: p, kb });
    }
  }
  for (const v of vids) {
    const p = v.split('?')[0];
    if (fs.existsSync(p)) {
      const kb = Math.round(fs.statSync(p).size / 1024);
      heavy.push({ type: 'video', src: p, kb });
    }
  }
  heavy.sort((a, b) => b.kb - a.kb);
  console.log(`\n=== ${file} ===`);
  console.log(`Imgs: ${imgs.length} (eager: ${eagerKB} KB, lazy: ${lazyKB} KB), BGs: ${bgs.length} (${bgKB} KB), Videos: ${vids.length}`);
  console.log('Heavy (>150KB):', heavy.slice(0, 15));
}

['index.html', 'collections.html', 'busos.html', 'buritica.html', 'checkout.html'].forEach(f => {
  if (fs.existsSync(f)) auditHtml(f);
});

const ih = fs.readFileSync('index.html', 'utf8');
const allBgs = [...ih.matchAll(/data-bg=['"]([^'"]+)['"]/gi)].map(m => m[1]);
console.log('\nindex.html data-bg total:', allBgs.length, 'unique:', new Set(allBgs).size);
console.log('Sample data-bg:', [...new Set(allBgs)].slice(0, 10));

