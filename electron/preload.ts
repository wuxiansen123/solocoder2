import { contextBridge, ipcRenderer } from 'electron';

const api = {
  books: {
    getAll: () => ipcRenderer.invoke('books:getAll'),
    getById: (id: number) => ipcRenderer.invoke('books:getById', id),
    create: (data: any) => ipcRenderer.invoke('books:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('books:update', id, data),
    delete: (id: number) => ipcRenderer.invoke('books:delete', id)
  },
  accounts: {
    getAll: (bookId: number) => ipcRenderer.invoke('accounts:getAll', bookId),
    getById: (id: number) => ipcRenderer.invoke('accounts:getById', id),
    create: (data: any) => ipcRenderer.invoke('accounts:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('accounts:update', id, data),
    delete: (id: number) => ipcRenderer.invoke('accounts:delete', id),
    transfer: (data: any) => ipcRenderer.invoke('accounts:transfer', data)
  },
  categories: {
    getAll: (type?: string) => ipcRenderer.invoke('categories:getAll', type),
    getById: (id: number) => ipcRenderer.invoke('categories:getById', id),
    create: (data: any) => ipcRenderer.invoke('categories:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('categories:update', id, data),
    delete: (id: number) => ipcRenderer.invoke('categories:delete', id)
  },
  transactions: {
    getAll: (filters: any) => ipcRenderer.invoke('transactions:getAll', filters),
    getById: (id: number) => ipcRenderer.invoke('transactions:getById', id),
    create: (data: any) => ipcRenderer.invoke('transactions:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('transactions:update', id, data),
    delete: (id: number) => ipcRenderer.invoke('transactions:delete', id),
    getMonthlyStats: (bookId: number, months: number) => ipcRenderer.invoke('transactions:getMonthlyStats', bookId, months),
    getCategorySummary: (bookId: number, month: string) => ipcRenderer.invoke('transactions:getCategorySummary', bookId, month),
    getRecent: (bookId: number, limit: number) => ipcRenderer.invoke('transactions:getRecent', bookId, limit),
    getMonthlyTotals: (bookId: number, month: string) => ipcRenderer.invoke('transactions:getMonthlyTotals', bookId, month),
    bulkImport: (transactions: any[]) => ipcRenderer.invoke('transactions:bulkImport', transactions),
    getMonthlyGrouped: (bookId: number, yearMonth?: string) => ipcRenderer.invoke('transactions:getMonthlyGrouped', bookId, yearMonth),
    getBatch: (requests: any[]) => ipcRenderer.invoke('transactions:getBatch', requests),
    count: (filters: any) => ipcRenderer.invoke('transactions:count', filters),
    batchCreate: (transactions: any[]) => ipcRenderer.invoke('transactions:batchCreate', transactions)
  },
  budgets: {
    getAll: (bookId: number, month: string) => ipcRenderer.invoke('budgets:getAll', bookId, month),
    getById: (id: number) => ipcRenderer.invoke('budgets:getById', id),
    create: (data: any) => ipcRenderer.invoke('budgets:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('budgets:update', id, data),
    delete: (id: number) => ipcRenderer.invoke('budgets:delete', id),
    getYearlyOverview: (bookId: number, year: number) => ipcRenderer.invoke('budgets:getYearlyOverview', bookId, year)
  },
  scheduledTransactions: {
    getAll: (bookId: number) => ipcRenderer.invoke('scheduled_transactions:getAll', bookId),
    create: (data: any) => ipcRenderer.invoke('scheduled_transactions:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('scheduled_transactions:update', id, data),
    delete: (id: number) => ipcRenderer.invoke('scheduled_transactions:delete', id)
  },
  exchangeRates: {
    get: () => ipcRenderer.invoke('exchange_rates:get'),
    convert: (amount: number, from: string, to: string) => ipcRenderer.invoke('exchange_rates:convert', amount, from, to)
  },
  currencies: {
    getAll: () => ipcRenderer.invoke('currencies:getAll')
  },
  backup: {
    full: (password?: string) => ipcRenderer.invoke('backup:full', password),
    incremental: (password?: string) => ipcRenderer.invoke('backup:incremental', password),
    restore: (backupFile: string, password?: string) => ipcRenderer.invoke('backup:restore', backupFile, password),
    getSettings: () => ipcRenderer.invoke('backup:settings:get'),
    saveSettings: (settings: any) => ipcRenderer.invoke('backup:settings:save', settings)
  },
  attachments: {
    save: (transactionId: number, fileData: string, originalName: string, mimeType: string) =>
      ipcRenderer.invoke('attachment:save', transactionId, fileData, originalName, mimeType),
    get: (transactionId: number, filename: string) => ipcRenderer.invoke('attachment:get', transactionId, filename),
    delete: (transactionId: number, filename: string) => ipcRenderer.invoke('attachment:delete', transactionId, filename)
  },
  dialog: {
    showSaveDialog: (options: any) => ipcRenderer.invoke('dialog:showSaveDialog', options),
    showOpenDialog: (options: any) => ipcRenderer.invoke('dialog:showOpenDialog', options)
  }
};

contextBridge.exposeInMainWorld('electronAPI', api);

export type ElectronAPI = typeof api;
