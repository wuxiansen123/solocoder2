import { app, safeStorage } from 'electron';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { db, getDbPath, createBackup } from '../database/init';
import dayjs from 'dayjs';

const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16;

function encryptData(data: Buffer, password: string): Buffer {
  const key = crypto.scryptSync(password, 'salt', 32);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([iv, cipher.update(data), cipher.final()]);
  return encrypted;
}

function decryptData(encrypted: Buffer, password: string): Buffer {
  const iv = encrypted.subarray(0, IV_LENGTH);
  const data = encrypted.subarray(IV_LENGTH);
  const key = crypto.scryptSync(password, 'salt', 32);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

function getBackupDir(): string {
  const userData = app.getPath('userData');
  const backupDir = path.join(userData, 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  return backupDir;
}

function getSnapshotDir(): string {
  const userData = app.getPath('userData');
  const snapshotDir = path.join(userData, 'snapshots');
  if (!fs.existsSync(snapshotDir)) {
    fs.mkdirSync(snapshotDir, { recursive: true });
  }
  return snapshotDir;
}

export async function createFullBackup(encryptionPassword?: string): Promise<string> {
  const timestamp = dayjs().format('YYYYMMDD_HHmmss');
  const backupFile = path.join(getBackupDir(), `full_backup_${timestamp}.db`);

  db.pragma('wal_checkpoint(PASSIVE)');
  
  await createBackup(backupFile);

  if (encryptionPassword) {
    const data = fs.readFileSync(backupFile);
    const encrypted = encryptData(data, encryptionPassword);
    fs.writeFileSync(backupFile, encrypted);
  }

  db.prepare(`
    UPDATE backup_settings SET last_full_backup = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = 1
  `).run(dayjs().toISOString());

  return backupFile;
}

export async function createIncrementalBackup(encryptionPassword?: string): Promise<string> {
  const timestamp = dayjs().format('YYYYMMDD_HHmmss');
  const backupFile = path.join(getBackupDir(), `incremental_${timestamp}.json`);

  const lastBackup = db.prepare(`
    SELECT COALESCE(last_incremental_backup, '1970-01-01') as last_backup
    FROM backup_settings WHERE id = 1
  `).get() as any;

  const transactions = db.prepare(`
    SELECT * FROM transactions WHERE created_at > ?
  `).all(lastBackup.last_backup) as any[];

  const budgets = db.prepare(`
    SELECT * FROM budgets WHERE created_at > ? OR updated_at > ?
  `).all(lastBackup.last_backup, lastBackup.last_backup) as any[];

  const scheduled = db.prepare(`
    SELECT * FROM scheduled_transactions WHERE created_at > ? OR updated_at > ?
  `).all(lastBackup.last_backup, lastBackup.last_backup) as any[];

  const backupData = {
    timestamp: dayjs().toISOString(),
    type: 'incremental',
    transactions,
    budgets,
    scheduled_transactions: scheduled
  };

  let dataBuffer = Buffer.from(JSON.stringify(backupData), 'utf8');

  if (encryptionPassword) {
    dataBuffer = encryptData(dataBuffer, encryptionPassword);
  }

  fs.writeFileSync(backupFile, dataBuffer);

  db.prepare(`
    UPDATE backup_settings SET last_incremental_backup = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = 1
  `).run(dayjs().toISOString());

  return backupFile;
}

export async function createSnapshot(): Promise<string> {
  const timestamp = dayjs().format('YYYYMMDD_HHmmss');
  const snapshotFile = path.join(getSnapshotDir(), `snapshot_${timestamp}.db`);
  
  db.exec(`VACUUM INTO '${snapshotFile}'`);
  
  return snapshotFile;
}

export async function restoreFromBackup(backupFile: string, encryptionPassword?: string): Promise<void> {
  await createSnapshot();

  let data = fs.readFileSync(backupFile);

  if (encryptionPassword) {
    try {
      data = decryptData(data, encryptionPassword);
    } catch (error) {
      throw new Error('Invalid encryption password or corrupted backup file');
    }
  }

  const dbPath = getDbPath();
  fs.writeFileSync(dbPath, data);

  db.close();
}

export function getBackupSettings(): any {
  let settings = db.prepare('SELECT * FROM backup_settings WHERE id = 1').get() as any;

  if (!settings) {
    db.prepare(`
      INSERT INTO backup_settings (id, enabled) VALUES (1, 0)
    `).run();
    settings = db.prepare('SELECT * FROM backup_settings WHERE id = 1').get();
  }

  if (settings.webdav_password_encrypted && safeStorage.isEncryptionAvailable()) {
    try {
      settings.webdav_password = safeStorage.decryptString(Buffer.from(settings.webdav_password_encrypted, 'base64'));
    } catch (e) {
      settings.webdav_password = '';
    }
  }

  return settings;
}

export function saveBackupSettings(settings: any): void {
  let encryptedPassword = settings.webdav_password_encrypted;
  
  if (settings.webdav_password && safeStorage.isEncryptionAvailable()) {
    encryptedPassword = safeStorage.encryptString(settings.webdav_password).toString('base64');
  }

  db.prepare(`
    UPDATE backup_settings SET
      webdav_url = ?, webdav_username = ?, webdav_password_encrypted = ?,
      backup_path = ?, encryption_password = ?,
      full_backup_interval = ?, incremental_backup_interval = ?, enabled = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = 1
  `).run(
    settings.webdav_url, settings.webdav_username, encryptedPassword,
    settings.backup_path, settings.encryption_password,
    settings.full_backup_interval, settings.incremental_backup_interval, settings.enabled ? 1 : 0
  );
}

export async function runAutoBackup(): Promise<void> {
  const settings = getBackupSettings();
  if (!settings.enabled) return;

  const now = dayjs();

  if (settings.last_full_backup) {
    const daysSinceFull = now.diff(dayjs(settings.last_full_backup), 'day');
    if (daysSinceFull >= settings.full_backup_interval) {
      await createFullBackup(settings.encryption_password);
    }
  } else {
    await createFullBackup(settings.encryption_password);
  }

  if (settings.last_incremental_backup) {
    const daysSinceIncremental = now.diff(dayjs(settings.last_incremental_backup), 'day');
    if (daysSinceIncremental >= settings.incremental_backup_interval) {
      await createIncrementalBackup(settings.encryption_password);
    }
  } else {
    await createIncrementalBackup(settings.encryption_password);
  }
}

export function startBackupScheduler(): NodeJS.Timeout {
  runAutoBackup();
  return setInterval(runAutoBackup, 60 * 60 * 1000);
}
