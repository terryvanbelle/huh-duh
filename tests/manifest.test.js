import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');

test('manifest.json is valid Manifest V3 and all referenced assets exist', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8');
  const manifest = JSON.parse(raw);

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'Huh? Duh!');
  assert.ok(
    manifest.description.length <= 132,
    `Manifest description exceeds CWS 132-char limit (${manifest.description.length})`
  );
  assert.equal(manifest.background.type, 'module');

  const filesToCheck = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.options_page,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    ...manifest.content_scripts.flatMap((cs) => [...(cs.js || []), ...(cs.css || [])])
  ];

  for (const relPath of filesToCheck) {
    const abs = path.join(ROOT, relPath);
    assert.ok(fs.existsSync(abs), `Missing file referenced in manifest.json: ${relPath}`);
  }
});
