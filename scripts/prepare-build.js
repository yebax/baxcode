const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const args = process.argv.slice(2)
let platform = ''
let arch = ''

for (const arg of args) {
  if (arg.startsWith('--platform=')) platform = arg.split('=')[1]
  if (arg.startsWith('--arch=')) arch = arg.split('=')[1]
}

if (!platform || !arch) {
  console.error('Usage: node scripts/prepare-build.js --platform=<win|linux> --arch=<x64|arm64>')
  process.exit(1)
}

const rootDir = path.join(__dirname, '..')

// ─── Step 1: Copy platform runtime ───────────────────────────────
const sourceDir = path.join(rootDir, 'resources', 'runtime', `${platform}-${arch}`)
const targetDir = path.join(rootDir, 'cli-tools', 'runtime')

if (!fs.existsSync(sourceDir)) {
  console.error(`Source runtime not found: ${sourceDir}`)
  console.error('Available runtimes:')
  const runtimesDir = path.join(rootDir, 'resources', 'runtime')
  if (fs.existsSync(runtimesDir)) {
    fs.readdirSync(runtimesDir).forEach(d => console.error(`  ${d}`))
  }
  process.exit(1)
}

// Clean and recreate target runtime directory
if (fs.existsSync(targetDir)) {
  fs.rmSync(targetDir, { recursive: true })
}
fs.mkdirSync(targetDir, { recursive: true })

const files = fs.readdirSync(sourceDir)
for (const file of files) {
  const src = path.join(sourceDir, file)
  const dest = path.join(targetDir, file)
  fs.copyFileSync(src, dest)
  if (platform !== 'win') {
    try { fs.chmodSync(dest, 0o755) } catch {}
  }
  console.log(`  Copied runtime: ${file}`)
}

console.log(`Runtime prepared for ${platform}-${arch} (${files.length} files)`)

// ─── Step 2: Filter cli-tools based on tools.json ────────────────
const toolsJsonPath = path.join(rootDir, 'resources', 'tools.json')
const toolsConfig = JSON.parse(fs.readFileSync(toolsJsonPath, 'utf-8'))

// Mapping: tools.json key -> cli-tools files/directories to include
const toolFilesMap = {
  'claude-code': ['claude-code'],
  'codex':       ['codex-cli'],
  'gemini-cli':  ['gemini-cli'],
  'qwen-code':   ['qwen-code'],
  'kimi-cli':    ['kimi-code'],
  'codebuddy':   ['codebuddy-cli'],
  'hermes':      ['hermes.exe'],
  'opencode':    ['opencode.exe'],
  'aoe-code':    ['aoe-code.exe'],
  'cline':       ['cline'],
  'mimo-code':   ['mimo-code'],
  'ark-cli':     ['ark-cli']
}

const cliToolsDir = path.join(rootDir, 'cli-tools')
const stagingDir = path.join(rootDir, 'cli-tools-staging')

// Clean staging directory
if (fs.existsSync(stagingDir)) {
  fs.rmSync(stagingDir, { recursive: true })
}
fs.mkdirSync(stagingDir, { recursive: true })

// Always copy runtime
const runtimeSrc = path.join(cliToolsDir, 'runtime')
const runtimeDest = path.join(stagingDir, 'runtime')
if (fs.existsSync(runtimeSrc)) {
  fs.cpSync(runtimeSrc, runtimeDest, { recursive: true })
  console.log('  Copied: runtime/')
}

let totalTools = 0
let skippedTools = 0

for (const [toolKey, enabled] of Object.entries(toolsConfig)) {
  if (toolKey === 'shell') continue // shell is not a CLI tool

  const toolFiles = toolFilesMap[toolKey]
  if (!toolFiles) {
    console.warn(`  Warning: No file mapping for tool "${toolKey}", skipping`)
    continue
  }

  if (!enabled) {
    skippedTools++
    console.log(`  Skipped (disabled): ${toolKey}`)
    continue
  }

  totalTools++
  for (const itemName of toolFiles) {
    const src = path.join(cliToolsDir, itemName)
    const dest = path.join(stagingDir, itemName)

    if (!fs.existsSync(src)) {
      console.warn(`  Warning: ${itemName} not found in cli-tools/`)
      continue
    }

    const stat = fs.statSync(src)
    if (stat.isDirectory()) {
      // Use PowerShell on Windows to properly handle pnpm symlinks/junctions
      // fs.cpSync has bugs with pnpm's junction points on Windows
      if (process.platform === 'win32') {
        execSync(`powershell -Command "Copy-Item -Path '${src}' -Destination '${dest}' -Recurse -Force"`, { stdio: 'pipe' })
      } else {
        fs.cpSync(src, dest, { recursive: true })
      }
    } else {
      fs.copyFileSync(src, dest)
    }
    console.log(`  Copied: ${itemName}`)
  }
}

