import React, { useState, useEffect } from 'react';

const BackupSettings: React.FC = () => {
  const [settings, setSettings] = useState<any>({
    webdav_url: '',
    webdav_username: '',
    webdav_password: '',
    backup_path: '/FinanceBackup',
    encryption_password: '',
    full_backup_interval: 7,
    incremental_backup_interval: 1,
    enabled: false
  });
  const [backupStatus, setBackupStatus] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    const response = await window.electronAPI.backup.getSettings();
    if (response.success && response.data) {
      setSettings(response.data);
    }
  };

  const handleSaveSettings = async () => {
    setLoading(true);
    const response = await window.electronAPI.backup.saveSettings(settings);
    if (response.success) {
      alert('设置已保存');
    } else {
      alert('保存失败: ' + response.error);
    }
    setLoading(false);
  };

  const handleFullBackup = async () => {
    if (!settings.webdav_url) {
      alert('请先配置WebDAV服务器');
      return;
    }
    setLoading(true);
    const response = await window.electronAPI.backup.full(settings.encryption_password);
    if (response.success) {
      setBackupStatus({ message: '完整备份成功', timestamp: new Date().toISOString() });
      alert('完整备份完成');
      loadSettings();
    } else {
      alert('备份失败: ' + response.error);
    }
    setLoading(false);
  };

  const handleIncrementalBackup = async () => {
    if (!settings.webdav_url) {
      alert('请先配置WebDAV服务器');
      return;
    }
    setLoading(true);
    const response = await window.electronAPI.backup.incremental(settings.encryption_password);
    if (response.success) {
      setBackupStatus({ message: '增量备份成功', timestamp: new Date().toISOString() });
      alert('增量备份完成');
      loadSettings();
    } else {
      alert('备份失败: ' + response.error);
    }
    setLoading(false);
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">备份设置</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">WebDAV 配置</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">服务器地址</label>
              <input
                type="text"
                value={settings.webdav_url}
                onChange={e => setSettings({ ...settings, webdav_url: e.target.value })}
                placeholder="https://webdav.example.com"
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
              <p className="text-xs text-gray-500 mt-1">支持 Nextcloud、ownCloud 等 WebDAV 兼容服务</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
              <input
                type="text"
                value={settings.webdav_username}
                onChange={e => setSettings({ ...settings, webdav_username: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
              <input
                type="password"
                value={settings.webdav_password}
                onChange={e => setSettings({ ...settings, webdav_password: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">备份路径</label>
              <input
                type="text"
                value={settings.backup_path}
                onChange={e => setSettings({ ...settings, backup_path: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">备份选项</h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium text-gray-800">启用自动备份</div>
                <div className="text-sm text-gray-500">按计划自动执行备份</div>
              </div>
              <button
                onClick={() => setSettings({ ...settings, enabled: !settings.enabled })}
                className={`relative w-12 h-6 rounded-full transition-colors ${
                  settings.enabled ? 'bg-blue-500' : 'bg-gray-300'
                }`}
              >
                <div
                  className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${
                    settings.enabled ? 'translate-x-7' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">完整备份间隔（天）</label>
              <input
                type="number"
                min="1"
                max="30"
                value={settings.full_backup_interval}
                onChange={e => setSettings({ ...settings, full_backup_interval: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">增量备份间隔（天）</label>
              <input
                type="number"
                min="1"
                max="7"
                value={settings.incremental_backup_interval}
                onChange={e => setSettings({ ...settings, incremental_backup_interval: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">备份加密密码（可选）</label>
              <input
                type="password"
                value={settings.encryption_password}
                onChange={e => setSettings({ ...settings, encryption_password: e.target.value })}
                placeholder="设置密码以AES-256加密备份文件"
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
              <p className="text-xs text-gray-500 mt-1">请牢记密码，丢失将无法恢复备份</p>
            </div>

            <button
              onClick={handleSaveSettings}
              disabled={loading}
              className="w-full py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50"
            >
              {loading ? '保存中...' : '保存设置'}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 bg-white rounded-xl p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">手动备份</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            onClick={handleFullBackup}
            disabled={loading}
            className="p-4 border-2 border-blue-200 rounded-xl hover:bg-blue-50 transition-colors disabled:opacity-50"
          >
            <div className="text-2xl mb-2">💾</div>
            <div className="font-medium text-gray-800">立即完整备份</div>
            <div className="text-sm text-gray-500">备份全部数据</div>
          </button>

          <button
            onClick={handleIncrementalBackup}
            disabled={loading}
            className="p-4 border-2 border-green-200 rounded-xl hover:bg-green-50 transition-colors disabled:opacity-50"
          >
            <div className="text-2xl mb-2">📝</div>
            <div className="font-medium text-gray-800">立即增量备份</div>
            <div className="text-sm text-gray-500">仅备份新增/修改数据</div>
          </button>
        </div>
      </div>

      <div className="mt-6 bg-white rounded-xl p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">备份历史</h2>
        {settings.last_full_backup || settings.last_incremental_backup ? (
          <div className="space-y-3">
            {settings.last_full_backup && (
              <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                <div>
                  <span className="font-medium text-gray-800">最后完整备份</span>
                </div>
                <div className="text-sm text-gray-600">
                  {new Date(settings.last_full_backup).toLocaleString('zh-CN')}
                </div>
              </div>
            )}
            {settings.last_incremental_backup && (
              <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                <div>
                  <span className="font-medium text-gray-800">最后增量备份</span>
                </div>
                <div className="text-sm text-gray-600">
                  {new Date(settings.last_incremental_backup).toLocaleString('zh-CN')}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-8 text-gray-400">
            <div className="text-3xl mb-2">📂</div>
            <div>暂无备份记录</div>
          </div>
        )}
      </div>

      <div className="mt-6 bg-yellow-50 border border-yellow-200 rounded-xl p-6">
        <h3 className="font-semibold text-yellow-800 mb-2">⚠️ 重要提示</h3>
        <ul className="text-sm text-yellow-700 space-y-1">
          <li>• 定期执行完整备份以确保数据安全</li>
          <li>• 牢记备份加密密码，丢失将无法恢复备份文件</li>
          <li>• 建议定期验证备份文件的完整性</li>
          <li>• 首次备份前请确保WebDAV服务器可正常访问</li>
        </ul>
      </div>
    </div>
  );
};

export default BackupSettings;
