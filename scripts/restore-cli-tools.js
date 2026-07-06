const fs = require('fs')
const path = require('path')

const rootDir = path.join(__dirname, '..')
const cliToolsDir = path.join(rootDir, 'cli-tools')
const backupDir = path.join(rootDir, 'cli-tools-original')

// Remove the staging-based cli-tools
if (fs.existsSync(cliToolsDir)) {
  fs.rmSync(cliToolsDir, { recursive: true })
}

// Restore original cli-tools
if (fs.existsSync(backupDir)) {
  fs.renameSync(backupDir, cliToolsDir)
  console.log('Restored cli-tools-original -> cli-tools')
} else {
  console.warn('No cli-tools-original backup found')
}

// Clean up staging if it still exists
const stagingDir = path.join(rootDir, 'cli-tools-staging')
if (fs.existsSync(stagingDir)) {
  fs.rmSync(stagingDir, { recursive: true })
}
