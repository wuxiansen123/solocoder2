import { Request, Response } from 'express';
import { AnalysisService } from '../services/AnalysisService';
import { CollaborationService } from '../services/CollaborationService';
import { PredictionService } from '../services/PredictionService';
import pool from '../config/database';

export class AdvancedController {
  private analysisService = new AnalysisService();
  private collaborationService = new CollaborationService();
  private predictionService = new PredictionService();

  getCongestedRoads = async (req: Request, res: Response): Promise<void> => {
    try {
      const { date, limit = '20' } = req.query;
      const reportDate = date as string || new Date().toISOString().split('T')[0];
      const result = await this.analysisService.getCongestedRoads(reportDate, parseInt(limit as string));
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '获取拥堵路段排行失败' });
    }
  };

  getDistrictRanking = async (req: Request, res: Response): Promise<void> => {
    try {
      const { date } = req.query;
      const reportDate = date as string || new Date().toISOString().split('T')[0];
      const result = await this.analysisService.getDistrictRanking(reportDate);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '获取行政区拥堵排名失败' });
    }
  };

  getRoadDetail = async (req: Request, res: Response): Promise<void> => {
    try {
      const { date } = req.query;
      const reportDate = date as string || new Date().toISOString().split('T')[0];
      const result = await this.analysisService.getRoadDetail(req.params.id, reportDate);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '获取路段详情失败' });
    }
  };

  getSnapshotRange = async (req: Request, res: Response): Promise<void> => {
    try {
      const { start_time, end_time } = req.query;
      const result = await this.analysisService.getSnapshotRange(
        parseInt(start_time as string),
        parseInt(end_time as string)
      );
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '获取历史快照失败' });
    }
  };

  generateReport = async (req: Request, res: Response): Promise<void> => {
    try {
      const { date } = req.body;
      const reportDate = date || new Date().toISOString().split('T')[0];
      const result = await this.analysisService.generateDailyReport(reportDate);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '生成报告失败' });
    }
  };

  getReport = async (req: Request, res: Response): Promise<void> => {
    try {
      const { date } = req.params;
      const result = await this.analysisService.getReport(date);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '获取报告失败' });
    }
  };

  createSession = async (req: Request, res: Response): Promise<void> => {
    try {
      const { name, creator_id } = req.body;
      const result = await this.collaborationService.createSession(name, creator_id);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '创建会话失败' });
    }
  };

  joinSession = async (req: Request, res: Response): Promise<void> => {
    try {
      const { invite_code } = req.body;
      const session = await this.collaborationService.getSessionByInviteCode(invite_code);
      if (!session) {
        res.status(404).json({ success: false, message: '会话不存在或已关闭' });
        return;
      }
      const annotations = await this.collaborationService.getSessionAnnotations(session.id);
      res.json({ success: true, data: { session, annotations } });
    } catch (e) {
      res.status(500).json({ success: false, message: '加入会话失败' });
    }
  };

  closeSession = async (req: Request, res: Response): Promise<void> => {
    try {
      await this.collaborationService.closeSession(req.params.id);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ success: false, message: '关闭会话失败' });
    }
  };

  createAnnotation = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await this.collaborationService.createAnnotation(req.body);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '创建标注失败' });
    }
  };

  updateAnnotation = async (req: Request, res: Response): Promise<void> => {
    try {
      await this.collaborationService.updateAnnotation(req.params.id, req.body);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ success: false, message: '更新标注失败' });
    }
  };

  deleteAnnotation = async (req: Request, res: Response): Promise<void> => {
    try {
      await this.collaborationService.deleteAnnotation(req.params.id);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ success: false, message: '删除标注失败' });
    }
  };

  createBookmark = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await this.collaborationService.createBookmark(req.body);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '创建书签失败' });
    }
  };

  getBookmarks = async (req: Request, res: Response): Promise<void> => {
    try {
      const { user_id } = req.query;
      const result = await this.collaborationService.getBookmarks(user_id as string);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '获取书签失败' });
    }
  };

  updateBookmark = async (req: Request, res: Response): Promise<void> => {
    try {
      await this.collaborationService.updateBookmark(req.params.id, req.body);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ success: false, message: '更新书签失败' });
    }
  };

  deleteBookmark = async (req: Request, res: Response): Promise<void> => {
    try {
      await this.collaborationService.deleteBookmark(req.params.id);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ success: false, message: '删除书签失败' });
    }
  };

  predictTraffic = async (req: Request, res: Response): Promise<void> => {
    try {
      const { road_ids, from, to } = req.body;
      const result = await this.predictionService.predictTraffic(
        road_ids,
        parseInt(from),
        parseInt(to)
      );
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '预测失败' });
    }
  };

  getRoadPrediction = async (req: Request, res: Response): Promise<void> => {
    try {
      const { date } = req.query;
      const predictDate = date as string || new Date().toISOString().split('T')[0];
      const result = await this.predictionService.getPredictionForRoad(req.params.id, predictDate);
      res.json({ success: true, data: result });
    } catch (e) {
      res.status(500).json({ success: false, message: '获取路段预测失败' });
    }
  };

  exportGeoJSON = async (req: Request, res: Response): Promise<void> => {
    try {
      const { min_lng, max_lng, min_lat, max_lat, date } = req.query;
      const reportDate = date as string || new Date().toISOString().split('T')[0];

      const roadsResult = await pool.query('SELECT * FROM roads');
      const congestedRoads = await this.analysisService.getCongestedRoads(reportDate, 150);
      const congestionMap = new Map(congestedRoads.map((r: any) => [r.road_id, r]));

      const features = roadsResult.rows.map(road => {
        const congestionData = congestionMap.get(road.id);
        return {
          type: 'Feature',
          properties: {
            road_id: road.id,
            name: road.name,
            level: road.level,
            avg_speed: congestionData?.avg_speed || road.speed_limit,
            congestion_level: congestionData?.level || 1,
            speed_limit: road.speed_limit,
            district_id: road.district_id,
          },
          geometry: road.geometry,
        };
      });

      res.json({
        type: 'FeatureCollection',
        features,
      });
    } catch (e) {
      res.status(500).json({ success: false, message: '导出GeoJSON失败' });
    }
  };
}
