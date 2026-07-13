import { BrowserWindow } from 'electron'
import { resolve } from 'path'

/**
 * 窗口管理器
 * 负责设备窗口的创建/销毁，以及 scrcpy 窗口的嵌入和脱离操作
 */
export class WindowManager {
  private deviceWindows: Map<string, BrowserWindow> = new Map()

  /**
   * 为设备创建独立窗口
   */
  createDeviceWindow(
    serial: string,
    options?: { devServerUrl?: string; deviceName?: string }
  ): BrowserWindow {
    // 如果已有该设备的窗口，聚焦并返回
    const existing = this.deviceWindows.get(serial)
    if (existing && !existing.isDestroyed()) {
      existing.focus()
      return existing
    }

    const win = new BrowserWindow({
      width: 800,
      height: 600,
      minWidth: 400,
      minHeight: 300,
      title: `scrcpy-hub | ${options?.deviceName || serial}`,
      webPreferences: {
        preload: resolve(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    })

    // 加载设备页面
    if (options?.devServerUrl) {
      win.loadURL(`${options.devServerUrl}/device.html?serial=${encodeURIComponent(serial)}`)
    } else {
      win.loadFile(resolve(__dirname, '../renderer/device.html'), {
        query: { serial },
      })
    }

    // 窗口关闭时清理
    win.on('closed', () => {
      this.deviceWindows.delete(serial)
    })

    this.deviceWindows.set(serial, win)
    return win
  }

  /**
   * 关闭指定设备的窗口
   */
  closeDeviceWindow(serial: string): boolean {
    const win = this.deviceWindows.get(serial)
    if (win && !win.isDestroyed()) {
      win.close()
      return true
    }
    return false
  }

  /**
   * 获取所有设备窗口信息
   */
  getDeviceWindows(): Array<{ serial: string; title: string }> {
    const result: Array<{ serial: string; title: string }> = []
    for (const [serial, win] of this.deviceWindows) {
      if (!win.isDestroyed()) {
        result.push({ serial, title: win.getTitle() })
      }
    }
    return result
  }

  /**
   * 向所有设备窗口发送消息
   */
  broadcastToDevices(channel: string, ...args: any[]) {
    for (const [, win] of this.deviceWindows) {
      if (!win.isDestroyed()) {
        win.webContents.send(channel, ...args)
      }
    }
  }

  /**
   * 向指定设备窗口发送消息
   */
  sendToDevice(serial: string, channel: string, ...args: any[]) {
    const win = this.deviceWindows.get(serial)
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, ...args)
    }
  }
  /**
   * 查找 scrcpy 的 SDL 窗口句柄
   * 使用 Windows 的 FindWindow API
   */
  async findScrcpyWindow(title: string): Promise<number | null> {
    try {
      // 使用 PowerShell 调用 Windows API 查找窗口
      const { exec } = require('child_process')
      return new Promise((resolve) => {
        // 使用 PowerShell 的 user32.dll FindWindow
        const script = `
          Add-Type @"
            using System;
            using System.Runtime.InteropServices;
            public class Win32 {
              [DllImport("user32.dll")]
              public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);
              [DllImport("user32.dll")]
              public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
              [DllImport("user32.dll", CharSet = CharSet.Auto)]
              public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder lpString, int nMaxCount);
              public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
            }
"@
          $results = @()
          $callback = [Win32+EnumWindowsProc]{
            param($hWnd, $lParam)
            $sb = New-Object System.Text.StringBuilder 256
            [Win32]::GetWindowText($hWnd, $sb, 256) | Out-Null
            $title = $sb.ToString()
            if ($title -like "*${title}*") {
              $results += $hWnd.ToInt64()
            }
            return $true
          }
          [Win32]::EnumWindows($callback, [IntPtr]::Zero) | Out-Null
          if ($results.Count -gt 0) { Write-Output $results[0] }
        `

        exec(`powershell -Command "${script.replace(/"/g, '\\"')}"`, { timeout: 5000 }, (error: any, stdout: string) => {
          if (error || !stdout.trim()) {
            resolve(null)
            return
          }
          resolve(parseInt(stdout.trim()))
        })
      })
    } catch {
      return null
    }
  }

  /**
   * 将 scrcpy 窗口嵌入到 Electron 窗口中
   * 使用 SetParent API
   */
  async embedWindow(
    parentHandle: number,  // Electron 窗口的 HWND（作为容器）
    childHandle: number,   // scrcpy SDL 窗口的 HWND
  ): Promise<boolean> {
    try {
      const { exec } = require('child_process')
      return new Promise((resolve) => {
        const script = `
          Add-Type @"
            using System;
            using System.Runtime.InteropServices;
            public class Win32Parent {
              [DllImport("user32.dll")]
              public static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);
              [DllImport("user32.dll")]
              public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
              [DllImport("user32.dll")]
              public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
              [DllImport("user32.dll")]
              public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
            }
"@
          $childPtr = [IntPtr]${childHandle}
          $parentPtr = [IntPtr]${parentHandle}
          $result = [Win32Parent]::SetParent($childPtr, $parentPtr)
          if ($result -ne [IntPtr]::Zero) {
            # 移除窗口边框 (GWL_STYLE = -16, WS_CHILD = 0x40000000)
            $style = [Win32Parent]::GetWindowLong($childPtr, -16)
            [Win32Parent]::SetWindowLong($childPtr, -16, ($style -bor 0x40000000)) | Out-Null
            Write-Output "OK"
          }
        `
        exec(`powershell -Command "${script.replace(/"/g, '\\"')}"`, { timeout: 5000 }, (error: any, stdout: string) => {
          resolve(stdout.trim() === 'OK')
        })
      })
    } catch {
      return false
    }
  }

  /**
   * 调整嵌入窗口的大小和位置
   */
  async resizeEmbeddedWindow(
    childHandle: number,
    x: number,
    y: number,
    width: number,
    height: number
  ): Promise<boolean> {
    try {
      const { exec } = require('child_process')
      return new Promise((resolve) => {
        const script = `
          Add-Type @"
            using System;
            using System.Runtime.InteropServices;
            public class Win32Move {
              [DllImport("user32.dll")]
              public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
            }
"@
          [Win32Move]::MoveWindow([IntPtr]${childHandle}, ${x}, ${y}, ${width}, ${height}, $true)
          Write-Output "OK"
        `
        exec(`powershell -Command "${script.replace(/"/g, '\\"')}"`, { timeout: 5000 }, (error: any, stdout: string) => {
          resolve(stdout.trim() === 'OK')
        })
      })
    } catch {
      return false
    }
  }

  /**
   * 将窗口从 Electron 中脱离，恢复为独立窗口
   */
  async detachWindow(childHandle: number): Promise<boolean> {
    try {
      const { exec } = require('child_process')
      return new Promise((resolve) => {
        const script = `
          Add-Type @"
            using System;
            using System.Runtime.InteropServices;
            public class Win32Detach {
              [DllImport("user32.dll")]
              public static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);
              [DllImport("user32.dll")]
              public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
            }
"@
          # SetParent to null (desktop)
          [Win32Detach]::SetParent([IntPtr]${childHandle}, [IntPtr]::Zero) | Out-Null
          # 恢复窗口样式
          [Win32Detach]::SetWindowLong([IntPtr]${childHandle}, -16, 0x00C00000) | Out-Null
          Write-Output "OK"
        `
        exec(`powershell -Command "${script.replace(/"/g, '\\"')}"`, { timeout: 5000 }, (error: any, stdout: string) => {
          resolve(stdout.trim() === 'OK')
        })
      })
    } catch {
      return false
    }
  }
}
