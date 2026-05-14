import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Avatar } from '../components/ui/Avatar';
import { handleApiError } from '../utils/api';
import api from '../utils/api';
import toast from 'react-hot-toast';
import {
  User,
  Lock,
  Settings as SettingsIcon,
  Camera,
} from 'lucide-react';

function SettingsPage() {
  const { state, updateProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'profile' | 'password'>('profile');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [avatar, setAvatar] = useState('');

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    if (state.user) {
      setName(state.user.name);
      setEmail(state.user.email);
      setAvatar(state.user.avatar || '');
    }
  }, [state.user]);

  const handleSaveProfile = async () => {
    if (!name.trim()) {
      toast.error('请输入昵称');
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile({ name, avatar });
      toast.success('资料更新成功');
    } catch (error) {
      toast.error(handleApiError(error));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      toast.error('请填写所有密码字段');
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error('两次输入的新密码不一致');
      return;
    }

    if (newPassword.length < 8) {
      toast.error('新密码至少8位');
      return;
    }

    setChangingPassword(true);
    try {
      await api.put('/auth/password', {
        oldPassword,
        newPassword,
      });
      toast.success('密码修改成功');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      toast.error(handleApiError(error));
    } finally {
      setChangingPassword(false);
    }
  };

  const tabs = [
    { id: 'profile', label: '个人资料', icon: User },
    { id: 'password', label: '修改密码', icon: Lock },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header />

      <main className="flex-1 p-8">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-2xl font-bold text-gray-900 mb-8">设置</h1>

          <div className="flex gap-6">
            <div className="w-48 shrink-0">
              <div className="space-y-1">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                        activeTab === tab.id
                          ? 'bg-primary-50 text-primary-700 font-medium'
                          : 'text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 bg-white rounded-xl border border-gray-200 p-6">
              {activeTab === 'profile' && (
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      头像
                    </label>
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <Avatar name={name} src={avatar} size="xl" />
                        <button className="absolute bottom-0 right-0 w-8 h-8 bg-primary-600 rounded-full flex items-center justify-center text-white hover:bg-primary-700 transition-colors">
                          <Camera className="w-4 h-4" />
                        </button>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">支持 JPG、PNG 格式</p>
                        <p className="text-xs text-gray-400 mt-1">建议尺寸 200x200</p>
                      </div>
                    </div>
                  </div>

                  <Input
                    label="昵称"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="请输入昵称"
                  />

                  <Input
                    label="邮箱"
                    value={email}
                    disabled
                    className="bg-gray-50"
                  />

                  <div className="pt-4">
                    <Button onClick={handleSaveProfile} loading={savingProfile}>
                      保存更改
                    </Button>
                  </div>
                </div>
              )}

              {activeTab === 'password' && (
                <div className="space-y-6">
                  <Input
                    label="当前密码"
                    type="password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="请输入当前密码"
                  />

                  <Input
                    label="新密码"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="至少8位，包含大小写字母和数字"
                  />

                  <Input
                    label="确认新密码"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="请再次输入新密码"
                  />

                  <div className="pt-4">
                    <Button onClick={handleChangePassword} loading={changingPassword}>
                      修改密码
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default SettingsPage;
