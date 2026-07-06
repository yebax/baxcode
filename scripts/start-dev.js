const { spawn, execSync } = require('child_process')
const net = require('net')

// Find available port
function findAvailablePort(startPort) {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.listen(startPort, () => {
      const port = server.address().port
      server.close(() => resolve(port))
    })
    server.on('error', () => {
      // Port in use, try next
      resolve(findAvailablePort(startPort + 1))
    })
  })
}

async function main() {
  try {
    // Find available port starting from 3000
    const port = await findAvailablePort(3000)
    console.log(`Using port: ${port}`)

    // Set environment variable
    process.env.ELECTRON_RENDERER_URL = `http://localhost:${port}`

    // Start vite with specific port
    const vite = spawn('pnpm', ['vite', '--port', port.toString(), '--strictPort'], {
      stdio: 'inherit',
      shell: true,
      env: process.env
    })

    vite.on('error', (err) => {
      console.error('Failed to start vite:', err)
      process.exit(1)
    })

    vite.on('close', (code) => {
      process.exit(code || 0)
    })

    // Handle process termination
    process.on('SIGINT', () => {
      vite.kill('SIGINT')
    })

    process.on('SIGTERM', () => {
      vite.kill('SIGTERM')
    })

  } catch (err) {
    console.error('Error:', err)
    process.exit(1)
  }
}

main()
