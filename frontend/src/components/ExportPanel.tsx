import React, { useState } from 'react';
import jsPDF from 'jspdf';

interface ExportPanelProps {
  roads: any[];
  snapshotData?: {
    avg_speed: number;
    congestion_ratio: number;
    vehicle_count: number;
  };
  onCaptureScreenshot?: () => Promise<string>;
}

export default function ExportPanel({
  roads,
  snapshotData,
  onCaptureScreenshot,
}: ExportPanelProps) {
  const [showPanel, setShowPanel] = useState(false);

  const handleExportScreenshot = async () => {
    if (onCaptureScreenshot) {
      const dataUrl = await onCaptureScreenshot();
      const link = document.createElement('a');
      link.download = `traffic-map-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    }
  };

  const handleExportGeoJSON = () => {
    const features = roads.slice(0, 50).map((road) => ({
      type: 'Feature',
      properties: {
        road_id: road.id,
        name: road.name,
        level: road.level,
        speed_limit: road.speed_limit,
      },
      geometry: road.geometry,
    }));

    const geojson = {
      type: 'FeatureCollection',
      features,
    };

    const blob = new Blob([JSON.stringify(geojson, null, 2)], {
      type: 'application/geo+json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `traffic-data-${Date.now()}.geojson`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = async () => {
    const doc = new jsPDF();

    doc.setFontSize(24);
    doc.setTextColor(59, 130, 246);
    doc.text('智慧城市交通运行日报', 105, 30, { align: 'center' });

    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(new Date().toLocaleDateString('zh-CN'), 105, 45, { align: 'center' });

    doc.setFillColor(59, 130, 246, 0.1);
    doc.roundedRect(20, 60, 170, 50, 5, 5, 'F');

    doc.setFontSize(12);
    doc.setTextColor(50, 50, 50);
    doc.text('关键指标摘要', 30, 75);

    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    const stats = [
      { label: '平均车速', value: `${snapshotData?.avg_speed?.toFixed(1) || 0} km/h` },
      { label: '拥堵率', value: `${((snapshotData?.congestion_ratio || 0) * 100).toFixed(1)}%` },
      { label: '在线车辆', value: `${snapshotData?.vehicle_count || 0} 辆` },
      { label: '监控路段', value: `${roads.length} 条` },
    ];

    stats.forEach((stat, i) => {
      doc.text(`${stat.label}: ${stat.value}`, 30, 90 + i * 8);
    });

    doc.setFillColor(59, 130, 246, 0.1);
    doc.roundedRect(20, 125, 170, 80, 5, 5, 'F');

    doc.setFontSize(12);
    doc.setTextColor(50, 50, 50);
    doc.text('拥堵排名 TOP 10', 30, 140);

    const roadNames = roads.slice(0, 10).map((r, i) => r.name || `路段 ${i + 1}`);
    roadNames.forEach((name, i) => {
      doc.setFontSize(9);
      doc.setTextColor(80, 80, 80);
      doc.text(`${i + 1}. ${name}`, 30, 155 + i * 6);
    });

    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text('报告生成时间: ' + new Date().toLocaleString('zh-CN'), 105, 280, { align: 'center' });

    doc.save(`traffic-report-${Date.now()}.pdf`);
  };

  return (
    <>
      <button
        onClick={() => setShowPanel(true)}
        style={{
          position: 'absolute',
          top: 200,
          right: 20,
          padding: '12px 20px',
          borderRadius: 12,
          border: 'none',
          background: 'linear-gradient(135deg, #f59e0b, #d97706)',
          color: '#fff',
          cursor: 'pointer',
          fontSize: 14,
          fontWeight: 500,
          boxShadow: '0 4px 16px rgba(245, 158, 11, 0.4)',
          zIndex: 1000,
        }}
      >
        📥 数据导出
      </button>

      {showPanel && (
        <div
          style={{
            position: 'absolute',
            top: 200,
            right: 20,
            width: 280,
            background: 'rgba(15, 23, 42, 0.98)',
            borderRadius: 16,
            border: '1px solid rgba(245, 158, 11, 0.3)',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
            overflow: 'hidden',
            zIndex: 1001,
          }}
        >
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid rgba(245, 158, 11, 0.2)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <h3 style={{ margin: 0, color: '#fff', fontSize: 16 }}>
              📥 数据导出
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
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <button
                onClick={handleExportScreenshot}
                style={{
                  padding: '14px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                  color: '#fff',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <span style={{ fontSize: 18 }}>📷</span>
                <div style={{ textAlign: 'left' }}>
                  <div>高清截图</div>
                  <div style={{ fontSize: 10, opacity: 0.7 }}>3840x2160 PNG格式</div>
                </div>
              </button>

              <button
                onClick={handleExportGeoJSON}
                style={{
                  padding: '14px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#fff',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <span style={{ fontSize: 18 }}>🗺️</span>
                <div style={{ textAlign: 'left' }}>
                  <div>GeoJSON 数据</div>
                  <div style={{ fontSize: 10, opacity: 0.7 }}>包含道路属性和几何信息</div>
                </div>
              </button>

              <button
                onClick={handleExportPDF}
                style={{
                  padding: '14px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                  color: '#fff',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <span style={{ fontSize: 18 }}>📄</span>
                <div style={{ textAlign: 'left' }}>
                  <div>交通运行日报</div>
                  <div style={{ fontSize: 10, opacity: 0.7 }}>PDF格式报告</div>
                </div>
              </button>
            </div>

            <div style={{
              marginTop: 16,
              paddingTop: 16,
              borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            }}>
              <div style={{ color: '#94a3b8', fontSize: 11, textAlign: 'center' }}>
                当前可导出 {roads.length} 条道路数据
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
