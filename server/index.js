const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { checkContent, CONTENT_REJECTED } = require('./contentPolicy');
const { accountAllowed, accountState } = require('./accountAccess');
const { validateConnection } = require('./connectionAccess');
const { isActivePeerRelay } = require('./activePeerRelay');
const { validatePassport, comparePassports, createConsentIntroductions } = require('./consentIntroductions');
const { createVibeRoomSessions } = require('./vibeRoomSessions');
const { randomUUID, timingSafeEqual } = require('crypto');
const { saveReport, readRecentReports, sessionIdFor, getReportBackendStatus } = require('./reportsStore');
const { attachEventLimit } = require('./eventRateLimit');
const {
  verifySocketToken,
  createConnectionProof,
  verifyDirectCallProof,
  verifyConnectionRealtimeProof,
} = require('./socketAuth');

// Staging must never pair with live web APIs, real accounts, or production
// signaling. Validate environment before starting the Socket.IO listener.
if (process.env.MEETOPIA_DEPLOY_ENV === 'staging') {
  const api = process.env.WEB_APP_URL || '';
  const origin = process.env.CORS_ORIGINS || '';
  const secret = process.env.SOCKET_AUTH_SECRET || '';
  const ref = process.env.MEETOPIA_STAGING_DB_REF || '';
  const stagingUrl = /^https:\/\/[a-z0-9.-]+$/i.test(api) &&
    api !== 'https://meetopia-live.netlify.app';
  if (!stagingUrl || !origin.split(',').includes(api) || secret.length < 32 || !/^[a-z0-9]{20}$/.test(ref)) {
    throw new Error('Staging signaling requires a separate HTTPS web host, explicit CORS, DB ref and 32+ character auth secret.');
  }
  const supabaseUrl = process.env.SUPABASE_URL || '';
  if (supabaseUrl && new URL(supabaseUrl).hostname !== `${ref}.supabase.co`) {
    throw new Error('Refusing staging signaling configuration tied to a different Supabase project.');
  }
}

const normalizeOrigin = (origin) =>
  origin ? origin.trim().replace(/^["']|["']$/g, '').replace(/\/$/, '') : origin;

const productionOrigins = process.env.MEETOPIA_DEPLOY_ENV === 'staging' ? [] : [
  'https://meetopia-live.netlify.app',
];

const configuredOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',')
  : ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3003'];

const allowedOrigins = [...new Set([...configuredOrigins, ...productionOrigins])]
  .map(normalizeOrigin)
  .filter(Boolean);

const isMeetopiaPreviewOrigin = (origin) =>
  typeof origin === 'string' &&
  process.env.MEETOPIA_DEPLOY_ENV !== 'staging' &&
  /^https:\/\/deploy-preview-\d+--meetopia-live\.netlify\.app$/.test(origin);

const corsOriginCheck = (origin, callback) => {
  const normalizedOrigin = normalizeOrigin(origin);
  const isMeetopiaPreview = isMeetopiaPreviewOrigin(normalizedOrigin);

  if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin) || isMeetopiaPreview) {
    console.log('[CORS] Allowed origin:', normalizedOrigin || '(no origin)');
    return callback(null, true);
  }

  console.warn('[CORS] Blocked origin:', normalizedOrigin);
  console.warn('[CORS] Allowed origins:', allowedOrigins);
  return callback(new Error('Not allowed by CORS'));
};

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: corsOriginCheck, credentials: true }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/health', (req, res) => {
  res.json({
    ok: true,
    environment: process.env.MEETOPIA_DEPLOY_ENV === 'staging' ? 'staging' : 'normal',
    protocol: VIBE_ROOM_PROTOCOL,
    accountCheckTimeoutMs: 15000,
    nodeEnv: process.env.NODE_ENV,
    allowedOrigins,
    reports: getReportBackendStatus(),
  });
});

