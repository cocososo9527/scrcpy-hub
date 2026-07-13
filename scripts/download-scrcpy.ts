/**
 * 下载 scrcpy 到 resources/scrcpy/ 目录
 * - 优先直连 GitHub 下载
 * - 失败时自动使用本地 7890 端口代理重试
 *
 * scrcpy-win64 发布包已包含 adb.exe，无需单独下载
 */

import { createWriteStream, existsSync, mkdirSync, rmSync } from 'fs'
import { resolve, join } from 'path'
import { pipeline } from 'stream/promises'
import { execSync } from 'child_process'

const VERSION = 'v4.0'
const FILENAME = `scrcpy-win64-${VERSION}.zip`
const DOWNLOAD_URL = `https://github.com/Genymobile/scrcpy/releases/download/${VERSION}/${FILENAME}`
const PROXY_URL = 'http://127.0.0.1:7890'

const PROJECT_ROOT = resolve(__dirname, '..')
const RESOURCES_DIR = join(PROJECT_ROOT, 'resources')
const TARGET_DIR = join(RESOURCES_DIR, 'scrcpy')
const ZIP_PATH = join(RESOURCES_DIR, FILENAME)

async function download(url: string, dest: string, proxy?: string): Promise<void> {
  const { default: https } = await import('https')
  const { default: http } = await import('http')
  const urlObj = new URL(url)

  return new Promise((resolve, reject) => {
    const options: any = {
      hostname: urlObj.hostname,
      path: urlObj.pathname,
      headers: {
        'User-Agent': 'scrcpy-hub-downloader',
      },
    }

    // 如果需要代理
    if (proxy) {
      const proxyUrl = new URL(proxy)
      options.hostname = proxyUrl.hostname
      options.port = proxyUrl.port
      options.path = url
      options.headers['Host'] = urlObj.hostname
    }

    const client = proxy ? http : https

    const request = client.get(proxy ? options : { ...options, port: urlObj.port || 443 }, (response: any) => {
      // 处理重定向
      if (response.statusCode === 301 || response.statusCode === 302) {
        const redirectUrl = response.headers.location
        console.log(`  Redirecting to: ${redirectUrl}`)
        download(redirectUrl, dest, proxy).then(resolve).catch(reject)
        return
      }

      if (response.statusCode !== 200) {
        reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`))
        return
      }

      const totalSize = parseInt(response.headers['content-length'] || '0', 10)
      let downloadedSize = 0

      const fileStream = createWriteStream(dest)

      response.on('data', (chunk: Buffer) => {
        downloadedSize += chunk.length
        if (totalSize > 0) {
          const percent = ((downloadedSize / totalSize) * 100).toFixed(1)
          process.stdout.write(`\r  Downloaded: ${percent}% (${(downloadedSize / 1024 / 1024).toFixed(1)} MB / ${(totalSize / 1024 / 1024).toFixed(1)} MB)`)
        }
      })

      pipeline(response, fileStream)
        .then(() => {
          console.log() // 换行
          resolve()
        })
        .catch(reject)
    })

    request.on('error', reject)
    request.end()
  })
}

function unzip(zipPath: string, destDir: string): void {
  console.log('  Extracting...')
  // 使用 PowerShell 解压（Windows 内置）
  execSync(
    `powershell -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${destDir}' -Force"`,
    { stdio: 'inherit' }
  )
}

async function main() {
  console.log(`[download-scrcpy] Downloading scrcpy ${VERSION}...`)
  console.log(`  URL: ${DOWNLOAD_URL}`)

  // 确保 resources 目录存在
  if (!existsSync(RESOURCES_DIR)) {
    mkdirSync(RESOURCES_DIR, { recursive: true })
  }

  // 如果已存在，先清理
  if (existsSync(TARGET_DIR)) {
    console.log('  Removing existing scrcpy directory...')
    rmSync(TARGET_DIR, { recursive: true, force: true })
  }

  // 先尝试直连下载
  let downloaded = false
  try {
    console.log('  Trying direct connection...')
    await download(DOWNLOAD_URL, ZIP_PATH)
    downloaded = true
  } catch (err: any) {
    console.log(`  Direct download failed: ${err.message}`)
  }

  // 直连失败，使用代理重试
  if (!downloaded) {
    try {
      console.log(`  Retrying with proxy ${PROXY_URL}...`)
      await download(DOWNLOAD_URL, ZIP_PATH, PROXY_URL)
      downloaded = true
    } catch (err: any) {
      console.error(`  Proxy download failed: ${err.message}`)
      process.exit(1)
    }
  }

  // 解压
  try {
    unzip(ZIP_PATH, RESOURCES_DIR)
  } catch (err: any) {
    console.error(`  Extraction failed: ${err.message}`)
    process.exit(1)
  }

  // 重命名解压后的目录：scrcpy-win64-v4.0 -> scrcpy
  const extractedDir = join(RESOURCES_DIR, `scrcpy-win64-${VERSION}`)
  if (existsSync(extractedDir)) {
    const { renameSync } = await import('fs')
    renameSync(extractedDir, TARGET_DIR)
  }

  // 清理 zip 文件
  if (existsSync(ZIP_PATH)) {
    rmSync(ZIP_PATH)
  }

  // 验证
  const scrcpyExe = join(TARGET_DIR, 'scrcpy.exe')
  const adbExe = join(TARGET_DIR, 'adb.exe')

  if (existsSync(scrcpyExe) && existsSync(adbExe)) {
    console.log('\n[download-scrcpy] Done!')
    console.log(`  scrcpy: ${scrcpyExe}`)
    console.log(`  adb:    ${adbExe}`)
    console.log(`  Directory: ${TARGET_DIR}`)
  } else {
    console.error('\n[download-scrcpy] Error: expected binaries not found after extraction')
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('[download-scrcpy] Fatal error:', err)
  process.exit(1)
})
