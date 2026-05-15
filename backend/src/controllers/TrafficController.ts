import { Request, Response } from 'express';
import pool from '../config/database';
import { Road, TrafficEvent } from '../types';

export class TrafficController {
  private roads: Road[] = [];
  private events: TrafficEvent[] = [];

  constructor(roads: Road[]) {
    this.roads = roads;
  }

  getRoads = async (req: Request, res: Response): void => {
    const { district, level } = req.query;
    let filteredRoads = [...this.roads];

    if (district) {
      filteredRoads = filteredRoads.filter(r => r.district_id === district);
    }
    if (level) {
      filteredRoads = filteredRoads.filter(r => r.level === Number(level));
    }

    res.json({
      success: true,
      data: filteredRoads,
      total: filteredRoads.length,
    });
  };

  getRoadById = async (req: Request, res: Response): void => {
    const road = this.roads.find(r => r.id === req.params.id);
    if (!road) {
      res.status(404).json({ success: false, message: '道路未找到' });
      return;
    }
    res.json({ success: true, data: road });
  };

  getEvents = async (req: Request, res: Response): void => {
    const { status, type } = req.query;
    let filteredEvents = [...this.events];

    if (status) {
      filteredEvents = filteredEvents.filter(e => e.status === status);
    }
    if (type) {
      filteredEvents = filteredEvents.filter(e => e.type === type);
    }

    res.json({
      success: true,
      data: filteredEvents,
      total: filteredEvents.length,
    });
  };

  addEvent = (event: TrafficEvent): void => {
    this.events.push(event);
  };

  createEvent = async (req: Request, res: Response): void => {
    try {
      const event: TrafficEvent = {
        ...req.body,
        id: req.body.id || `event_${Date.now()}`,
        status: 'active',
        reported_at: new Date(),
      };
      this.events.push(event);

      await pool.query(
        `INSERT INTO traffic_events (id, type, lng, lat, description, radius, status, reported_at, estimated_recovery)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          event.id,
          event.type,
          event.lng,
          event.lat,
          event.description,
          event.radius,
          event.status,
          event.reported_at,
          event.estimated_recovery,
        ]
      );

      res.json({ success: true, data: event });
    } catch (e) {
      res.status(500).json({ success: false, message: '创建事件失败' });
    }
  };

  getSnapshots = async (req: Request, res: Response): void => {
    try {
      const { limit = 100, start_time, end_time } = req.query;
      
      let query = 'SELECT * FROM traffic_snapshots WHERE 1=1';
      const params: any[] = [];

      if (start_time) {
        params.push(start_time);
        query += ` AND timestamp >= $${params.length}`;
      }
      if (end_time) {
        params.push(end_time);
        query += ` AND timestamp <= $${params.length}`;
      }

      query += ' ORDER BY timestamp DESC LIMIT $' + (params.length + 1);
      params.push(limit);

      const result = await pool.query(query, params);
      res.json({
        success: true,
        data: result.rows,
        total: result.rows.length,
      });
    } catch (e) {
      res.status(500).json({ success: false, message: '获取快照失败' });
    }
  };

  getDistricts = async (req: Request, res: Response): void => {
    const districts = [
      { id: 'district_1', name: '东城区' },
      { id: 'district_2', name: '西城区' },
      { id: 'district_3', name: '朝阳区' },
      { id: 'district_4', name: '海淀区' },
      { id: 'district_5', name: '丰台区' },
      { id: 'district_6', name: '石景山' },
    ];
    res.json({ success: true, data: districts });
  };
}