// ─── Step 2b: Fix native binary dependencies for pnpm tools ────
// Some tools (codex, claude) use require.resolve() to find platform-specific
// native binaries. With pnpm, these are in .pnpm/ and symlinks may break
// after packaging. We copy the native packages into the correct locations.
console.log('\nFixing native binary dependencies...')

const nativeFixes = [
  {
    dir: 'codex-cli',
    pkg: '@openai/codex-win32-x64',
    srcInPnpm: '.pnpm/@openai+codex@0.135.0/node_modules/@openai/codex-win32-x64',
    destInNm: '@openai/codex-win32-x64'
  },
  {
    dir: 'codex-cli',
    pkg: '@openai/codex',
    srcInPnpm: '.pnpm/@openai+codex@0.135.0/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64',
    destInNm: '@openai/codex/node_modules/@openai/codex-win32-x64'
  }
]

for (const fix of nativeFixes) {
  const stagingNm = path.join(stagingDir, fix.dir, 'node_modules')
  const srcPath = path.join(stagingNm, fix.srcInPnpm)
  const destPath = path.join(stagingNm, fix.destInNm)

  if (fs.existsSync(srcPath) && !fs.existsSync(destPath)) {
    fs.mkdirSync(path.dirname(destPath), { recursive: true })
    fs.cpSync(srcPath, destPath, { recursive: true })
    console.log(`  Fixed: ${fix.dir}/${fix.pkg}`)
  }
}

// ─── Step 3: Prune node_modules to reduce package size ─────────
console.log('\nPruning node_modules...')
let savedBytes = 0

const prunePatterns = [
  '**/*.d.ts',
  '**/*.d.ts.map',
  '**/*.js.map',
  '**/*.tsbuildinfo',
  '**/CHANGELOG.md',
  '**/CHANGES.md',
  '**/HISTORY.md',
  '**/.github/**',
  '**/.husky/**',
  '**/test/**',
  '**/tests/**',
  '**/__tests__/**',
  '**/examples/**',
  '**/docs/**',
  '**/.eslintrc*',
  '**/.prettierrc*',
  '**/tsconfig*.json',
  '**/.npmignore',
  '**/.gitignore',
  '**/Makefile',
  '**/Gruntfile*',
  '**/Jenkinsfile',
]

function pruneDir(dir) {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (['test', 'tests', '__tests__', 'examples', 'docs', '.github', '.husky'].includes(entry.name)) {
        const size = getDirSize(fullPath)
        fs.rmSync(fullPath, { recursive: true, force: true })
        savedBytes += size
      } else {
        pruneDir(fullPath)
      }
    } else {
      if (entry.name.endsWith('.d.ts') || entry.name.endsWith('.d.ts.map') ||
          entry.name.endsWith('.js.map') || entry.name.endsWith('.tsbuildinfo') ||
          (entry.name.startsWith('CHANGELOG') && entry.name.endsWith('.md')) ||
          (entry.name.startsWith('CHANGES') && entry.name.endsWith('.md')) ||
          entry.name === '.eslintrc' || entry.name === '.prettierrc' ||
          entry.name === '.npmignore' || entry.name === '.gitignore' ||
          entry.name === 'Makefile' || entry.name === 'Gruntfile.js' ||
          entry.name === 'Jenkinsfile') {
        savedBytes += fs.statSync(fullPath).size
        fs.unlinkSync(fullPath)
      }
    }
  }
}

function getDirSize(dir) {
  let size = 0
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name)
      if (entry.isDirectory()) size += getDirSize(p)
      else size += fs.statSync(p).size
    }
  } catch {}
  return size
}

for (const item of fs.readdirSync(stagingDir)) {
  const nmDir = path.join(stagingDir, item, 'node_modules')
  if (fs.existsSync(nmDir)) {
    pruneDir(nmDir)
  }
}

console.log(`Pruned ${(savedBytes / 1024 / 1024).toFixed(1)} MB of unnecessary files`)

