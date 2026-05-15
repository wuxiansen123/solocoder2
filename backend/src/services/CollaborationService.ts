import pool from '../config/database';
import { v4 as uuidv4 } from 'uuid';
import { Annotation, CollaborationSession, Bookmark } from '../types/advanced';

export class CollaborationService {
  generateInviteCode(): string {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  async createSession(name: string, creatorId?: string): Promise<CollaborationSession> {
    const id = uuidv4();
    const inviteCode = this.generateInviteCode();

    await pool.query(
      `INSERT INTO collaboration_sessions (id, name, invite_code, creator_id, status)
       VALUES ($1, $2, $3, $4, 'active')`,
      [id, name, inviteCode, creatorId]
    );

    return { id, name, invite_code: inviteCode, creator_id: creatorId, status: 'active' };
  }

  async getSessionByInviteCode(inviteCode: string): Promise<CollaborationSession | null> {
    const result = await pool.query(
      `SELECT * FROM collaboration_sessions WHERE invite_code = $1 AND status = 'active'`,
      [inviteCode]
    );
    return result.rows[0] || null;
  }

  async getSession(sessionId: string): Promise<CollaborationSession | null> {
    const result = await pool.query(
      `SELECT * FROM collaboration_sessions WHERE id = $1`,
      [sessionId]
    );
    return result.rows[0] || null;
  }

  async updateSessionCamera(sessionId: string, cameraState: any): Promise<void> {
    await pool.query(
      `UPDATE collaboration_sessions SET camera_state = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [JSON.stringify(cameraState), sessionId]
    );
  }

  async closeSession(sessionId: string): Promise<void> {
    await pool.query(
      `UPDATE collaboration_sessions SET status = 'closed', updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [sessionId]
    );
  }

  async createAnnotation(annotation: Omit<Annotation, 'id' | 'created_at' | 'updated_at'>): Promise<Annotation> {
    const id = uuidv4();
    await pool.query(
      `INSERT INTO annotations (id, session_id, user_id, type, geometry, properties, style)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, annotation.session_id, annotation.user_id, annotation.type, JSON.stringify(annotation.geometry), JSON.stringify(annotation.properties || {}), JSON.stringify(annotation.style || {})]
    );
    return { ...annotation, id };
  }

  async getSessionAnnotations(sessionId: string): Promise<Annotation[]> {
    const result = await pool.query(
      `SELECT * FROM annotations WHERE session_id = $1 ORDER BY created_at ASC`,
      [sessionId]
    );
    return result.rows;
  }

  async updateAnnotation(annotationId: string, updates: Partial<Annotation>): Promise<void> {
    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (updates.geometry) {
      fields.push(`geometry = $${idx++}`);
      values.push(JSON.stringify(updates.geometry));
    }
    if (updates.properties) {
      fields.push(`properties = $${idx++}`);
      values.push(JSON.stringify(updates.properties));
    }
    if (updates.style) {
      fields.push(`style = $${idx++}`);
      values.push(JSON.stringify(updates.style));
    }

    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(annotationId);

    await pool.query(
      `UPDATE annotations SET ${fields.join(', ')} WHERE id = $${idx}`,
      values
    );
  }

  async deleteAnnotation(annotationId: string): Promise<void> {
    await pool.query(`DELETE FROM annotations WHERE id = $1`, [annotationId]);
  }

  async createBookmark(bookmark: Omit<Bookmark, 'id' | 'created_at'>): Promise<Bookmark> {
    const id = uuidv4();
    await pool.query(
      `INSERT INTO bookmarks (id, name, description, camera_position, camera_target, zoom, user_id, is_public, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, bookmark.name, bookmark.description || '', JSON.stringify(bookmark.camera_position), JSON.stringify(bookmark.camera_target), bookmark.zoom, bookmark.user_id, bookmark.is_public || false, bookmark.sort_order || 0]
    );
    return { ...bookmark, id };
  }

  async getBookmarks(userId?: string): Promise<Bookmark[]> {
    let query = `SELECT * FROM bookmarks WHERE is_public = true`;
    const params: any[] = [];

    if (userId) {
      query += ` OR user_id = $1`;
      params.push(userId);
    }
    query += ` ORDER BY sort_order ASC, created_at DESC`;

    const result = await pool.query(query, params);
    return result.rows;
  }

  async updateBookmark(bookmarkId: string, updates: Partial<Bookmark>): Promise<void> {
    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (updates.name) {
      fields.push(`name = $${idx++}`);
      values.push(updates.name);
    }
    if (updates.description) {
      fields.push(`description = $${idx++}`);
      values.push(updates.description);
    }
    if (updates.camera_position) {
      fields.push(`camera_position = $${idx++}`);
      values.push(JSON.stringify(updates.camera_position));
    }
    if (updates.camera_target) {
      fields.push(`camera_target = $${idx++}`);
      values.push(JSON.stringify(updates.camera_target));
    }
    if (updates.zoom !== undefined) {
      fields.push(`zoom = $${idx++}`);
      values.push(updates.zoom);
    }
    if (updates.sort_order !== undefined) {
      fields.push(`sort_order = $${idx++}`);
      values.push(updates.sort_order);
    }

    values.push(bookmarkId);
    await pool.query(
      `UPDATE bookmarks SET ${fields.join(', ')} WHERE id = $${idx}`,
      values
    );
  }

  async deleteBookmark(bookmarkId: string): Promise<void> {
    await pool.query(`DELETE FROM bookmarks WHERE id = $1`, [bookmarkId]);
  }
}
