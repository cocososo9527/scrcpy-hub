/**
 * 获取内置的 scrcpy / adb 二进制文件路径
 *
 * 开发环境：从项目根目录 resources/scrcpy/ 读取
 * 生产环境：从 app.asar.unpacked/resources/scrcpy/ 读取（electron-builder asarUnpack）
 */

import { join } from 'path'
import { app } from 'electron'
import { existsSync } from 'fs'

/**
 * 获取 scrcpy 目录的绝对路径
 */
function getScrcpyDir(): string {
  const appPath = app.getAppPath()

  // 生产环境：app.getAppPath() 返回 .../app.asar
  // unpacked 文件在 app.asar.unpacked/resources/scrcpy/
  if (appPath.endsWith('.asar')) {
    const unpackedPath = join(appPath + '.unpacked', 'resources', 'scrcpy')
    if (existsSync(unpackedPath)) {
      return unpackedPath
    }
  }

  // 开发环境：appPath 是项目根目录，直接拼接
  const devPath = join(appPath, 'resources', 'scrcpy')
  if (existsSync(devPath)) {
    return devPath
  }

  // 回退：使用 __dirname 推算（dist/main -> 项目根）
  const fallbackPath = join(__dirname, '..', '..', 'resources', 'scrcpy')
  return fallbackPath
}

/**
 * 获取 scrcpy.exe 的完整路径
 */
export function getScrcpyPath(): string {
  return join(getScrcpyDir(), 'scrcpy.exe')
}

/**
 * 获取 adb.exe 的完整路径
 */
export function getAdbPath(): string {
  return join(getScrcpyDir(), 'adb.exe')
}
