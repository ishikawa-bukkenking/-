// HTMLをA4横のPDFにする(使い方: node pdf_print.mjs <chrome> <html> <pdf>)
const { chromium } = await import(new URL('../node_modules/playwright-core/index.mjs', import.meta.url).href);
const [exe, html, pdf] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] }), p = await b.newPage({ viewport: { width: 1280, height: 900 } });
await p.goto('file://' + html); await p.waitForTimeout(800);
await p.pdf({ path: pdf, format: 'A4', landscape: true, printBackground: true });
await b.close();
