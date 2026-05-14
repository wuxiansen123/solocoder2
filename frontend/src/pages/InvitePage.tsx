import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../utils/api';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Button } from '../components/ui/Button';
import { Users, CheckCircle, AlertCircle, ArrowRight, LogIn, UserPlus } from 'lucide-react';

function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [teamInfo, setTeamInfo] = useState<{ name: string; member_count: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    checkInvitation();
    checkLoginStatus();
  }, [token]);

  const checkLoginStatus = async () => {
    const accessToken = localStorage.getItem('accessToken');
    if (accessToken) {
      try {
        await api.get('/auth/me');
        setIsLoggedIn(true);
      } catch {
        setIsLoggedIn(false);
      }
    }
  };

  const checkInvitation = async () => {
    setLoading(true);
    try {
      const response = await api.post(`/teams/invitations/${token}/info`);
      setTeamInfo(response.data.data);
    } catch (error: any) {
      if (error.response?.status === 410) {
        setError('邀请链接已过期');
      } else if (error.response?.status === 403) {
        setError('邀请链接已使用完毕');
      } else if (error.response?.status === 404) {
        setError('邀请链接不存在');
      } else {
        setError('加载失败');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleJoinTeam = async () => {
    if (!isLoggedIn) {
      localStorage.setItem('redirectAfterLogin', `/invite/${token}`);
      navigate('/login');
      return;
    }

    setJoining(true);
    try {
      const response = await api.post(`/teams/invitations/${token}/join`);
      const teamId = response.data.data.team_id;
      navigate(`/workspace/${teamId}`);
    } catch (error: any) {
      if (error.response?.status === 400 && error.response.data.error?.includes('已经是团队成员')) {
        const team = error.response.data.data?.team;
        if (team) {
          navigate(`/workspace/${team.id}`);
          return;
        }
      }
      setError(error.response?.data?.error || '加入失败');
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-blue-100 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-blue-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h1 className="text-xl font-semibold text-gray-900 mb-2">{error}</h1>
          <p className="text-gray-500 mb-6">请联系团队管理员获取新的邀请链接</p>
          <Link to="/login" className="inline-flex items-center gap-2 text-primary-600 hover:text-primary-700 font-medium">
            返回首页
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-blue-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8 text-primary-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            邀请您加入团队
          </h1>
          <p className="text-gray-500">
            有人邀请您加入 <span className="font-medium text-gray-900">{teamInfo?.name}</span>
          </p>
          {teamInfo && (
            <p className="text-sm text-gray-400 mt-2">
              团队已有 {teamInfo.member_count} 位成员
            </p>
          )}
        </div>

        <div className="space-y-3">
          <Button
            onClick={handleJoinTeam}
            fullWidth
            loading={joining}
            size="lg"
          >
            {isLoggedIn ? (
              <>
                <CheckCircle className="w-5 h-5 mr-2" />
                加入团队
              </>
            ) : (
              <>
                <LogIn className="w-5 h-5 mr-2" />
                登录并加入
              </>
            )}
          </Button>

          {!isLoggedIn && (
            <Link to="/register" className="block text-center">
              <Button variant="secondary" fullWidth size="lg">
                <UserPlus className="w-5 h-5 mr-2" />
                注册新账户
              </Button>
            </Link>
          )}
        </div>

        <div className="mt-8 pt-6 border-t border-gray-100">
          <p className="text-center text-xs text-gray-400">
            加入后，您可以与团队成员协作编辑文档
          </p>
        </div>
      </div>
    </div>
  );
}

export default InvitePage;
