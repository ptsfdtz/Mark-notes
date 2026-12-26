import { app, BrowserWindow, ipcMain } from 'electron'
import { createNotebook } from './lib/notebook'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

const dirtyWindows = new Set<number>()

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1040,
    height: 710,
    minWidth: 720,
    minHeight: 480,
    show: false,
    icon: icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const windowId = mainWindow.webContents.id
  mainWindow.on('close', (event) => {
    if (dirtyWindows.has(windowId) && !mainWindow.webContents.isCrashed()) {
      event.preventDefault()
      mainWindow.webContents.send('notes:close-requested')
    }
  })
  mainWindow.on('closed', () => dirtyWindows.delete(windowId))

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0]
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.whenReady().then(() => {
    // Set app user model id for windows
    electronApp.setAppUserModelId(
      app.name === 'mark-notes-preview' ? 'com.ptsfdtz.marknotes.preview' : 'com.ptsfdtz.marknotes'
    )

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })

    const notebook = createNotebook(join(app.getPath('userData'), 'notes-v1.json'))
    ipcMain.handle('notes:load', () => notebook.load())
    ipcMain.handle('notes:save', (_, library: unknown) => notebook.save(library))
    ipcMain.on('notes:dirty', ({ sender }, dirty: boolean) => {
      if (dirty) dirtyWindows.add(sender.id)
      else dirtyWindows.delete(sender.id)
    })

    createWindow()

    app.on('activate', function () {
      // On macOS it's common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
