#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const catalogDir = path.join(root, 'Catalogo');
const outFile = path.join(catalogDir, 'manifest.json');

function walkDir(dir, base) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'manifest.json') continue; // skip manifest files
    const full = path.join(dir, entry.name);
    const rel = base ? path.join(base, entry.name) : entry.name;
    if (entry.isDirectory()) {
      results.push(...walkDir(full, rel));
    } else if (entry.isFile()) {
      // normalize to posix slashes for the web
      results.push(rel.split(path.sep).join('/'));
    }
  }
  return results;
}

try {
  if (!fs.existsSync(catalogDir)) {
    console.error('Catalogo directory not found:', catalogDir);
    process.exit(1);
  }

  const files = walkDir(catalogDir, '');
  fs.writeFileSync(outFile, JSON.stringify(files, null, 2), 'utf8');
  console.log('Catalog manifest generated:', outFile, '(' + files.length + ' files)');
} catch (err) {
  console.error('Error generating catalog manifest:', err);
  process.exit(1);
}
