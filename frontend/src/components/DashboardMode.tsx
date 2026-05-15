import React, { useState, useEffect } from 'react';

interface Bookmark {
  id: string;
  name: string;
  camera_position: { x: number; y: number; z: number };
  camera_target: { x: number; y: number; z: number };
}

interface DashboardModeProps {
  isDashboardMode: boolean;
  onToggleDashboard: () => void;
  bookmarks: Bookmark[];
  onGoToBookmark: (bookmark: Bookmark) => void;
  snapshotData?: {
    avg_speed: number;
    congestion_ratio: number;
    vehicle_count: number;
    event_count: number;
  };
}

export default function DashboardMode({
  isDashboardMode,
  onToggleDashboard,
  bookmarks,
  onGoToBookmark,
  snapshotData,
}: DashboardModeProps) {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isCarouselActive, setIsCarouselActive] = useState(false);
  const [currentBookmarkIndex, setCurrentBookmarkIndex] = useState(0);
  const [carouselInterval, setCarouselInterval] = useState(10000);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isCarouselActive && bookmarks.length > 0) {
      const timer = setInterval(() => {
        const nextIndex = (currentBookmarkIndex + 1) % bookmarks.length;
        setCurrentBookmarkIndex(nextIndex);
        onGoToBookmark(bookmarks[nextIndex]);
      }, carouselInterval);
      return () => clearInterval(timer);
    }
  }, [isCarouselActive, currentBookmarkIndex, bookmarks, carouselInterval, onGoToBookmark]);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    });
  };

  if (!isDashboardMode) {
    return (
      <button
        onClick={onToggleDashboard}
        style={{
          position: 'absolute',
          top: 140,
          right: 20,
          padding: '12px 20px',
          borderRadius: 12,
          border: 'none',
          background: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
          color: '#fff',
          cursor: 'pointer',
          fontSize: 14,
          fontWeight: 500,
          boxShadow: '0 4px 16px rgba(14, 165, 233, 0.4)',
          zIndex: 1000,
        }}
      >
        🖥 大屏模式
      </button>
    );
  }

  return (
    <>
      <div
        style={{
          position: 'absolute',
          bottom: 30,
          right: 30,
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(30, 41, 59, 0.9))',
          borderRadius: 20,
          padding: 24,
          minWidth: 320,
          border: '1px solid rgba(59, 130, 246, 0.3)',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div style={{
          textAlign: 'center',
          marginBottom: 20,
          paddingBottom: 16,
          borderBottom: '1px solid rgba(59, 130, 246, 0.2)',
        }}>
          <div style={{
            fontSize: 48,
            fontWeight: 700,
            color: '#60a5fa',
            fontFamily: 'monospace',
            letterSpacing: 2,
          }}>
            {formatTime(currentTime)}
          </div>
          <div style={{
            fontSize: 14,
            color: '#94a3b8',
            marginTop: 4,
          }}>
            {formatDate(currentTime)}
          </div>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 12,
          marginBottom: 20,
        }}>
          <div style={{
            background: 'rgba(59, 130, 246, 0.1)',
            borderRadius: 12,
            padding: 16,
            textAlign: 'center',
          }}>
            <div style={{
              fontSize: 28,
              fontWeight: 700,
              color: '#60a5fa',
            }}>
              {snapshotData?.avg_speed?.toFixed(1) || '--'}
            </div>
            <div style={{
              fontSize: 11,
              color: '#94a3b8',
              marginTop: 2,
            }}>
              平均车速 (km/h)
            </div>
          </div>
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            borderRadius: 12,
            padding: 16,
            textAlign: 'center',
          }}>
            <div style={{
              fontSize: 28,
              fontWeight: 700,
              color: '#f87171',
            }}>
              {((snapshotData?.congestion_ratio || 0) * 100).toFixed(0)}%
            </div>
            <div style={{
              fontSize: 11,
              color: '#94a3b8',
              marginTop: 2,
            }}>
              拥堵率
            </div>
          </div>
          <div style={{
            background: 'rgba(34, 197, 94, 0.1)',
            borderRadius: 12,
            padding: 16,
            textAlign: 'center',
          }}>
            <div style={{
              fontSize: 28,
              fontWeight: 700,
              color: '#4ade80',
            }}>
              {snapshotData?.vehicle_count || '--'}
            </div>
            <div style={{
              fontSize: 11,
              color: '#94a3b8',
              marginTop: 2,
            }}>
              在线车辆
            </div>
          </div>
          <div style={{
            background: 'rgba(251, 146, 60, 0.1)',
            borderRadius: 12,
            padding: 16,
            textAlign: 'center',
          }}>
            <div style={{
              fontSize: 28,
              fontWeight: 700,
              color: '#fb923c',
            }}>
              {snapshotData?.event_count || 0}
            </div>
            <div style={{
              fontSize: 11,
              color: '#94a3b8',
              marginTop: 2,
            }}>
              交通事件
            </div>
          </div>
        </div>

        {bookmarks.length > 0 && (
          <div>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 12,
            }}>
              <span style={{ color: '#94a3b8', fontSize: 12 }}>
                视角轮播
              </span>
              <button
                onClick={() => setIsCarouselActive(!isCarouselActive)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: isCarouselActive
                    ? 'linear-gradient(135deg, #10b981, #059669)'
                    : 'rgba(59, 130, 246, 0.2)',
                  color: isCarouselActive ? '#fff' : '#60a5fa',
                  cursor: 'pointer',
                  fontSize: 11,
                }}
              >
                {isCarouselActive ? '⏸ 暂停' : '▶ 开始'}
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {bookmarks.map((bm, i) => (
                <button
                  key={bm.id}
                  onClick={() => {
                    setCurrentBookmarkIndex(i);
                    onGoToBookmark(bm);
                  }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 6,
                    border: currentBookmarkIndex === i
                      ? '1px solid #3b82f6'
                      : '1px solid #334155',
                    background: currentBookmarkIndex === i
                      ? 'rgba(59, 130, 246, 0.2)'
                      : 'transparent',
                    color: currentBookmarkIndex === i ? '#60a5fa' : '#94a3b8',
                    cursor: 'pointer',
                    fontSize: 11,
                  }}
                >
                  {i + 1}. {bm.name}
                </button>
              ))}
            </div>
            {isCarouselActive && (
              <div style={{
                marginTop: 8,
                textAlign: 'center',
                color: '#4ade80',
                fontSize: 11,
              }}>
                每个视角停留 {carouselInterval / 1000} 秒
              </div>
            )}
          </div>
        )}
      </div>

      <button
        onClick={onToggleDashboard}
        style={{
          position: 'absolute',
          top: 20,
          right: 20,
          padding: '10px 16px',
          borderRadius: 8,
          border: 'none',
          background: 'rgba(239, 68, 68, 0.2)',
          color: '#f87171',
          cursor: 'pointer',
          fontSize: 13,
          zIndex: 1000,
        }}
      >
        退出大屏模式
      </button>
    </>
  );
}
