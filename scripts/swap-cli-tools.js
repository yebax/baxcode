const fs = require('fs')
const path = require('path')

const rootDir = path.join(__dirname, '..')
const cliToolsDir = path.join(rootDir, 'cli-tools')
const stagingDir = path.join(rootDir, 'cli-tools-staging')
const backupDir = path.join(rootDir, 'cli-tools-original')

if (!fs.existsSync(stagingDir)) {
  console.error('cli-tools-staging not found, run prepare-build.js first')
  process.exit(1)
}

// Backup original cli-tools
if (fs.existsSync(cliToolsDir)) {
  if (fs.existsSync(backupDir)) {
    fs.rmSync(backupDir, { recursive: true })
  }
  fs.renameSync(cliToolsDir, backupDir)
  console.log('Backed up cli-tools -> cli-tools-original')
}

// Rename staging to cli-tools
fs.renameSync(stagingDir, cliToolsDir)
console.log('Swapped cli-tools-staging -> cli-tools')
