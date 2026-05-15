import React, { useState, useRef, useEffect } from 'react';

interface ReplayControlsProps {
  isPlaying: boolean;
  currentTime: number;
  startTime: number;
  endTime: number;
  speed: number;
  onPlay: () => void;
  onPause: () => void;
  onTimeChange: (time: number) => void;
  onSpeedChange: (speed: number) => void;
  onRangeChange: (start: number, end: number) => void;
}

const SPEED_OPTIONS = [1, 2, 4, 8];

export default function ReplayControls({
  isPlaying,
  currentTime,
  startTime,
  endTime,
  speed,
  onPlay,
  onPause,
  onTimeChange,
  onSpeedChange,
}: ReplayControlsProps) {
  const progressRef = useRef<HTMLDivElement>(null);

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  const progress = startTime !== endTime
    ? ((currentTime - startTime) / (endTime - startTime)) * 100
    : 0;

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressRef.current) return;
    const rect = progressRef.current.getBoundingClientRect();
    const percent = (e.clientX - rect.left) / rect.width;
    const newTime = startTime + percent * (endTime - startTime);
    onTimeChange(newTime);
  };

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 30,
        left: '50%',
        transform: 'translateX(-50%)',
        width: '80%',
        maxWidth: 900,
        background: 'rgba(10, 20, 40, 0.95)',
        borderRadius: 16,
        padding: 20,
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(59, 130, 246, 0.3)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ color: '#60a5fa', fontSize: 14, fontWeight: 500 }}>
            📅 {formatDate(currentTime)}
          </span>
          <span style={{ color: '#fff', fontSize: 24, fontWeight: 'bold', fontFamily: 'monospace' }}>
            {formatTime(currentTime)}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {SPEED_OPTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onSpeedChange(s)}
              style={{
                padding: '6px 12px',
                borderRadius: 6,
                border: 'none',
                background: speed === s ? '#3b82f6' : 'rgba(59, 130, 246, 0.2)',
                color: speed === s ? '#fff' : '#94a3b8',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 500,
                transition: 'all 0.2s',
              }}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      <div
        ref={progressRef}
        onClick={handleProgressClick}
        style={{
          height: 8,
          background: 'rgba(255, 255, 255, 0.1)',
          borderRadius: 4,
          cursor: 'pointer',
          position: 'relative',
          overflow: 'hidden',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            height: '100%',
            width: `${progress}%`,
            background: 'linear-gradient(90deg, #3b82f6, #60a5fa)',
            borderRadius: 4,
            transition: 'width 0.1s linear',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: `${progress}%`,
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: 16,
            height: 16,
            background: '#fff',
            borderRadius: '50%',
            boxShadow: '0 2px 8px rgba(59, 130, 246, 0.5)',
          }}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: '#94a3b8', fontSize: 12 }}>{formatTime(startTime)}</span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button
            onClick={() => onTimeChange(Math.max(startTime, currentTime - 60000))}
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              border: '1px solid rgba(59, 130, 246, 0.3)',
              background: 'transparent',
              color: '#94a3b8',
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            ← -1分钟
          </button>

          <button
            onClick={isPlaying ? onPause : onPlay}
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              border: 'none',
              background: 'linear-gradient(135deg, #3b82f6, #60a5fa)',
              color: '#fff',
              cursor: 'pointer',
              fontSize: 24,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(59, 130, 246, 0.4)',
              transition: 'transform 0.2s',
            }}
          >
            {isPlaying ? '⏸' : '▶'}
          </button>

          <button
            onClick={() => onTimeChange(Math.min(endTime, currentTime + 60000))}
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              border: '1px solid rgba(59, 130, 246, 0.3)',
              background: 'transparent',
              color: '#94a3b8',
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            +1分钟 →
          </button>
        </div>

        <span style={{ color: '#94a3b8', fontSize: 12 }}>{formatTime(endTime)}</span>
      </div>
    </div>
  );
}
