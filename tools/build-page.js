// Builds one self-contained HTML file (dist/sugarslope.html) with the
// styles and scripts inlined, for sharing or hosting as a single page.
'use strict';
const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

function build() {
  let html = read('index.html');
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) => '<style>\n' + read(href) + '</style>');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    const code = read(src).replace(/<\/script/gi, '<\\/script');
    return '<script>\n' + code + '</script>';
  });
  return html;
}

if (require.main === module) {
  const out = path.join(rootDir, 'dist', 'sugarslope.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, build());
  console.log('Wrote ' + path.relative(rootDir, out));
}

module.exports = { build };
