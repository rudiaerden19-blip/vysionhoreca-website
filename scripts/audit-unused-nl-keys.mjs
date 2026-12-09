#!/usr/bin/env node
/**
 * Schat ongebruikte leaf-keys in messages/nl.json.
 * Geen harde garantie bij dynamische t()-keys — review "likely unused" voor delete.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const nlPath = path.join(root, 'messages/nl.json')

const SCAN_DIRS = ['src', 'apps/vysion-print-agent', 'scripts']
const SCAN_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'])

const SECTOR_PAGE_KEYS = ['bakkerij', 'cafe', 'frituur', 'kebab', 'kapper', 'retail']
const SECTOR_PAGE_SUFFIXES = [
  'h1',
  'intro',
  'ownership24',
  'imageAlt',
  'body1',
  'body2',
  'cta',
]
const HARDWARE_BEEST_SUFFIXES = [
  'title',
  'specProcessor',
  'specMemory',
  'specScreens',
  'specIncluded',
  'blackVariantTitle',
  'demoCta',
]
const CONNECTED_MODULE_KEYS = [
  'kassa',
  'onlineBestelsysteem',
  'reservatieSysteem',
  'website',
  'personeel',
  'voorraad',
  'keukenSchermen',
  'rapporten',
  'bedrijfsAnalyse',
]

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next') continue
      walk(full, out)
    } else if (SCAN_EXT.has(path.extname(name))) {
      out.push(full)
    }
  }
  return out
}

function flattenLeaves(obj, prefix = '') {
  const leaves = []
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return leaves
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      leaves.push(...flattenLeaves(v, p))
    } else {
      leaves.push(p)
    }
  }
  return leaves
}

function collectCorpus() {
  const files = SCAN_DIRS.flatMap((d) => walk(path.join(root, d)))
  return files.map((f) => fs.readFileSync(f, 'utf8')).join('\n')
}

function addUsed(set, key) {
  if (key && !key.includes('${')) set.add(key)
}

function extractExplicitKeys(corpus) {
  const used = new Set()

  const tStatic =
    /\bt\s*\(\s*['"`]([a-zA-Z][a-zA-Z0-9_.]*)['"`]/g
  let m
  while ((m = tStatic.exec(corpus))) addUsed(used, m[1])

  const labelKeys =
    /(?:labelKey|titleKey|descKey|diagramAriaKey|subtitleQuestionKey|subtitleVysionLineKey|subtitlePoint1Key|subtitlePoint2Key|subtitlePoint3Key|subtitleClosingKey)\s*:\s*['"]([a-zA-Z0-9_.]+)['"]/g
  while ((m = labelKeys.exec(corpus))) {
    const v = m[1]
    if (v.includes('.')) addUsed(used, v)
  }

  const smIds = /id:\s*['"](sm_[a-zA-Z0-9_]+)['"]/g
  while ((m = smIds.exec(corpus))) addUsed(used, `adminHamburger.items.${m[1]}`)

  const rowKeys = /rowKey:\s*['"]([a-zA-Z0-9_]+)['"]/g
  while ((m = rowKeys.exec(corpus))) addUsed(used, `adminHamburger.rows.${m[1]}`)

  // const base = 'sectorPages.hardwareBeest'
  const constBase = /const\s+\w+\s*=\s*['"]([a-zA-Z][a-zA-Z0-9_.]*)['"]/g
  while ((m = constBase.exec(corpus))) {
    const v = m[1]
    if (v.startsWith('sectorPages.') || v.startsWith('admin') || v.includes('.')) {
      addUsed(used, v)
    }
  }

  // Hardcoded dynamic expansions (SectorSeoPage, HardwareBeest, ConnectedSystemHub)
  addUsed(used, 'sectorPages.breadcrumb')
  for (const sk of SECTOR_PAGE_KEYS) {
    for (const suf of SECTOR_PAGE_SUFFIXES) addUsed(used, `sectorPages.${sk}.${suf}`)
  }
  for (const suf of HARDWARE_BEEST_SUFFIXES) addUsed(used, `sectorPages.hardwareBeest.${suf}`)
  for (const mk of CONNECTED_MODULE_KEYS) {
    addUsed(used, `connectedSystemHub.modules.${mk}`)
  }
  const hubStatic = [
    'connectedSystemHub.title',
    'connectedSystemHub.diagramAria',
    'connectedSystemHub.subtitleQuestion',
    'connectedSystemHub.subtitleVysionLine',
    'connectedSystemHub.subtitlePoint1',
    'connectedSystemHub.subtitlePoint2',
    'connectedSystemHub.subtitlePoint3',
    'connectedSystemHub.subtitleClosing',
    'connectedSystemHub.subtitleModulesToggle',
    'connectedSystemHub.centerLabel',
  ]
  hubStatic.forEach((k) => addUsed(used, k))

  // resellersPage.${benefit.titleKey}
  for (let i = 1; i <= 6; i++) {
    addUsed(used, `resellersPage.benefit${i}Title`)
    addUsed(used, `resellersPage.benefit${i}Desc`)
  }

  const rkKey = /\brk\(\s*['"`]([^'"`${}]+)['"`]/g
  while ((m = rkKey.exec(corpus))) addUsed(used, `reservationKassa.${m[1]}`)

  const RES_STATUSES = [
    'PENDING',
    'CONFIRMED',
    'CHECKED_IN',
    'COMPLETED',
    'NO_SHOW',
    'CANCELLED',
    'WAITLIST',
  ]
  for (const s of RES_STATUSES) addUsed(used, `reservationKassa.status_${s}`)
  for (let i = 0; i < 12; i++) addUsed(used, `reservationKassa.month_${i}`)
  for (let i = 0; i < 7; i++) addUsed(used, `reservationKassa.weekday_${i}`)

  const storyKey = /key:\s*['"]([a-z]+)['"]/g
  const storyKeys = new Set()
  while ((m = storyKey.exec(corpus))) storyKeys.add(m[1])
  for (const sk of storyKeys) {
    for (const suf of ['name', 'metricHighlight', 'metricDetail', 'credibility']) {
      addUsed(used, `liveDemo.successStories.${sk}.${suf}`)
    }
  }
  addUsed(used, 'liveDemo.clientsLead')

  // Full key substring (langere keys alleen — minder ruis)
  return { used, corpus }
}

function topLevel(key) {
  return key.split('.')[0]
}

function main() {
  const messages = JSON.parse(fs.readFileSync(nlPath, 'utf8'))
  const leaves = flattenLeaves(messages)
  const { used: explicit, corpus } = extractExplicitKeys(collectCorpus())

  // Substring: leaf key komt letterlijk voor in broncode
  const substringUsed = new Set()
  for (const leaf of leaves) {
    if (leaf.length < 12 || leaf.split('.').length < 2) continue
    if (corpus.includes(leaf)) substringUsed.add(leaf)
  }

  const used = new Set([...explicit, ...substringUsed])

  const unused = leaves.filter((k) => !used.has(k))
  const byRoot = new Map()
  for (const k of unused) {
    const r = topLevel(k)
    byRoot.set(r, (byRoot.get(r) ?? 0) + 1)
  }

  const sortedRoots = [...byRoot.entries()].sort((a, b) => b[1] - a[1])

  console.log('=== nl.json key audit ===\n')
  console.log(`Leaf keys totaal:     ${leaves.length}`)
  console.log(`Waarschijnlijk gebruikt: ${used.size}`)
  console.log(`Waarschijnlijk ONGEBRUIKT: ${unused.length}`)
  console.log(
    `Geschatte regels (±1 per leaf): ~${unused.length} (json ~${((unused.length / leaves.length) * 100).toFixed(1)}% van leaves)\n`,
  )

  console.log('Top ongebruikte namespaces (aantal leaves):')
  for (const [r, n] of sortedRoots.slice(0, 25)) {
    console.log(`  ${String(n).padStart(5)}  ${r}`)
  }

  const reportPath = path.join(root, 'docs/audit-unused-nl-keys.txt')
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  const lines = [
    `# Generated ${new Date().toISOString()}`,
    `# Review before delete — dynamic t() can miss keys.`,
    `# Total unused leaves: ${unused.length}`,
    '',
    ...sortedRoots.map(([r, n]) => `## ${r} (${n})`),
    '',
  ]
  for (const [r] of sortedRoots) {
    const group = unused.filter((k) => topLevel(k) === r).sort()
    if (!group.length) continue
    lines.push(`## ${r}`)
    lines.push(...group.map((k) => k))
    lines.push('')
  }
  fs.writeFileSync(reportPath, lines.join('\n'))
  console.log(`\nVolledige lijst: ${path.relative(root, reportPath)}`)
}

main()