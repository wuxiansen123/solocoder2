import React, { useState, useEffect } from 'react';
import { Annotation } from '../types/advanced';

interface CollaborationPanelProps {
  currentSession: any;
  annotations: Annotation[];
  userPresence: any[];
  isFollowing: boolean;
  onCreateSession: (name: string) => void;
  onJoinSession: (inviteCode: string) => void;
  onLeaveSession: () => void;
  onCreateAnnotation: (type: string, geometry: any) => void;
  onDeleteAnnotation: (id: string) => void;
  onToggleFollow: () => void;
}

const ANNOTATION_TYPES = [
  { id: 'polygon', icon: '⬡', label: '区域' },
  { id: 'path', icon: '〰', label: '路径' },
  { id: 'text', icon: '📝', label: '文本' },
  { id: 'measure', icon: '📏', label: '测距' },
];

export default function CollaborationPanel({
  currentSession,
  annotations,
  userPresence,
  isFollowing,
  onCreateSession,
  onJoinSession,
  onLeaveSession,
  onCreateAnnotation,
  onDeleteAnnotation,
  onToggleFollow,
}: CollaborationPanelProps) {
  const [showPanel, setShowPanel] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [selectedTool, setSelectedTool] = useState<string | null>(null);

  const handleCreateSession = () => {
    if (newSessionName.trim()) {
      onCreateSession(newSessionName.trim());
      setNewSessionName('');
    }
  };

  const handleJoinSession = () => {
    if (inviteCode.trim().length === 6) {
      onJoinSession(inviteCode.trim().toUpperCase());
      setInviteCode('');
    }
  };

  const handleToolSelect = (toolId: string) => {
    setSelectedTool(selectedTool === toolId ? null : toolId);
  };

  return (
    <>
      <button
        onClick={() => setShowPanel(true)}
        style={{
          position: 'absolute',
          top: 80,
          right: 20,
          padding: '12px 20px',
          borderRadius: 12,
          border: 'none',
          background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
          color: '#fff',
          cursor: 'pointer',
          fontSize: 14,
          fontWeight: 500,
          boxShadow: '0 4px 16px rgba(139, 92, 246, 0.4)',
          zIndex: 1000,
        }}
      >
        👥 协同标注
      </button>

      {showPanel && (
        <div
          style={{
            position: 'absolute',
            top: 80,
            right: 20,
            width: 340,
            background: 'rgba(15, 23, 42, 0.98)',
            borderRadius: 16,
            border: '1px solid rgba(139, 92, 246, 0.3)',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
            overflow: 'hidden',
            zIndex: 1001,
          }}
        >
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid rgba(139, 92, 246, 0.2)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <h3 style={{ margin: 0, color: '#fff', fontSize: 16 }}>
              👥 协同标注
            </h3>
            <button
              onClick={() => setShowPanel(false)}
              style={{
                background: 'none',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                fontSize: 18,
              }}
            >
              ×
            </button>
          </div>

          <div style={{ padding: 20 }}>
            {!currentSession ? (
              <>
                <div style={{ marginBottom: 20 }}>
                  <label style={{
                    display: 'block',
                    color: '#94a3b8',
                    fontSize: 12,
                    marginBottom: 8,
                  }}>
                    创建新会话
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      value={newSessionName}
                      onChange={(e) => setNewSessionName(e.target.value)}
                      placeholder="输入会话名称"
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid #334155',
                        background: '#1e293b',
                        color: '#fff',
                        fontSize: 13,
                      }}
                    />
                    <button
                      onClick={handleCreateSession}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 8,
                        border: 'none',
                        background: '#8b5cf6',
                        color: '#fff',
                        cursor: 'pointer',
                        fontSize: 13,
                      }}
                    >
                      创建
                    </button>
                  </div>
                </div>

                <div style={{
                  textAlign: 'center',
                  color: '#64748b',
                  margin: '16px 0',
                  fontSize: 12,
                }}>
                  或加入已有会话
                </div>

                <div>
                  <label style={{
                    display: 'block',
                    color: '#94a3b8',
                    fontSize: 12,
                    marginBottom: 8,
                  }}>
                    输入邀请码
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      placeholder="输入6位邀请码"
                      maxLength={6}
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid #334155',
                        background: '#1e293b',
                        color: '#fff',
                        fontSize: 16,
                        letterSpacing: 4,
                        textAlign: 'center',
                        textTransform: 'uppercase',
                      }}
                    />
                    <button
                      onClick={handleJoinSession}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 8,
                        border: 'none',
                        background: '#10b981',
                        color: '#fff',
                        cursor: 'pointer',
                        fontSize: 13,
                      }}
                    >
                      加入
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div style={{
                  background: 'rgba(139, 92, 246, 0.1)',
                  borderRadius: 12,
                  padding: 16,
                  marginBottom: 20,
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 12,
                  }}>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 600, fontSize: 14 }}>
                        {currentSession.name}
                      </div>
                      <div style={{ color: '#64748b', fontSize: 11, marginTop: 2 }}>
                        邀请码: <span style={{
                          color: '#8b5cf6',
                          fontFamily: 'monospace',
                          fontSize: 14,
                          letterSpacing: 2,
                        }}>
                          {currentSession.invite_code}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={onLeaveSession}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 6,
                        border: '1px solid #ef4444',
                        background: 'transparent',
                        color: '#ef4444',
                        cursor: 'pointer',
                        fontSize: 12,
                      }}
                    >
                      离开
                    </button>
                  </div>

                  <div style={{
                    display: 'flex',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}>
                    {userPresence.map((user, i) => (
                      <div key={i} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 8px',
                        background: 'rgba(59, 130, 246, 0.1)',
                        borderRadius: 4,
                        fontSize: 11,
                        color: '#60a5fa',
                      }}>
                        <span>●</span>
                        {user.name}
                      </div>
                    ))}
                    {userPresence.length === 0 && (
                      <div style={{ color: '#64748b', fontSize: 12 }}>
                        暂无其他用户
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={onToggleFollow}
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    borderRadius: 8,
                    border: 'none',
                    marginBottom: 16,
                    background: isFollowing
                      ? 'linear-gradient(135deg, #10b981, #059669)'
                      : 'rgba(59, 130, 246, 0.1)',
                    color: isFollowing ? '#fff' : '#60a5fa',
                    cursor: 'pointer',
                    fontSize: 13,
                  }}
                >
                  {isFollowing ? '📡 视角同步中 - 点击取消' : '📡 跟随主持人视角'}
                </button>

                <div style={{ marginBottom: 16 }}>
                  <div style={{
                    color: '#94a3b8',
                    fontSize: 12,
                    marginBottom: 12,
                  }}>
                    标注工具
                  </div>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 8,
                  }}>
                    {ANNOTATION_TYPES.map((tool) => (
                      <button
                        key={tool.id}
                        onClick={() => handleToolSelect(tool.id)}
                        style={{
                          padding: '12px 8px',
                          borderRadius: 8,
                          border: selectedTool === tool.id
                            ? '1px solid #8b5cf6'
                            : '1px solid #334155',
                          background: selectedTool === tool.id
                            ? 'rgba(139, 92, 246, 0.2)'
                            : 'transparent',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span style={{ fontSize: 18 }}>{tool.icon}</span>
                        <span style={{
                          fontSize: 11,
                          color: selectedTool === tool.id ? '#a78bfa' : '#94a3b8',
                        }}>
                          {tool.label}
                        </span>
                      </button>
                    ))}
                  </div>
                  {selectedTool && (
                    <div style={{
                      marginTop: 8,
                      padding: 8,
                      background: 'rgba(139, 92, 246, 0.1)',
                      borderRadius: 6,
                      color: '#a78bfa',
                      fontSize: 11,
                      textAlign: 'center',
                    }}>
                      已选择 {ANNOTATION_TYPES.find(t => t.id === selectedTool)?.label}工具，点击地图开始绘制
                    </div>
                  )}
                </div>

                <div>
                  <div style={{
                    color: '#94a3b8',
                    fontSize: 12,
                    marginBottom: 12,
                  }}>
                    标注列表 ({annotations.length})
                  </div>
                  <div style={{
                    maxHeight: 200,
                    overflowY: 'auto',
                  }}>
                    {annotations.length === 0 ? (
                      <div style={{
                        textAlign: 'center',
                        padding: '20px 0',
                        color: '#64748b',
                        fontSize: 12,
                      }}>
                        暂无标注
                      </div>
                    ) : (
                      annotations.map((ann) => (
                        <div
                          key={ann.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '8px 12px',
                            background: 'rgba(30, 41, 59, 0.5)',
                            borderRadius: 8,
                            marginBottom: 6,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span>
                              {ANNOTATION_TYPES.find(t => t.id === ann.type)?.icon}
                            </span>
                            <span style={{ color: '#e2e8f0', fontSize: 12 }}>
                              {(ann.properties as any)?.label || ann.type}
                            </span>
                          </div>
                          <button
                            onClick={() => onDeleteAnnotation(ann.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#64748b',
                              cursor: 'pointer',
                              fontSize: 14,
                            }}
                          >
                            🗑
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