function secureTokenEquals(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

app.get('/admin/reports', async (req, res) => {
  const expectedToken = process.env.REPORT_ADMIN_TOKEN;
  const authorization = req.get('authorization') || '';
  const providedToken = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length).trim()
    : '';

  if (!secureTokenEquals(providedToken, expectedToken)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
  try {
    const reports = await readRecentReports(limit);
    return res.json({ reports, backend: getReportBackendStatus() });
  } catch (err) {
    console.error('[Reports] admin fetch failed', err);
    return res.status(500).json({ error: 'Failed to load reports' });
  }
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: corsOriginCheck,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  // SDP, ICE, chat, and control events are all small. A conservative limit
  // prevents oversized Socket.IO packets from becoming a memory-exhaustion path.
  maxHttpBufferSize: 100_000,
});

// Ensure ACAO on Engine.io polling/WebSocket handshake responses (not always set by callback alone).
io.engine.on('headers', (headers, req) => {
  const normalizedOrigin = normalizeOrigin(req.headers.origin);
  const isMeetopiaPreview = isMeetopiaPreviewOrigin(normalizedOrigin);
  if (normalizedOrigin && (allowedOrigins.includes(normalizedOrigin) || isMeetopiaPreview)) {
    headers['Access-Control-Allow-Origin'] = normalizedOrigin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    console.log('[CORS] Engine headers for origin:', normalizedOrigin);
  } else if (!normalizedOrigin) {
    console.log('[CORS] Engine headers (no origin)');
  } else {
    console.warn('[CORS] Engine headers blocked:', normalizedOrigin);
    console.warn('[CORS] Allowed origins:', allowedOrigins);
  }
});

// Active 1:1 video pairs (socketId -> partnerId), authorized only after both accept or a valid direct Connection call.
const activePairs = new Map();
const vibeTargets = new Map();
const activeDatingSocketsByUser = new Map();

function addActiveSocket(userId, socketId) {
  if (!userId) return;
  const sockets = activeDatingSocketsByUser.get(userId) || new Set();
  sockets.add(socketId);
  activeDatingSocketsByUser.set(userId, sockets);
}

function removeActiveSocket(userId, socketId) {
  if (!userId) return;
  const sockets = activeDatingSocketsByUser.get(userId);
  if (!sockets) return;
  sockets.delete(socketId);
  if (sockets.size === 0) activeDatingSocketsByUser.delete(userId);
}

function activeSocketIdsForUser(userId) {
  const sockets = activeDatingSocketsByUser.get(userId);
  if (!sockets) return [];
  const active = [...sockets].filter(socketId => io.sockets.sockets.has(socketId));
  if (active.length !== sockets.size) {
    activeDatingSocketsByUser.set(userId, new Set(active));
  }
  return active;
}

function preferredActiveSocketForUser(userId) {
  const socketId = activeSocketIdsForUser(userId)[0];
  return socketId ? io.sockets.sockets.get(socketId) : null;
}

function emitToUser(userId, event, payload) {
  for (const socketId of activeSocketIdsForUser(userId)) {
    io.to(socketId).emit(event, payload);
  }
}

function isUserOnline(userId) {
  return activeSocketIdsForUser(userId).length > 0;
}

function isUserBusy(userId) {
  return activeSocketIdsForUser(userId).some(socketId => activePairs.has(socketId));
}

const pendingConnectionCalls = new Map();
const pendingCallByCallerSocket = new Map();
const CONNECTION_CALL_TTL_MS = 30 * 1000;
// Keep a short-lived memory of recent peers so "Next" does not immediately rematch the same two people.
const recentPeers = new Map();
const RECENT_PEER_TTL_MS = 10 * 60 * 1000;

function rememberRecentPeer(userId, peerId) {
  const peers = recentPeers.get(userId) || new Map();
  peers.set(peerId, Date.now());
  recentPeers.set(userId, peers);
}

function hasRecentPeer(userId, peerId) {
  const peers = recentPeers.get(userId);
  if (!peers) return false;

  const matchedAt = peers.get(peerId);
  if (!matchedAt) return false;

  if (Date.now() - matchedAt > RECENT_PEER_TTL_MS) {
    peers.delete(peerId);
    if (peers.size === 0) recentPeers.delete(userId);
    return false;
  }

  return true;
}

function isBlockedBetween(socketIdA, socketIdB) {
  const socketA = io.sockets.sockets.get(socketIdA);
  const socketB = io.sockets.sockets.get(socketIdB);
  if (!socketA || !socketB) return false;

  const userA = socketA.data.userId;
  const userB = socketB.data.userId;
  if (!userA || !userB) return false;

  return socketA.data.blockedUserIds?.has(userB) || socketB.data.blockedUserIds?.has(userA);
}

function canPair(userIdA, userIdB) {
  return (
    !hasRecentPeer(userIdA, userIdB) &&
    !hasRecentPeer(userIdB, userIdA) &&
    !isBlockedBetween(userIdA, userIdB)
  );
}

function pairUsers(userIdA, userIdB) {
  vibeTargets.delete(userIdA);
  vibeTargets.delete(userIdB);
  activePairs.set(userIdA, userIdB);
  activePairs.set(userIdB, userIdA);
  rememberRecentPeer(userIdA, userIdB);
  rememberRecentPeer(userIdB, userIdA);
  console.log(`[Signaling] paired ${userIdA} <-> ${userIdB}`);
}

function clearActivePair(socketId, notifyPeer = true) {
  vibeRooms.cancel(socketId);
  const peerId = activePairs.get(socketId);
  if (!peerId) return null;
  activePairs.delete(socketId);
  activePairs.delete(peerId);
  vibeTargets.delete(socketId);
  vibeTargets.delete(peerId);
  if (notifyPeer) {
    io.to(peerId).emit('peer-left');
    console.log(`[Signaling] peer-left: ${socketId} -> notified ${peerId}`);
  }
  return peerId;
}

function removeFromMatchQueues(socketId) {
  introductions.cancel(socketId);
}

function clearPendingConnectionCall(inviteId, callerEvent, targetEvent) {
  const invite = pendingConnectionCalls.get(inviteId);
  if (!invite) return null;

  pendingConnectionCalls.delete(inviteId);
  if (pendingCallByCallerSocket.get(invite.callerSocketId) === inviteId) {
    pendingCallByCallerSocket.delete(invite.callerSocketId);
  }
  if (invite.timeout) clearTimeout(invite.timeout);

  const callerSocket = io.sockets.sockets.get(invite.callerSocketId);
  if (callerEvent && callerSocket) {
    callerSocket.emit(callerEvent, {
      inviteId,
      connectionId: invite.connectionId,
      calleeUserId: invite.calleeUserId,
    });
  }

  if (targetEvent) {
    emitToUser(invite.calleeUserId, targetEvent, {
      inviteId,
      connectionId: invite.connectionId,
      callerUserId: invite.callerUserId,
    });
  }

  return invite;
}

function cancelPendingCallFromCaller(socketId) {
  const inviteId = pendingCallByCallerSocket.get(socketId);
  if (!inviteId) return false;
  clearPendingConnectionCall(inviteId, null, 'connection-call-cancelled');
  return true;
}

async function realtimeConnectionContext(socket, proof, details = {}) {
  const payload = verifyConnectionRealtimeProof(proof);
  if (!payload || !socket.data.userId || !payload.users.includes(socket.data.userId)) {
    return null;
  }

  const otherUserId = payload.users.find(userId => userId !== socket.data.userId);
  if (!otherUserId) return null;

  const current = await validateConnection(socket.data.userId, proof, details);
  if (!socket.connected || !current || current.connectionId !== payload.connectionId || current.otherUserId !== otherUserId) return null;

  return {
    payload,
    otherUserId,
    current,
  };
}

function leaveCurrentRoom(socket, { notifyVideoPeer = false } = {}) {
  clearActivePair(socket.id, notifyVideoPeer);
  removeFromMatchQueues(socket.id);
}

// Server-owned round state exists only for mutually approved introductions.
// Direct calls between existing Connections do not instantiate a new Vibe Room.
const vibeRooms = createVibeRoomSessions({
  canContinue: (a, b) =>
    isActivePeerRelay(activePairs, a.id, b.id) &&
    Boolean(a.data.adultConfirmed && b.data.adultConfirmed) &&
    !isBlockedBetween(a.id, b.id),
});

// Invitations do NOT create a media pair. The server grants WebRTC relay access
// only after two independently authenticated, adult participants both accept.
const introductions = createConsentIntroductions({
  // Counts only: no account IDs, names, preferences, tokens or SDP.
  onDiagnostic: summary => console.log('[MatchQueue]', JSON.stringify(summary)),
  canIntroduce: (a, b) => (
    Boolean(a.connected && b.connected && a.data.adultConfirmed && b.data.adultConfirmed) &&
    Boolean(a.data.userId && b.data.userId && a.data.userId !== b.data.userId) &&
    !activePairs.has(a.id) && !activePairs.has(b.id) &&
    !isBlockedBetween(a.id, b.id) &&
    !hasRecentPeer(a.id, b.id) && !hasRecentPeer(b.id, a.id) &&
    Boolean(comparePassports(a.data.passport, b.data.passport))
  ),
  onApproved: (a, b, { themeId }) => {
    // pairUsers is the ONLY granting operation for peer media and chat relays.
    pairUsers(a.id, b.id);
    vibeRooms.start(a, b, themeId);
    for (const [me, other] of [[a, b], [b, a]]) {
      me.emit('introduction-approved', { partnerDisplayName: other.data.displayName || 'Meetopia member' });
      me.emit('user-found', { partnerId: other.id, partnerUserId: other.data.userId });
    }
  },
});

// Protocol compatibility is an operational guard, not a security credential.
// Existing Connection messaging/calls keep working for older clients, but
// legacy clients cannot accidentally enter the new consent-only matchmaking.
const VIBE_ROOM_PROTOCOL = 3;
function requireVibeRoomProtocol(socket) {
  if (socket.handshake?.auth?.meetopiaProtocol === VIBE_ROOM_PROTOCOL) return true;
  socket.emit('match-error', {
    code: 'CLIENT_UPDATE_REQUIRED',
    message: 'Update Meetopia to join themed Co-Create sessions.',
  });
  return false;
}
function runFindUser(socket, themeId) {
  if (!requireVibeRoomProtocol(socket) || activePairs.has(socket.id)) return;
  introductions.start(socket, themeId);
}

io.use(async (socket, next) => {
  const payload = verifySocketToken(socket.handshake.auth?.token);
  if (!payload) {
    console.warn('[Auth] Rejected unauthenticated signaling connection');
    return next(new Error('AUTH_REQUIRED'));
  }

  if (!(await accountAllowed(payload.sub, payload.accountVersion))) {
    console.warn('[Auth] Account validation did not authorize connection');
    return next(new Error('AUTH_REQUIRED'));
  }
  socket.data.userId = payload.sub;
  socket.data.accountVersion = payload.accountVersion;
  socket.data.displayName = payload.displayName || null;
  socket.data.adultConfirmed = payload.adultConfirmed === true;
  socket.data.blockedUserIds = new Set(Array.isArray(payload.blocked) ? payload.blocked : []);
  socket.data.passport = validatePassport(payload.passport);
  next();
});

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  attachEventLimit(socket);
  if (socket.data.userId) {
    addActiveSocket(socket.data.userId, socket.id);
  }

  // Recheck established sockets; a restricted account cannot keep an old signed token alive.
  // An explicit restriction ends access at the next check (at most ~20 s). If the
  // check itself fails (timeout/network/5xx), retry once after 5 s; a second
  // consecutive failure still closes access, so the worst case is ~35 s.
  let accountTimer;
  let unknownStreak = 0;
  const endAccess = () => {
    leaveCurrentRoom(socket, { notifyVideoPeer: true });
    socket.emit('account-restricted', { message: 'Video access ended. Sign in again or contact support.' });
    socket.disconnect(true);
  };
  const recheck = async () => {
    if (!socket.connected) return;
    const state = await accountState(socket.data.userId, socket.data.accountVersion);
    if (!socket.connected) return;
    if (state === 'restricted') return endAccess();
    if (state === 'unknown') {
      unknownStreak += 1;
      if (unknownStreak >= 2) return endAccess();
      accountTimer = setTimeout(recheck, 5000);
      return;
    }
    unknownStreak = 0;
    accountTimer = setTimeout(recheck, 15000);
  };
  accountTimer = setTimeout(recheck, 15000);

  socket.on('vibe-room-hello', (payload, ack) => {
    if (typeof ack !== 'function') return;
    const { version, token } = payload && typeof payload === 'object' ? payload : {};
    const respond = (status) => {
      console.log('[VibeHandshake]', status);
      ack({ protocol: VIBE_ROOM_PROTOCOL, status });
    };
    if (version !== VIBE_ROOM_PROTOCOL || !requireVibeRoomProtocol(socket)) {
      respond('update-required');
      return;
    }
    // The token was JUST issued by the authenticated account API; checking it
    // on every new search prevents a long-lived socket from matching somebody
    // using stale blocks, age confirmation or Chemistry Passport settings.
    const current = verifySocketToken(token);
    if (!current || current.sub !== socket.data.userId || (socket.data.accountVersion !== undefined && current.accountVersion !== socket.data.accountVersion)) {
      respond('reauthenticate');
      return;
    }
    socket.data.adultConfirmed = current.adultConfirmed === true;
    socket.data.blockedUserIds = new Set(Array.isArray(current.blocked) ? current.blocked : []);
    socket.data.passport = validatePassport(current.passport);
    respond('ready');
  });

  socket.on('find-user', ({ themeId } = {}) => {
    if (!requireVibeRoomProtocol(socket)) return;
    if (activePairs.has(socket.id)) {
      console.log(`User ${socket.id} already paired, ignoring duplicate find-user`);
      return;
    }
    leaveCurrentRoom(socket, { notifyVideoPeer: true });
    runFindUser(socket, themeId);
  });

  socket.on('introduction-response', ({ invitationId, accept } = {}) => {
    if (!requireVibeRoomProtocol(socket)) return;
    introductions.respond(socket, invitationId, accept === true);
  });

  socket.on('vibe-room-answer', (payload = {}) => {
    if (!vibeRooms.answer(socket, payload)) {
      socket.emit('vibe-room-error', { message: 'This answer is no longer available.' });
    }
  });

  socket.on('vibe-room-next', (payload = {}) => {
    if (!vibeRooms.next(socket, payload)) {
      socket.emit('vibe-room-error', { message: 'Wait for both participants to complete this round.' });
    }
  });

  socket.on('vibe-room-contribute', (payload = {}) => {
    if (!vibeRooms.contribute(socket, payload)) {
      socket.emit('vibe-room-error', { message: 'Your contribution could not be saved to this session.' });
    }
  });
  socket.on('vibe-room-approve', (payload = {}) => {
    if (!vibeRooms.approve(socket, payload)) {
      socket.emit('vibe-room-error', { message: 'Both people must approve the current shared creation.' });
    }
  });

  socket.on('call-connection', async ({ proof } = {}) => {
    const payload = verifyDirectCallProof(proof);
    if (!payload || payload.callerId !== socket.data.userId) {
      socket.emit('direct-call-unavailable', {
        message: 'This call invitation is invalid or has expired.',
      });
      return;
    }

    if (!socket.data.adultConfirmed) {
      socket.emit('match-error', {
        code: 'ADULT_CONFIRMATION_REQUIRED',
        message: 'Confirm you are 18 or older before starting a call.',
      });
      return;
    }

    const current = await validateConnection(socket.data.userId, proof);
    if (!socket.connected) return;
    if (!current || current.connectionId !== payload.connectionId || current.otherUserId !== payload.calleeId) {
      socket.emit('direct-call-unavailable', { message: 'This Connection is no longer available.' });
      return;
    }
    const targetSocket = preferredActiveSocketForUser(payload.calleeId);

    if (
      !targetSocket ||
      !targetSocket.data.adultConfirmed ||
      activePairs.has(socket.id) ||
      introductions.hasPending(socket.id) ||
      isUserBusy(payload.calleeId) ||
      isBlockedBetween(socket.id, targetSocket.id)
    ) {
      socket.emit('direct-call-unavailable', {
        message: 'Your Connection is not available for a video call right now.',
      });
      return;
    }

    cancelPendingCallFromCaller(socket.id);

    const inviteId = randomUUID();
    const invite = {
      inviteId,
      callerSocketId: socket.id,
      callerUserId: socket.data.userId,
      callerDisplayName: socket.data.displayName || 'Your Connection',
      calleeUserId: payload.calleeId,
      connectionId: payload.connectionId,
      proof,
      expiresAt: Date.now() + CONNECTION_CALL_TTL_MS,
      timeout: null,
    };

    invite.timeout = setTimeout(() => {
      if (!pendingConnectionCalls.has(inviteId)) return;
      clearPendingConnectionCall(
        inviteId,
        'connection-call-expired',
        'connection-call-expired'
      );
    }, CONNECTION_CALL_TTL_MS);

    pendingConnectionCalls.set(inviteId, invite);
    pendingCallByCallerSocket.set(socket.id, inviteId);

    socket.emit('connection-call-ringing', {
      inviteId,
      connectionId: payload.connectionId,
      calleeUserId: payload.calleeId,
    });

    emitToUser(payload.calleeId, 'incoming-connection-call', {
      inviteId,
      connectionId: payload.connectionId,
      callerUserId: socket.data.userId,
      callerDisplayName: socket.data.displayName || 'Your Connection',
      expiresAt: invite.expiresAt,
    });

    console.log(
      `[Signaling] Connection call invite: ${socket.data.userId} -> ${payload.calleeId}`
    );
  });

  socket.on('accept-connection-call', async ({ inviteId } = {}) => {
    const invite = pendingConnectionCalls.get(inviteId);
    if (!invite || invite.expiresAt < Date.now()) {
      socket.emit('direct-call-unavailable', {
        message: 'This call invitation has expired.',
      });
      return;
    }

    if (invite.calleeUserId !== socket.data.userId) {
      socket.emit('direct-call-unavailable', {
        message: 'This call invitation does not belong to your account.',
      });
      return;
    }

    const current = await validateConnection(invite.callerUserId, invite.proof);
    // A second tab, cancellation, expiry, or a block may win while validation runs.
    if (!socket.connected || pendingConnectionCalls.get(inviteId) !== invite) return;
    const callerSocket = io.sockets.sockets.get(invite.callerSocketId);
    if (
      !current ||
      current.connectionId !== invite.connectionId ||
      current.otherUserId !== socket.data.userId ||
      !callerSocket ||
      !callerSocket.data.adultConfirmed ||
      !socket.data.adultConfirmed ||
      activePairs.has(callerSocket.id) ||
      activePairs.has(socket.id) ||
      introductions.hasPending(callerSocket.id) ||
      introductions.hasPending(socket.id) ||
      isBlockedBetween(callerSocket.id, socket.id)
    ) {
      clearPendingConnectionCall(inviteId, 'direct-call-unavailable', null);
      socket.emit('direct-call-unavailable', {
        message: 'This Connection is no longer available for a video call.',
      });
      return;
    }

    pendingConnectionCalls.delete(inviteId);
    if (pendingCallByCallerSocket.get(callerSocket.id) === inviteId) {
      pendingCallByCallerSocket.delete(callerSocket.id);
    }
    if (invite.timeout) clearTimeout(invite.timeout);

    removeFromMatchQueues(callerSocket.id);
    removeFromMatchQueues(socket.id);

    callerSocket.emit('connection-call-accepted', {
      inviteId,
      connectionId: invite.connectionId,
    });
    socket.emit('connection-call-accepted', {
      inviteId,
      connectionId: invite.connectionId,
    });
    emitToUser(invite.calleeUserId, 'connection-call-resolved', {
      inviteId,
      connectionId: invite.connectionId,
      result: 'accepted',
    });

    callerSocket.emit('user-found', {
      partnerId: socket.id,
      partnerUserId: socket.data.userId,
    });
    socket.emit('user-found', {
      partnerId: callerSocket.id,
      partnerUserId: callerSocket.data.userId,
    });

    pairUsers(callerSocket.id, socket.id);
    console.log(
      `[Signaling] accepted Connection call: ${callerSocket.data.userId} <-> ${socket.data.userId}`
    );
  });

  socket.on('decline-connection-call', ({ inviteId } = {}) => {
    const invite = pendingConnectionCalls.get(inviteId);
    if (!invite || invite.calleeUserId !== socket.data.userId) return;
    clearPendingConnectionCall(inviteId, 'connection-call-declined', null);
    emitToUser(invite.calleeUserId, 'connection-call-resolved', {
      inviteId,
      connectionId: invite.connectionId,
      result: 'declined',
    });
    socket.emit('connection-call-declined', { inviteId });
  });

  socket.on('connection-presence-query', async ({ proofs } = {}) => {
    const values = Array.isArray(proofs) ? proofs.slice(0, 100) : [];
    const presence = [];

    for (const proof of values) {
      const context = await realtimeConnectionContext(socket, proof);
      if (!context) continue;
      presence.push({
        connectionId: context.payload.connectionId,
        userId: context.otherUserId,
        online: isUserOnline(context.otherUserId),
      });
    }

    socket.emit('connection-presence-result', { presence });
  });

  socket.on('connection-message-created', async ({ proof, message } = {}) => {
    if (!message || typeof message.id !== 'string') return;
    const context = await realtimeConnectionContext(socket, proof, { messageId: message.id });
    if (!context || !context.current.message) return;

    emitToUser(context.otherUserId, 'connection-message-created', {
      connectionId: context.payload.connectionId,
      senderDisplayName: socket.data.displayName || 'A Connection',
      message: {
        ...context.current.message,
        mine: false,
      },
    });
  });

  socket.on('connection-typing', async ({ proof, typing } = {}) => {
    const context = await realtimeConnectionContext(socket, proof);
    if (!context) return;

    emitToUser(context.otherUserId, 'connection-typing', {
      connectionId: context.payload.connectionId,
      userId: socket.data.userId,
      typing: typing === true,
    });
  });

  socket.on('connection-read', async ({ proof, messageIds } = {}) => {
    if (!Array.isArray(messageIds)) return;
    const context = await realtimeConnectionContext(socket, proof, { messageIds });
    if (!context || !context.current.readMessages?.length) return;

    emitToUser(context.otherUserId, 'connection-read', {
      connectionId: context.payload.connectionId,
      userId: socket.data.userId,
      messageIds: context.current.readMessages.map(message => message.id),
      readAt: context.current.readMessages[0].readAt,
    });
  });

  socket.on('find-next-user', ({ themeId } = {}) => {
    if (!requireVibeRoomProtocol(socket)) return;
    clearActivePair(socket.id, true);
    removeFromMatchQueues(socket.id);
    runFindUser(socket, themeId);
  });

  socket.on('cancel-search', () => {
    const cancelledCall = cancelPendingCallFromCaller(socket.id);
    removeFromMatchQueues(socket.id);
    socket.emit('search-cancelled', { cancelledCall });
    console.log(`[Signaling] search/call cancelled by ${socket.id}`);
  });

  socket.on('leave-chat', () => {
    console.log(`User ${socket.id} is leaving chat`);
    clearActivePair(socket.id, true);
    removeFromMatchQueues(socket.id);
    removeActiveSocket(socket.data.userId, socket.id);
  });

  socket.on('call-user', ({ offer, to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to) || !offer) return;
    console.log(`[Signaling] call-user ${socket.id} -> ${to}`);
    socket.to(to).emit('call-made', {
      offer,
      from: socket.id,
    });
  });

  socket.on('make-answer', ({ answer, to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to) || !answer) return;
    console.log(`[Signaling] make-answer ${socket.id} -> ${to}`);
    socket.to(to).emit('answer-made', {
      answer,
      from: socket.id
    });
  });

  socket.on('ice-candidate', ({ candidate, to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to) || !candidate) return;
    socket.to(to).emit('ice-candidate', {
      candidate,
      from: socket.id
    });
  });

  socket.on('chat-message', (payload = {}, ack) => {
    const { id, text, to } = payload || {};
    const reply = result => { if (typeof ack === 'function') ack(result); };
    if (!isActivePeerRelay(activePairs, socket.id, to)) return reply({ ok: false, error: 'This conversation is unavailable.' });
    if (typeof id !== 'string' || !id || id.length > 128 || typeof text !== 'string' || !text.trim() || text.length > 2000) {
      return reply({ ok: false, error: 'Enter a message of up to 2000 characters.' });
    }
    if (!checkContent(text).allowed) return reply({ ok: false, code: 'CONTENT_REJECTED', error: CONTENT_REJECTED });
    const timestamp = Date.now();
    socket.to(to).emit('chat-message', { id, text: text.trim(), from: socket.id, timestamp });
    reply({ ok: true, timestamp });
  });

  socket.on('stream-state-change', ({ type, state, to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to)) return;
    if (!['audio', 'video'].includes(type) || typeof state !== 'boolean') return;
    socket.to(to).emit('stream-state-change', {
      type,
      state
    });
  });

  socket.on('disconnect', (reason) => {
    clearTimeout(accountTimer);
    console.log('User disconnected:', socket.id, 'reason:', reason);
    cancelPendingCallFromCaller(socket.id);
    clearActivePair(socket.id, true);
    removeFromMatchQueues(socket.id);
    removeActiveSocket(socket.data.userId, socket.id);
    recentPeers.delete(socket.id);
    for (const [userId, peers] of recentPeers.entries()) {
      peers.delete(socket.id);
      if (peers.size === 0) recentPeers.delete(userId);
    }
  });

  socket.on('typing-start', ({ to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to)) return;
    socket.to(to).emit('typing-start', { from: socket.id });
    console.log(`User ${socket.id} started typing (to ${to})`);
  });

  socket.on('typing-stop', ({ to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to)) return;
    socket.to(to).emit('typing-stop', { from: socket.id });
    console.log(`User ${socket.id} stopped typing (to ${to})`);
  });

  socket.on('mark-messages-read', ({ messageIds, to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to)) return;
    if (!Array.isArray(messageIds) || messageIds.length === 0 || messageIds.length > 100) return;

    socket.to(to).emit('message-read', {
      messageIds,
      from: socket.id
    });
    console.log(`User ${socket.id} marked messages as read: ${messageIds.length} messages`);
  });

  socket.on('vibe-tap', ({ to } = {}) => {
    if (!to || !isActivePeerRelay(activePairs, socket.id, to)) return;
    // An existing Connection call does not need new Vibe confirmation.
    // A new introduction must complete all three rounds on the server.
    if (!vibeRooms.canVibe(socket.id, to)) {
      socket.emit('vibe-room-error', { message: 'Complete The Bridge and approve your shared creation together before choosing Vibe.' });
      return;
    }

    vibeTargets.set(socket.id, to);
    socket.to(to).emit('vibe-received', { from: socket.id });
    console.log(`[Signaling] vibe-tap ${socket.id} -> ${to}`);

    if (vibeTargets.get(to) !== socket.id) return;

    const peerSocket = io.sockets.sockets.get(to);
    const userId = socket.data.userId;
    const peerUserId = peerSocket?.data.userId || null;
    const creation = vibeRooms.approvedOutcome(socket.id, to);
    const proof = userId && peerUserId && creation ? createConnectionProof(userId, peerUserId, creation) : null;

    socket.emit('mutual-vibe', {
      partnerUserId: peerUserId,
      partnerDisplayName: peerSocket?.data.displayName || null,
      connectionProof: proof,
    });
    io.to(to).emit('mutual-vibe', {
      partnerUserId: userId,
      partnerDisplayName: socket.data.displayName || null,
      connectionProof: proof,
    });
  });

  socket.on('block-user', ({ to }) => {
    if (!to || activePairs.get(socket.id) !== to) return;
    const peerSocket = io.sockets.sockets.get(to);
    const peerUserId = peerSocket?.data.userId;
    if (peerUserId) socket.data.blockedUserIds.add(peerUserId);
    clearActivePair(socket.id, true);
    removeFromMatchQueues(socket.id);
    socket.emit('blocked-user', { userId: peerUserId || null });
  });

  socket.on('report-user', (payload = {}) => {
    const reportedSocketId = payload.reportedUserId || payload.reportedSocketId;
    if (!isActivePeerRelay(activePairs, socket.id, reportedSocketId)) {
      console.warn('[Signaling] report-user missing reported user id');
      return;
    }

    saveReport({
      reporterSocketId: socket.id,
      reportedSocketId,
      category: payload.category || payload.reason || 'other',
      timestamp: payload.timestamp || Date.now(),
      reporterProfile: payload.reporterProfile || null,
      reportedProfile: payload.reportedProfile || null,
      sessionId: payload.sessionId || sessionIdFor(socket.id, reportedSocketId),
    })
      .then((record) => {
        console.log(`[Signaling] report-user from ${socket.id}:`, record.id, record.category);
      })
      .catch((err) => console.error('[Reports] save failed', err));
  });

  socket.on('reconnect-attempt', ({ to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to)) return;
    socket.to(to).emit('peer-reconnecting', { from: socket.id });
    console.log(`User ${socket.id} is attempting to reconnect with ${to}`);
  });

  socket.on('reconnect-success', ({ to } = {}) => {
    if (!isActivePeerRelay(activePairs, socket.id, to)) return;
    socket.to(to).emit('peer-reconnected', { from: socket.id });
    console.log(`User ${socket.id} has successfully reconnected with ${to}`);
  });
});

const PORT = process.env.PORT || 3003;
server.listen(PORT, () => {
  console.log(`Signaling server running on port ${PORT}`);
  console.log('[CORS] CORS_ORIGINS env:', process.env.CORS_ORIGINS || '(not set — localhost fallback)');
  console.log('[CORS] Allowed origins:', allowedOrigins.join(', ') || '(none)');
});
