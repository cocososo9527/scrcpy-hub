import { build, createServer } from 'vite'
import { resolve as pathResolve } from 'path'
import { existsSync, watch } from 'fs'
import { spawn, ChildProcess } from 'child_process'

let electronProcess: ChildProcess | null = null

async function startRenderer() {
  const server = await createServer({
    configFile: pathResolve(__dirname, '../vite.config.ts'),
    mode: 'development',
  })
  await server.listen()
  const address = server.httpServer?.address()
  if (address && typeof address === 'object') {
    process.env.VITE_DEV_SERVER_URL = `http://localhost:${address.port}`
  }
  return server
}

async function buildMain() {
  await build({
    configFile: pathResolve(__dirname, '../vite.main.config.ts'),
    mode: 'development',
  })
}

async function buildPreload() {
  await build({
    configFile: pathResolve(__dirname, '../vite.preload.config.ts'),
    mode: 'development',
  })
}

function startElectron() {
  if (electronProcess) {
    electronProcess.kill()
  }

  const mainPath = pathResolve(__dirname, '../dist/main/index.js')
  console.log(`Launching Electron: ${mainPath}`)

  // 使用 npx electron 启动，确保正确加载 Electron 运行时
  electronProcess = spawn('npx', ['electron', mainPath], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'development',
    },
    shell: true,
  })

  electronProcess.on('close', (code) => {
    if (code !== null) {
      console.log(`Electron exited with code ${code}`)
      process.exit(code)
    }
  })
}

/**
 * 监听源文件变更，自动重建并重启 Electron
 */
function watchSourceFiles() {
  const srcDir = pathResolve(__dirname, '../src/main')
  const preloadDir = pathResolve(__dirname, '../src/preload')

  let debounceTimer: NodeJS.Timeout | null = null

  const rebuildAndRestart = (label: string) => {
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = setTimeout(async () => {
      console.log(`\n[${label}] File changed, rebuilding...`)
      try {
        await buildMain()
        await buildPreload()
        startElectron()
      } catch (err) {
        console.error('Rebuild failed:', err)
      }
    }, 300)
  }

  watch(srcDir, { recursive: true }, (eventType, filename) => {
    if (filename) rebuildAndRestart('main')
  })

  watch(preloadDir, { recursive: true }, (eventType, filename) => {
    if (filename) rebuildAndRestart('preload')
  })

  console.log('Watching for file changes in src/main and src/preload...')
}

async function main() {
  console.log('Starting scrcpy-hub in development mode...')

  // 启动渲染进程 dev server
  await startRenderer()

  // 首次构建主进程和预加载脚本
  await Promise.all([buildMain(), buildPreload()])

  // 确认产物存在
  const mainJs = pathResolve(__dirname, '../dist/main/index.js')
  if (!existsSync(mainJs)) {
    console.error(`Build output not found: ${mainJs}`)
    process.exit(1)
  }

  // 启动 Electron
  startElectron()

  // 监听源文件变更
  watchSourceFiles()

  console.log('Development server started!')
}

main().catch((err) => {
  console.error('Failed to start:', err)
  process.exit(1)
})
