(function (global) {
  'use strict';

  /**
   * Serverless Peer-to-Peer WebRTC DataChannel transport + ultra-compact SDP codec
   * for 2-device Battleships (Classic 10x10 & Salvo 20x20) over offline Wi-Fi LAN / QR swap.
   *
   * Compresses a ~2,500-byte WebRTC SDP down to ~180-250 ASCII chars ("BS1:...") so it fits
   * inside a chunky, instant-scan QR Version 7-10 code with zero external servers.
   */

  const SIGNAL_PREFIX = 'BS1:';

  /* ---------- Pure-JS SHA-256 (works identically on https://, http://, file://, APK) ---------- */

  const SHA_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function sha256Hex(str) {
    const raw = [];
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 0x80) raw.push(c);
      else if (c < 0x800) raw.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else raw.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    const bitLen = raw.length * 8;
    raw.push(0x80);
    while ((raw.length % 64) !== 56) raw.push(0);
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    raw.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
    raw.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    for (let off = 0; off < raw.length; off += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] =
          ((raw[off + i * 4] << 24) |
            (raw[off + i * 4 + 1] << 16) |
            (raw[off + i * 4 + 2] << 8) |
            raw[off + i * 4 + 3]) >>>
          0;
      }
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA_K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map((n) => n.toString(16).padStart(8, '0'))
      .join('');
  }

  function randomSalt() {
    let out = '';
    for (let i = 0; i < 16; i++) {
      out += Math.floor(Math.random() * 16).toString(16);
    }
    return out;
  }

  function canonicalizePlacements(placements) {
    return (placements || [])
      .map((p) => {
        const orient = p.rotation !== undefined ? String(p.rotation) : String(p.orientation || 'H');
        return `${p.shipId}:${p.row}:${p.col}:${orient}`;
      })
      .sort()
      .join(';');
  }

  function computeFleetCommit(placements, salt) {
    return sha256Hex(`${canonicalizePlacements(placements)}|${salt}`);
  }

  function verifyFleetCommit(placements, salt, expectedHash) {
    if (!expectedHash || typeof expectedHash !== 'string') return false;
    return computeFleetCommit(placements, salt) === expectedHash;
  }

  /* ---------- Ultra-Compact SDP Codec (BS1:...) ---------- */

  const B64U = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  function hexFingerprintToB64u(colonHex) {
    const parts = colonHex.trim().split(':');
    const bytes = new Uint8Array(parts.length);
    for (let i = 0; i < parts.length; i++) {
      bytes[i] = parseInt(parts[i], 16) & 255;
    }
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      out += B64U[(b0 >> 2) & 63];
      out += B64U[((b0 & 3) << 4) | (b1 >> 4)];
      if (i + 1 < bytes.length) out += B64U[((b1 & 15) << 2) | (b2 >> 6)];
      if (i + 2 < bytes.length) out += B64U[b2 & 63];
    }
    return out;
  }

  function b64uToHexFingerprint(b64u) {
    const map = {};
    for (let i = 0; i < B64U.length; i++) map[B64U[i]] = i;
    const bytes = [];
    for (let i = 0; i < b64u.length; i += 4) {
      const v0 = map[b64u[i]] || 0;
      const v1 = map[b64u[i + 1]] || 0;
      const v2 = i + 2 < b64u.length ? map[b64u[i + 2]] || 0 : -1;
      const v3 = i + 3 < b64u.length ? map[b64u[i + 3]] || 0 : -1;
      bytes.push((v0 << 2) | (v1 >> 4));
      if (v2 >= 0) bytes.push(((v1 & 15) << 4) | (v2 >> 2));
      if (v3 >= 0) bytes.push(((v2 & 3) << 6) | v3);
    }
    return bytes
      .slice(0, 32)
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(':');
  }

  function isPrivateIpv4(ip) {
    return /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  }

  function isIpv4(ip) {
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip);
  }

  function candidateScore(c) {
    // Prefer direct private LAN IPv4 > .local mDNS > STUN srflx IPv4 > other IPv4 > non-link-local IPv6
    if (c.typ === 'host' && isPrivateIpv4(c.ip)) return 100;
    if (c.typ === 'host' && c.ip.endsWith('.local')) return 85;
    if (c.typ === 'srflx' && isIpv4(c.ip)) return 75;
    if (c.typ === 'host' && isIpv4(c.ip)) return 65;
    if (c.typ === 'host' && !c.ip.toLowerCase().startsWith('fe80:')) return 40;
    return 10;
  }

  function parseCandidatesFromSdp(sdp, extraCandidateLines) {
    const lines = String(sdp || '').split(/\r?\n/);
    if (Array.isArray(extraCandidateLines)) {
      for (let i = 0; i < extraCandidateLines.length; i++) {
        const raw = String(extraCandidateLines[i] || '').trim();
        if (!raw) continue;
        lines.push(raw.startsWith('a=') ? raw : `a=${raw}`);
      }
    }
    const seen = new Set();
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line.startsWith('a=candidate:')) continue;
      // a=candidate:<foundation> <component> <proto> <priority> <ip> <port> typ <type> ...
      const parts = line.slice('a=candidate:'.length).split(/\s+/);
      if (parts.length < 8) continue;
      const proto = parts[2].toLowerCase();
      if (proto !== 'udp') continue;
      const ip = parts[4];
      const port = parseInt(parts[5], 10);
      const typIdx = parts.indexOf('typ');
      const typ = typIdx >= 0 && parts[typIdx + 1] ? parts[typIdx + 1].toLowerCase() : 'host';
      if (!ip || !port || isNaN(port)) continue;
      // Drop loopback and IPv6 link-local noise
      if (ip === '127.0.0.1' || ip === '::1' || ip.toLowerCase().startsWith('fe80:')) continue;
      const key = `${ip}/${port}/${typ}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ip, port, typ, score: candidateScore({ ip, typ }) });
    }
    out.sort((a, b) => b.score - a.score);
    return out.slice(0, 4);
  }

  function encodeSignal(desc, meta) {
    const sdp = (desc && desc.sdp) || '';
    const type = desc && desc.type === 'answer' ? 'a' : 'o';
    const ed = meta && meta.edition === 'salvo' ? 's' : 'c';
    const cleanName = String((meta && meta.peerName) || '')
      .replace(/[|\r\n]/g, ' ')
      .trim()
      .slice(0, 18);

    const ufragM = sdp.match(/a=ice-ufrag:([^\r\n]+)/);
    const pwdM = sdp.match(/a=ice-pwd:([^\r\n]+)/);
    const fpM = sdp.match(/a=fingerprint:sha-256\s+([0-9A-Fa-f:]+)/);
    const setupM = sdp.match(/a=setup:([^\r\n]+)/);
    const midM = sdp.match(/a=mid:([^\r\n]+)/);
    const sctpM = sdp.match(/a=sctp-port:(\d+)/);

    if (!ufragM || !pwdM || !fpM) {
      throw new Error('Could not extract WebRTC ICE/DTLS parameters from SDP.');
    }

    const setupRaw = setupM ? setupM[1].trim() : type === 'o' ? 'actpass' : 'active';
    const setupCode = setupRaw === 'active' ? 'a' : setupRaw === 'passive' ? 'p' : 'x';
    const midVal = midM ? midM[1].trim() : '0';
    const sctpVal = sctpM ? sctpM[1].trim() : '5000';
    const cands = parseCandidatesFromSdp(sdp, meta && meta.extraCandidates);
    const candStr = cands
      .map((c) => {
        const tc = c.typ === 'srflx' ? 's' : c.typ === 'relay' ? 'r' : 'h';
        return `${c.ip}/${c.port}/${tc}`;
      })
      .join(',');

    const fields = [
      type,
      ed,
      ufragM[1].trim(),
      pwdM[1].trim(),
      hexFingerprintToB64u(fpM[1].trim()),
      setupCode,
      midVal === '0' ? '' : midVal,
      sctpVal === '5000' ? '' : sctpVal,
      candStr,
      cleanName
    ];
    return {
      code: SIGNAL_PREFIX + fields.join('|'),
      candidateCount: cands.length,
      hasPrivateLan: cands.some((c) => c.typ === 'host' && isPrivateIpv4(c.ip)),
      hasMdns: cands.some((c) => c.typ === 'host' && c.ip.endsWith('.local'))
    };
  }

  function decodeSignal(rawCode) {
    const trimmed = String(rawCode || '').trim();
    if (!trimmed.startsWith(SIGNAL_PREFIX)) {
      throw new Error('Invalid Battleships pairing code (must start with BS1:).');
    }
    const parts = trimmed.slice(SIGNAL_PREFIX.length).split('|');
    if (parts.length < 9) {
      throw new Error('Incomplete Battleships pairing code.');
    }
    const [typeCode, edCode, ufrag, pwd, fpB64, setupCode, midRaw, sctpRaw, candStr, peerNameRaw] = parts;
    if (typeCode !== 'o' && typeCode !== 'a') {
      throw new Error('Invalid signal type in pairing code.');
    }
    if (!ufrag || !pwd || !fpB64) {
      throw new Error('Missing ICE/DTLS fields in pairing code.');
    }

    const type = typeCode === 'a' ? 'answer' : 'offer';
    const edition = edCode === 's' ? 'salvo' : 'classic';
    const setup = setupCode === 'a' ? 'active' : setupCode === 'p' ? 'passive' : 'actpass';
    const mid = midRaw || '0';
    const sctpPort = sctpRaw || '5000';
    const fpHex = b64uToHexFingerprint(fpB64);

    const candLines = [];
    if (candStr) {
      const items = candStr.split(',').filter(Boolean);
      items.forEach((item, idx) => {
        const segs = item.split('/');
        if (segs.length < 2) return;
        const ip = segs[0];
        const port = parseInt(segs[1], 10);
        const tc = segs[2] || 'h';
        if (!ip || !port || isNaN(port)) return;
        const typ = tc === 's' ? 'srflx' : tc === 'r' ? 'relay' : 'host';
        const prio = typ === 'host' ? 2122260223 - idx * 256 : 1686052607 - idx * 256;
        const raddr = typ === 'host' ? '' : ' raddr 0.0.0.0 rport 0';
        candLines.push(`a=candidate:${idx + 1} 1 udp ${prio} ${ip} ${port} typ ${typ}${raddr}`);
      });
    }

    const lines = [
      'v=0',
      'o=- 1 2 IN IP4 127.0.0.1',
      's=-',
      't=0 0',
      `a=group:BUNDLE ${mid}`,
      'a=extmap-allow-mixed',
      'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0',
      `a=ice-ufrag:${ufrag}`,
      `a=ice-pwd:${pwd}`,
      'a=ice-options:trickle',
      `a=fingerprint:sha-256 ${fpHex}`,
      `a=setup:${setup}`,
      `a=mid:${mid}`,
      `a=sctp-port:${sctpPort}`,
      'a=max-message-size:262144',
      ...candLines,
      'a=end-of-candidates'
    ];

    return {
      type,
      edition,
      peerName: (peerNameRaw || '').trim(),
      sdp: lines.join('\r\n') + '\r\n',
      candidateCount: candLines.length
    };
  }

  /* ---------- WebRTC Peer-to-Peer DataChannel Controller ---------- */

  function isSupported() {
    return typeof global.RTCPeerConnection === 'function';
  }

  function createP2PController() {
    let pc = null;
    let dc = null;
    let role = null; // 'host' | 'guest'
    let state = 'idle'; // 'idle' | 'gathering' | 'waiting_answer' | 'connecting' | 'connected' | 'disconnected' | 'failed'
    let msgListeners = [];
    let stateListeners = [];
    let heartbeatTimer = null;
    let lastPongAt = 0;

    function setState(next, detail) {
      if (state === next && !detail) return;
      state = next;
      for (let i = 0; i < stateListeners.length; i++) {
        try {
          stateListeners[i](next, detail || null);
        } catch (_) {}
      }
    }

    function stopHeartbeat() {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    }

    function startHeartbeat() {
      stopHeartbeat();
      lastPongAt = Date.now();
      heartbeatTimer = setInterval(() => {
        if (!dc || dc.readyState !== 'open') return;
        if (Date.now() - lastPongAt > 14000) {
          setState('disconnected', 'Connection timed out');
          stopHeartbeat();
          return;
        }
        try {
          dc.send(JSON.stringify({ type: '__PING', ts: Date.now() }));
        } catch (_) {}
      }, 4000);
    }

    function wireDataChannel(channel) {
      dc = channel;
      dc.onopen = () => {
        startHeartbeat();
        setState('connected');
      };
      dc.onclose = () => {
        stopHeartbeat();
        if (state === 'connected' || state === 'connecting') {
          setState('disconnected', 'Opponent left the match');
        }
      };
      dc.onerror = () => {
        stopHeartbeat();
        if (state !== 'idle') {
          setState('failed', 'Data channel error');
        }
      };
      dc.onmessage = (ev) => {
        let data = null;
        try {
          data = JSON.parse(ev.data);
        } catch (_) {
          return;
        }
        if (!data || typeof data.type !== 'string') return;
        if (data.type === '__PING') {
          try {
            dc.send(JSON.stringify({ type: '__PONG', ts: data.ts }));
          } catch (_) {}
          return;
        }
        if (data.type === '__PONG') {
          lastPongAt = Date.now();
          return;
        }
        lastPongAt = Date.now();
        for (let i = 0; i < msgListeners.length; i++) {
          try {
            msgListeners[i](data);
          } catch (_) {}
        }
      };
    }

    function beginIceGather(conn) {
      let done = false;
      let softTimer = null;
      let hardTimer = null;
      let resolvePromise = null;
      const gathered = [];

      function finish() {
        if (done) return;
        done = true;
        clearTimeout(hardTimer);
        clearTimeout(softTimer);
        conn.removeEventListener('icegatheringstatechange', onGatherChange);
        conn.removeEventListener('icecandidate', onCand);
        if (resolvePromise) resolvePromise(gathered);
      }

      function onGatherChange() {
        if (conn.iceGatheringState === 'complete') finish();
      }

      function onCand(ev) {
        if (ev.candidate && ev.candidate.candidate) {
          gathered.push(ev.candidate.candidate);
          if (!softTimer) {
            // Fast 1050ms offline-safe window once local LAN candidate arrives (lets STUN reply if online!)
            softTimer = setTimeout(finish, 1050);
          }
        } else if (ev.candidate === null) {
          finish();
        }
      }

      // Attach listeners BEFORE setLocalDescription so no immediate candidate is ever missed
      conn.addEventListener('icegatheringstatechange', onGatherChange);
      conn.addEventListener('icecandidate', onCand);

      return {
        wait() {
          if (done || conn.iceGatheringState === 'complete') {
            finish();
            return Promise.resolve(gathered);
          }
          return new Promise((resolve) => {
            resolvePromise = resolve;
            hardTimer = setTimeout(finish, 2000);
          });
        }
      };
    }

    function initPeerConnection() {
      close(true);
      if (!isSupported()) {
        throw new Error('WebRTC is not supported in this browser.');
      }
      pc = new global.RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      });
      pc.oniceconnectionstatechange = () => {
        if (!pc) return;
        const st = pc.iceConnectionState;
        if (st === 'disconnected' || st === 'closed') {
          if (state === 'connected') setState('disconnected', 'Wi-Fi link interrupted');
        } else if (st === 'failed') {
          setState('failed', 'Could not reach peer — check both devices are on the same Wi-Fi');
        }
      };
      return pc;
    }

    async function createHostOffer(meta) {
      const conn = initPeerConnection();
      role = 'host';
      setState('gathering');
      const channel = conn.createDataChannel('battleships', { ordered: true });
      wireDataChannel(channel);
      const gather = beginIceGather(conn);
      const offer = await conn.createOffer();
      await conn.setLocalDescription(offer);
      const gathered = await gather.wait();
      const encoded = encodeSignal(conn.localDescription, {
        ...(meta || {}),
        extraCandidates: gathered
      });
      setState('waiting_answer');
      return encoded;
    }

    async function acceptHostAnswer(answerCode, expectedEdition) {
      if (!pc || role !== 'host') {
        throw new Error('No active host offer to complete.');
      }
      if (pc.signalingState && pc.signalingState !== 'have-local-offer') {
        throw new Error('Host offer already completed or expired. Tap × and host again.');
      }
      const parsed = decodeSignal(answerCode);
      if (parsed.type !== 'answer') {
        throw new Error('That is a Host Offer code — please scan the Guest Answer QR instead.');
      }
      if (expectedEdition && parsed.edition !== expectedEdition) {
        const want = expectedEdition === 'salvo' ? 'Salvo 20×20' : 'Classic 10×10';
        throw new Error(`Edition mismatch — opponent is on a different mode (expected ${want}).`);
      }
      setState('connecting');
      await pc.setRemoteDescription({ type: 'answer', sdp: parsed.sdp });
      return parsed;
    }

    async function acceptOfferAndCreateAnswer(offerCode, meta) {
      const parsed = decodeSignal(offerCode);
      if (parsed.type !== 'offer') {
        throw new Error('That is an Answer code — please scan the Host Offer QR first.');
      }
      if (meta && meta.expectedEdition && parsed.edition !== meta.expectedEdition) {
        const hostEd = parsed.edition === 'salvo' ? 'New Battleships (20×20 Salvo)' : 'Classic Battleships (10×10)';
        throw new Error(`Host is playing ${hostEd}. Switch editions to join this match.`);
      }

      const conn = initPeerConnection();
      role = 'guest';
      setState('gathering');
      conn.ondatachannel = (ev) => {
        if (ev && ev.channel) wireDataChannel(ev.channel);
      };
      const gather = beginIceGather(conn);
      await conn.setRemoteDescription({ type: 'offer', sdp: parsed.sdp });
      const answer = await conn.createAnswer();
      await conn.setLocalDescription(answer);
      const gathered = await gather.wait();
      const encoded = encodeSignal(conn.localDescription, {
        edition: parsed.edition,
        peerName: (meta && meta.peerName) || '',
        extraCandidates: gathered
      });
      setState('connecting');
      return { ...encoded, hostName: parsed.peerName };
    }

    function send(payload) {
      if (!dc || dc.readyState !== 'open') return false;
      try {
        dc.send(JSON.stringify(payload));
        return true;
      } catch (_) {
        return false;
      }
    }

    function onMessage(cb) {
      if (typeof cb === 'function') msgListeners.push(cb);
      return () => {
        msgListeners = msgListeners.filter((f) => f !== cb);
      };
    }

    function onStateChange(cb) {
      if (typeof cb === 'function') stateListeners.push(cb);
      return () => {
        stateListeners = stateListeners.filter((f) => f !== cb);
      };
    }

    function close(silent) {
      stopHeartbeat();
      if (dc) {
        try {
          dc.onopen = dc.onclose = dc.onerror = dc.onmessage = null;
          dc.close();
        } catch (_) {}
        dc = null;
      }
      if (pc) {
        try {
          pc.oniceconnectionstatechange = pc.ondatachannel = null;
          pc.close();
        } catch (_) {}
        pc = null;
      }
      role = null;
      if (!silent) {
        setState('idle');
      } else {
        state = 'idle';
      }
    }

    return {
      createHostOffer,
      acceptHostAnswer,
      acceptOfferAndCreateAnswer,
      send,
      onMessage,
      onStateChange,
      close,
      getRole: () => role,
      getState: () => state,
      isConnected: () => state === 'connected' && Boolean(dc && dc.readyState === 'open')
    };
  }

  const P2PRTC = {
    SIGNAL_PREFIX,
    isSupported,
    encodeSignal,
    decodeSignal,
    sha256Hex,
    randomSalt,
    computeFleetCommit,
    verifyFleetCommit,
    createP2PController
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.P2PRTC = P2PRTC;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = P2PRTC;
  }
})(typeof window !== 'undefined' ? window : globalThis);