// ─── Step 4: Reinstall tools with npm for flat node_modules ────
// pnpm's .pnpm store and symlinks cause issues when packaging.
// We delete node_modules and reinstall with npm for a flat structure.
console.log('\nReinstalling with npm for flat node_modules...')

const toolPkgMap = {
  'claude-code': '@anthropic-ai/claude-code',
  'codex-cli': '@openai/codex',
  'kimi-code': '@moonshot-ai/kimi-code',
  'gemini-cli': '@google/gemini-cli',
  'qwen-code': '@qwen-code/qwen-code',
  'codebuddy-cli': '@tencent-ai/codebuddy-code',
  'cline': 'cline',
  'mimo-code': '@mimo-ai/cli',
}

let npmSavedBytes = 0

for (const [dir, pkg] of Object.entries(toolPkgMap)) {
  const toolDir = path.join(stagingDir, dir)
  if (!fs.existsSync(toolDir)) continue

  // Skip npm reinstall for tools that need pnpm structure or have native binary postinstall
  const skipNpmReinstall = ['cline', 'mimo-code', 'kimi-code', 'claude-code', 'codex-cli']
  if (skipNpmReinstall.includes(dir)) {
    const nmDir = path.join(toolDir, 'node_modules')
    const newSize = fs.existsSync(nmDir) ? getDirSize(nmDir) : 0
    console.log(`  ${dir}: ${(newSize / 1024 / 1024).toFixed(1)} MB (kept pnpm)`)
    continue
  }

  const nmDir = path.join(toolDir, 'node_modules')
  const oldSize = fs.existsSync(nmDir) ? getDirSize(nmDir) : 0

  // Read version from package.json dependencies BEFORE deleting
  let version = 'latest'
  const toolPkgJsonPath = path.join(toolDir, 'package.json')
  if (fs.existsSync(toolPkgJsonPath)) {
    try {
      const toolPkg = JSON.parse(fs.readFileSync(toolPkgJsonPath, 'utf-8'))
      const depVersion = toolPkg.dependencies?.[pkg]
      if (depVersion) {
        version = depVersion
      }
    } catch {}
  }

  // Remove existing node_modules
  if (fs.existsSync(nmDir)) {
    fs.rmSync(nmDir, { recursive: true, force: true })
  }

  // Remove pnpm files
  for (const f of ['pnpm-lock.yaml', '.pnpm-workspace-state-v1.json']) {
    const fp = path.join(toolDir, f)
    if (fs.existsSync(fp)) fs.unlinkSync(fp)
  }

  // Ensure package.json exists
  const toolPkgJson = path.join(toolDir, 'package.json')
  if (!fs.existsSync(toolPkgJson)) {
    fs.writeFileSync(toolPkgJson, '{}')
  }

  // Reinstall with npm for flat node_modules
  const ignoreScripts = true
  try {
    const npmArgs = `npm install ${pkg}@${version} --no-save${ignoreScripts ? ' --ignore-scripts' : ''}`
    try {
      execSync(npmArgs, {
        cwd: toolDir,
        stdio: 'pipe',
        timeout: 180000
      })
    } catch (npmErr) {
      // npm install failed, try without version pinning
      console.warn(`  npm install ${pkg}@${version} failed, trying latest...`)
      execSync(`npm install ${pkg}@latest --no-save${ignoreScripts ? ' --ignore-scripts' : ''}`, {
        cwd: toolDir,
        stdio: 'pipe',
        timeout: 180000
      })
    }

    const newSize = fs.existsSync(nmDir) ? getDirSize(nmDir) : 0
    const saved = oldSize - newSize
    if (saved > 0) npmSavedBytes += saved
    console.log(`  ${dir}: ${(newSize / 1024 / 1024).toFixed(1)} MB (was ${(oldSize / 1024 / 1024).toFixed(1)} MB)`)
  } catch (e) {
    console.warn(`  Warning: npm install failed for ${dir}: ${e.message.slice(0, 100)}`)
  }
}

console.log(`\nnpm dedup saved: ${(npmSavedBytes / 1024 / 1024).toFixed(1)} MB`)
console.log(`\nTotal saved: ${((savedBytes + npmSavedBytes) / 1024 / 1024).toFixed(1)} MB`)
console.log(`\nTools included: ${totalTools}, skipped: ${skippedTools}`)
console.log(`Staging directory: ${stagingDir}`)
