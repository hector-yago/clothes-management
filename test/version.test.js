'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('src/app/version.ts coincide con la versión de package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'version.ts'), 'utf8');
  assert.strictEqual(/APP_VERSION = '([^']+)'/.exec(src)?.[1], pkg.version);
});
