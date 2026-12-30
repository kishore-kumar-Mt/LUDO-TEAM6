import express from 'express';
import { CreateRoomSchema, JoinRoomSchema } from '@team-ludo-6/shared';
import type { RoomService } from '../game/roomService.js';

export function createApiRouter(roomService: RoomService): express.Router {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    const info = roomService.getPersistenceInfo();
    res.json({
      ok: true,
      app: 'TEAM LUDO 6',
      persistence: info.mode,
      fallbackReason: info.fallbackReason,
      activeRooms: roomService.getActiveRoomCount(),
      timestamp: Date.now(),
    });
  });

  router.get('/rooms/:code/preview', (req, res) => {
    const preview = roomService.getRoomPreview(req.params.code);
    if (!preview) {
      res.status(404).json({ ok: false, error: 'Room not found or already closed.' });
      return;
    }
    res.json({ ok: true, room: preview });
  });

  router.post('/rooms', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!roomService.joinLimiter.allow(`create:${ip}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const parsed = CreateRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
      return;
    }
    const created = roomService.createRoom(parsed.data);
    res.status(201).json({ ok: true, ...created });
  });

  router.post('/rooms/join', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!roomService.joinLimiter.allow(`join:${ip}`)) {
      res.status(429).json({ ok: false, error: 'Too many join attempts. Please wait a moment.' });
      return;
    }
    const parsed = JoinRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
      return;
    }
    const result = roomService.joinRoom(parsed.data);
    if (!result.ok) {
      const status =
        result.code === 'ROOM_NOT_FOUND' ? 404 : result.code === 'ROOM_FULL' || result.code === 'ROOM_LOCKED' ? 409 : 400;
      res.status(status).json(result);
      return;
    }
    res.json(result);
  });

  router.get('/matches', async (req, res) => {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const matches = await roomService.getMatchHistory(limit);
    res.json({ ok: true, matches });
  });

  return router;
}
