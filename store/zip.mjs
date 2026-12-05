// Packs dist/ into webside-<version>.zip for the Chrome Web Store.
// The manifest's `key` pins the extension ID for unpacked installs; the store assigns
// its own ID, so the key is left out of the package. public/manifest.json is not touched.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// The version lives in two files. A release that raised only one of them stops here.
const readVersion = (path) => JSON.parse(readFileSync(join(root, path), 'utf8')).version
const packageVersion = readVersion('package.json')
const manifestVersion = readVersion('public/manifest.json')
if (packageVersion !== manifestVersion) {
  console.error(`Version mismatch: package.json is ${packageVersion}, public/manifest.json is ${manifestVersion}. Raise both, then run again.`)
  process.exit(1)
}

const staging = mkdtempSync(join(tmpdir(), 'webside-store-'))

try {
  cpSync(join(root, 'dist'), staging, { recursive: true })

  const manifestPath = join(staging, 'manifest.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  delete manifest.key
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

  const out = join(root, `webside-${manifest.version}.zip`)
  rmSync(out, { force: true })
  execFileSync('zip', ['-qr', '-X', out, '.', '-x', '.DS_Store', '*/.DS_Store'], { cwd: staging })
  console.log(`${out} (version ${manifest.version}, key removed)`)
} finally {
  rmSync(staging, { recursive: true, force: true })
}
