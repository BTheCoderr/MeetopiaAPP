// Per-socket fixed-window event limit. Generous enough for ICE bursts, typing
// and Vibe Room traffic; a flooding client is told why and disconnected.
function createEventLimiter({ limit = 300, windowMs = 10_000, now = Date.now } = {}) {
  let windowStart = now();
  let count = 0;
  return function allow() {
    const t = now();
    if (t - windowStart >= windowMs) { windowStart = t; count = 0; }
    count += 1;
    return count <= limit;
  };
}

function attachEventLimit(socket, options) {
  const allow = createEventLimiter(options);
  let tripped = false;
  socket.use((packet, next) => {
    if (allow()) return next();
    if (!tripped) {
      tripped = true;
      console.warn('[RateLimit] disconnecting socket after event flood', socket.id);
      socket.emit('rate-limited', { message: 'Too many actions in a short time. Please reconnect.' });
      setImmediate(() => socket.disconnect(true));
    }
  });
}

module.exports = { createEventLimiter, attachEventLimit };
