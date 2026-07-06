import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron'
import electronRenderer from 'vite-plugin-electron-renderer'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    electron([
      {
        entry: 'electron/main/index.ts',
        vite: {
          resolve: {
            // Prefer TypeScript source so stale tsc .js artifacts never shadow edits.
            extensions: ['.mjs', '.ts', '.js', '.jsx', '.tsx', '.json']
          },
          build: {
            outDir: 'dist-electron/main',
            rollupOptions: {
              external: [
                'electron',
                'node-pty',
                'electron/main',
                'electron/common'
              ]
            }
          }
        }
      },
      {
        entry: 'electron/preload/index.ts',
        onstart(args) {
          args.reload()
        },
        vite: {
          resolve: {
            extensions: ['.mjs', '.ts', '.js', '.jsx', '.tsx', '.json']
          },
          build: {
            outDir: 'dist-electron/preload',
            rollupOptions: {
              external: ['electron']
            }
          }
        }
      }
    ]),
    electronRenderer()
  ],
  resolve: {
    // Prefer TypeScript source so stale compiled .js artifacts never shadow edits.
    extensions: ['.mjs', '.ts', '.js', '.jsx', '.tsx', '.json'],
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  }
})
