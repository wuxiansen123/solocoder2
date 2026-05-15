import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import { setupDatabaseHandlers } from './database/handlers';
import { initDatabase } from './database/init';

process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';

let mainWindow: BrowserWindow | null;
let schedulerIntervals: NodeJS.Timeout[] = [];
let isServicesInitialized = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 1000,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    title: '个人财务管家',
    show: false,
    backgroundColor: '#f3f4f6'
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function initServices() {
  if (isServicesInitialized) return;
  
  const { startScheduler } = require('./services/scheduler');
  const { startBackupScheduler } = require('./services/backup');
  const { startBudgetAlertScheduler } = require('./services/budgetAlert');
  
  schedulerIntervals.push(startScheduler());
  schedulerIntervals.push(startBackupScheduler());
  schedulerIntervals.push(...startBudgetAlertScheduler());
  
  isServicesInitialized = true;
}

app.whenReady().then(async () => {
  await initDatabase();
  setupDatabaseHandlers();

  ipcMain.handle('dialog:showSaveDialog', async (_, options) => {
    const result = await dialog.showSaveDialog(mainWindow!, options);
    return result;
  });

  ipcMain.handle('dialog:showOpenDialog', async (_, options) => {
    const result = await dialog.showOpenDialog(mainWindow!, options);
    return result;
  });

  createWindow();

  setTimeout(() => {
    initServices();
  }, 30000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  schedulerIntervals.forEach(interval => clearInterval(interval));
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
