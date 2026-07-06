/**
 * link-role-skills.js
 *
 * Copies SKILL.md files from resources/skills/ into each role's skills/ subdirectory.
 * Run once after adding or updating skills:
 *   node scripts/link-role-skills.js
 */

const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const SKILLS_DIR = path.join(ROOT, 'resources', 'skills')
const ROLES_DIR = path.join(ROOT, 'resources', 'roles')
const MAPPING_FILE = path.join(ROOT, 'resources', 'role-skills.json')

if (!fs.existsSync(MAPPING_FILE)) {
  console.error('role-skills.json not found at', MAPPING_FILE)
  process.exit(1)
}

const mapping = JSON.parse(fs.readFileSync(MAPPING_FILE, 'utf-8'))

let copied = 0
let skipped = 0

for (const [roleId, skillIds] of Object.entries(mapping)) {
  const roleDir = path.join(ROLES_DIR, roleId)
  if (!fs.existsSync(roleDir)) {
    console.warn(`  [skip] Role directory not found: ${roleId}`)
    continue
  }

  const skillsTarget = path.join(roleDir, 'skills')
  if (!fs.existsSync(skillsTarget)) {
    fs.mkdirSync(skillsTarget, { recursive: true })
  }

  for (const skillId of skillIds) {
    const src = path.join(SKILLS_DIR, skillId, 'SKILL.md')
    const dest = path.join(skillsTarget, skillId, 'SKILL.md')

    if (!fs.existsSync(src)) {
      console.warn(`  [skip] Skill file not found: ${skillId}`)
      skipped++
      continue
    }

    const destDir = path.dirname(dest)
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true })
    }

    fs.copyFileSync(src, dest)
    copied++
  }

  console.log(`  [ok] ${roleId}: ${skillIds.length} skills linked`)
}

console.log(`\nDone. ${copied} skill files copied, ${skipped} skipped.`)
