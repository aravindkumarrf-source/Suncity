import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { PLAYER_MAX_HEALTH, type ClientToServerMessage, type PlayerGender, type RemotePlayerState, type ServerToClientMessage, type VehicleId } from './src/game/types.ts';
import { WORLD_WIDTH, WORLD_HEIGHT } from './src/game/cityData.ts';
import { createEmailRouter } from './server/email.ts';

const isDevLifecycle = process.env.npm_lifecycle_event === 'dev';
const isRenderOrProdEnv =
  process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
const PORT = Number(process.env.PORT || (isRenderOrProdEnv ? 10000 : 3000));

const VALID_VEHICLES: Set<string> = new Set(['coupe', 'muscle', 'interceptor', 'supercar', 'roadster']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function sanitizeString(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeVehicle(value: unknown): VehicleId {
  if (typeof value === 'string' && VALID_VEHICLES.has(value)) {
    return value as VehicleId;
  }
  return 'coupe';
}

function sanitizePaint(value: unknown): string {
  if (typeof value === 'string' && HEX_COLOR_RE.test(value)) {
    return value;
  }
  return '#C83E2B';
}

function sanitizeGender(value: unknown): PlayerGender {
  return value === 'female' ? 'female' : 'male';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const server = http.createServer(app);
  // Render reverse proxy requires keepAlive/headers timeouts >= 120s to avoid intermittent 502s
  server.keepAliveTimeout = 120000;
  server.headersTimeout = 125000;

  // Authoritative online lobby state
  const players = new Map<string, RemotePlayerState>();
  const socketToId = new Map<WebSocket, string>();
  const socketToPlayerNum = new Map<WebSocket, number>();
  let nextClientSeq = 1;
  let nextPlayerNumber = 101;

  // Fast health check endpoint for hosting platforms (e.g. Render)
  app.get('/healthz', (_req, res) => {
    res.status(200).send('ok');
  });

  // Authoritative server clock endpoint (IST UTC+5:30) for daily free play resets
  app.get('/api/time', (_req, res) => {
    const nowMs = Date.now();
    const istDate = new Date(nowMs + 19800 * 1000);
    const y = istDate.getUTCFullYear();
    const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(istDate.getUTCDate()).padStart(2, '0');
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      nowMs,
      istDateKey: `${y}-${m}-${d}`,
      timezone: 'IST',
    });
  });

  // Protected email notification endpoints (Welcome & Purchase Verification)
  app.use('/api/email', createEmailRouter());

  // Lightweight health & lobby summary API
  app.get('/api/lobby', (_req, res) => {
    res.json({
      onlineCount: players.size,
      players: Array.from(players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        playerNumber: p.playerNumber,
        gender: p.gender ?? 'male',
        guardActive: Boolean(p.guardActive),
        health: p.health,
        wanted: p.wanted,
        vehicleType: p.vehicleType,
      })),
    });
  });

  // WebSocket server mounted on the same HTTP server / port
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('error', (err) => {
    console.error('WebSocket server error:', err);
  });

  function safeSend(socket: WebSocket, payload: string) {
    if (socket.readyState !== WebSocket.OPEN) return;
    try {
      socket.send(payload);
    } catch (err) {
      console.error('WebSocket send error:', err);
    }
  }

  function broadcast(payload: ServerToClientMessage, exclude?: WebSocket) {
    const raw = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client !== exclude) {
        safeSend(client, raw);
      }
    }
  }

  wss.on('connection', (ws) => {
    ws.on('error', (err) => {
      console.error('WebSocket client error:', err);
    });
    const id = `drv-${Date.now().toString(36)}-${nextClientSeq++}`;
    const playerNumber = nextPlayerNumber++;
    socketToId.set(ws, id);
    socketToPlayerNum.set(ws, playerNumber);

    // Send initial authoritative state snapshot with unique assigned lobby number
    const welcomeMsg: ServerToClientMessage = {
      type: 'welcome',
      selfId: id,
      selfNumber: playerNumber,
      players: Array.from(players.values()),
    };
    safeSend(ws, JSON.stringify(welcomeMsg));

    ws.on('message', (data) => {
      if (typeof data !== 'string' && !Buffer.isBuffer(data)) return;
      let parsed: ClientToServerMessage;
      try {
        parsed = JSON.parse(data.toString()) as ClientToServerMessage;
      } catch {
        return;
      }
      if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') return;

      if (parsed.type === 'ping') {
        safeSend(ws, JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        return;
      }

      if (parsed.type === 'player:join') {
        const assignedNum = socketToPlayerNum.get(ws) ?? nextPlayerNumber++;
        const cleanName = sanitizeString(parsed.name, 40, 'Driver');
        const isLocked = Boolean(parsed.identityLocked);
        const displayTag = isLocked ? cleanName : `${cleanName} #${assignedNum}`;
        const playerState: RemotePlayerState = {
          id,
          name: cleanName,
          playerNumber: assignedNum,
          gender: sanitizeGender(parsed.gender),
          identityLocked: isLocked,
          guardActive: Boolean(parsed.guardActive),
          x: clampNumber(parsed.x, 0, WORLD_WIDTH, 1020),
          y: clampNumber(parsed.y, 0, WORLD_HEIGHT, 1280),
          angle: clampNumber(parsed.angle, -Math.PI * 4, Math.PI * 4, 0),
          speed: 0,
          inVehicle: Boolean(parsed.inVehicle),
          vehicleType: sanitizeVehicle(parsed.vehicleType),
          paint: sanitizePaint(parsed.paint),
          wanted: clampNumber(parsed.wanted, 0, 5, 0),
          health: clampNumber(parsed.health, 0, 300, PLAYER_MAX_HEALTH),
          carryingLoot: Boolean(parsed.carryingLoot),
          isBoosting: Boolean(parsed.isBoosting),
          isFounder: Boolean(parsed.isFounder),
          updatedAt: Date.now(),
        };
        const alreadyJoined = players.has(id);
        players.set(id, playerState);

        if (!alreadyJoined) {
          broadcast({ type: 'player:joined', player: playerState }, ws);
          broadcast(
            {
              type: 'event:feed',
              author: displayTag,
              text: `${displayTag} entered Sunline City`,
              timestamp: Date.now(),
            },
            ws
          );
        } else {
          broadcast({ type: 'player:updated', player: playerState }, ws);
        }
        return;
      }

      if (parsed.type === 'player:update') {
        const current = players.get(id);
        if (!current) return;
        const next: RemotePlayerState = {
          id,
          name: current.identityLocked ? current.name : sanitizeString(parsed.name, 40, current.name),
          playerNumber: current.playerNumber,
          gender: current.identityLocked ? (current.gender ?? 'male') : (parsed.gender ? sanitizeGender(parsed.gender) : (current.gender ?? 'male')),
          identityLocked: current.identityLocked || Boolean(parsed.identityLocked),
          guardActive: typeof parsed.guardActive === 'boolean' ? parsed.guardActive : Boolean(current.guardActive),
          x: clampNumber(parsed.x, 0, WORLD_WIDTH, current.x),
          y: clampNumber(parsed.y, 0, WORLD_HEIGHT, current.y),
          angle: clampNumber(parsed.angle, -Math.PI * 4, Math.PI * 4, current.angle),
          speed: clampNumber(parsed.speed, -400, 900, 0),
          inVehicle: typeof parsed.inVehicle === 'boolean' ? parsed.inVehicle : current.inVehicle,
          vehicleType: parsed.vehicleType ? sanitizeVehicle(parsed.vehicleType) : current.vehicleType,
          paint: parsed.paint ? sanitizePaint(parsed.paint) : current.paint,
          wanted: clampNumber(parsed.wanted, 0, 5, current.wanted),
          health: clampNumber(parsed.health, 0, 300, current.health),
          carryingLoot: Boolean(parsed.carryingLoot),
          isBoosting: Boolean(parsed.isBoosting),
          isFounder: typeof parsed.isFounder === 'boolean' ? parsed.isFounder : Boolean(current.isFounder),
          updatedAt: Date.now(),
        };
        players.set(id, next);
        broadcast({ type: 'player:updated', player: next }, ws);
        return;
      }

      if (parsed.type === 'fx:shot') {
        const current = players.get(id);
        if (!current) return;
        broadcast(
          {
            type: 'fx:shot',
            id,
            shooterId: id,
            shooterName: current.name,
            shooterGuard: Boolean(current.guardActive),
            x: clampNumber(parsed.x, 0, WORLD_WIDTH, current.x),
            y: clampNumber(parsed.y, 0, WORLD_HEIGHT, current.y),
            angle: clampNumber(parsed.angle, -Math.PI * 4, Math.PI * 4, current.angle),
          },
          ws
        );
        return;
      }

      if (parsed.type === 'fx:takedown') {
        const victim = players.get(id);
        if (!victim) return;
        const killerId = sanitizeString(parsed.killerId, 64, '');
        const killer = killerId ? players.get(killerId) : undefined;
        // Authoritative Guard Mode check: no PvP takedowns while either player is guarded
        if (victim.guardActive || killer?.guardActive) return;
        const killerName = killer?.name ?? sanitizeString(parsed.killerName, 28, 'Rival Driver');
        broadcast({
          type: 'fx:takedown',
          killerId: killer?.id ?? killerId,
          killerName,
          targetId: id,
          targetName: victim.name,
          timestamp: Date.now(),
        });
        broadcast({
          type: 'event:feed',
          author: killerName,
          text: `${killerName} took down ${victim.name}`,
          timestamp: Date.now(),
        });
        return;
      }

      if (parsed.type === 'event:announce') {
        const current = players.get(id);
        if (!current) return;
        const text = sanitizeString(parsed.text, 96, '');
        if (!text) return;
        broadcast({
          type: 'event:feed',
          author: current.name,
          text,
          timestamp: Date.now(),
        });
      }
    });

    ws.on('close', () => {
      const leavingId = socketToId.get(ws);
      socketToId.delete(ws);
      socketToPlayerNum.delete(ws);
      if (leavingId && players.has(leavingId)) {
        const leaver = players.get(leavingId);
        players.delete(leavingId);
        broadcast({ type: 'player:left', id: leavingId });
        if (leaver) {
          broadcast({
            type: 'event:feed',
            author: leaver.name,
            text: `${leaver.name} left the city`,
            timestamp: Date.now(),
          });
        }
      }
    });
  });

  // Periodic stale client cleanup (safety net)
  setInterval(() => {
    const now = Date.now();
    for (const [id, p] of players.entries()) {
      if (now - p.updatedAt > 45000) {
        players.delete(id);
        broadcast({ type: 'player:left', id });
      }
    }
  }, 15000);

  const baseDir = import.meta.dirname ?? process.cwd();
  const distCandidates = [
    path.resolve(baseDir, 'dist'),
    path.resolve(baseDir, '..', 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  const distPath = distCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) ?? distCandidates[0];
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));

  const useStaticDist = hasBuiltDist && (isRenderOrProdEnv || !isDevLifecycle);

  if (useStaticDist) {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else if (isRenderOrProdEnv) {
    console.error(`Production build missing at ${distPath}. Run "npm run build" before starting.`);
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.status(503).send('Sunline City build is missing. Please run npm run build && npm run build:server.');
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.on('error', (err) => {
    console.error('HTTP server error:', err);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    wss.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Sunline City server listening on http://0.0.0.0:${PORT} (mode=${useStaticDist ? 'static-production' : isRenderOrProdEnv ? 'production-missing-dist' : 'development'}, dist=${hasBuiltDist})`
    );
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
