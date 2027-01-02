(function (global) {
  'use strict';

  /**
   * Shared Serverless 2-Step QR Pairing Modal & Offline Camera Scanner
   * (works identically for Classic 10x10 and New Salvo 20x20).
   *
   * Scanner stack:
   *  1. Native hardware BarcodeDetector (Android Chrome / Brave / Edge / WebView)
   *  2. Bundled offline jsQR fallback (iOS Safari / Firefox / Desktop webcams)
   *  3. Manual Copy / Paste code fallback (no camera required)
   */

  function createP2PPairingModal(opts) {
    const edition = opts && opts.edition === 'salvo' ? 'salvo' : 'classic';
    const editionLabel = edition === 'salvo' ? 'New Salvo 20×20' : 'Classic 10×10';
    const QRLite = global.Battleship && global.Battleship.QRLite;
    const P2PRTC = global.Battleship && global.Battleship.P2PRTC;

    let overlay = null;
    let els = null;
    let activeP2P = null;
    let activeOnConnected = null;
    let activeOnCancel = null;
    let currentRole = null; // 'host' | 'guest'
    let currentStep = 'idle'; // 'host-offer' | 'host-scan' | 'guest-scan' | 'guest-answer' | 'connecting'
    let currentCode = '';
    let peerName = '';
    let myName = '';
    let cameraStream = null;
    let scanTimer = null;
    let scanBusy = false;
    let handlingCode = false;
    let lastRejectedCode = '';
    let lastRejectedUntil = 0;
    let connectHintTimer = null;
    let scanCanvas = null;
    let scanCtx = null;
    let nativeDetector = null;
    let unsubState = null;

    function ensureModalDOM() {
      if (overlay) return;
      overlay = document.createElement('div');
      overlay.id = 'p2p-pairing-modal';
      overlay.className = 'overlay hidden';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-labelledby', 'p2p-modal-heading');

      overlay.innerHTML = `
        <div class="modal-card p2p-modal-card">
          <div class="modal-top">
            <div>
              <p class="p2p-eyebrow">📡 2-DEVICE WI-FI P2P • ${editionLabel.toUpperCase()}</p>
              <h2 id="p2p-modal-heading" class="p2p-heading">Connect Two Devices</h2>
            </div>
            <button type="button" id="p2p-btn-close" class="btn btn-ghost btn-sm" aria-label="Cancel pairing">✕</button>
          </div>

          <p id="p2p-step-desc" class="p2p-step-desc"></p>
          <div id="p2p-status-pill" class="p2p-status-pill">Preparing peer connection…</div>
          <div id="p2p-error-box" class="p2p-error-box hidden"></div>

          <!-- QR Display Pane -->
          <div id="p2p-qr-pane" class="p2p-pane hidden">
            <div class="p2p-qr-frame">
              <canvas id="p2p-qr-canvas" class="p2p-qr-canvas" aria-label="Pairing QR code"></canvas>
            </div>
            <div class="p2p-qr-actions">
              <button type="button" id="p2p-btn-copy" class="btn btn-ghost btn-sm">📋 Copy Code</button>
              <button type="button" id="p2p-btn-next-scan" class="btn btn-primary hidden">📷 Scan Opponent's Answer QR →</button>
            </div>
          </div>

          <!-- Live Camera QR Scanner Pane -->
          <div id="p2p-scan-pane" class="p2p-pane hidden">
            <div class="p2p-camera-box" id="p2p-camera-box">
              <video id="p2p-video" class="p2p-video" playsinline muted autoplay></video>
              <div class="p2p-viewfinder" aria-hidden="true"></div>
              <div id="p2p-camera-fallback-msg" class="p2p-camera-msg hidden">Camera unavailable — paste code below</div>
            </div>
            <div class="p2p-paste-row">
              <input type="text" id="p2p-paste-input" class="p2p-paste-input" placeholder="Or paste BS1:… code here" autocomplete="off" spellcheck="false" />
              <button type="button" id="p2p-btn-paste-submit" class="btn btn-accent btn-sm">Connect</button>
            </div>
            <div class="p2p-scan-footer">
              <button type="button" id="p2p-btn-back-qr" class="btn btn-ghost btn-sm hidden">← Show My QR Again</button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(overlay);
      els = {
        heading: overlay.querySelector('#p2p-modal-heading'),
        btnClose: overlay.querySelector('#p2p-btn-close'),
        stepDesc: overlay.querySelector('#p2p-step-desc'),
        statusPill: overlay.querySelector('#p2p-status-pill'),
        errorBox: overlay.querySelector('#p2p-error-box'),
        qrPane: overlay.querySelector('#p2p-qr-pane'),
        qrCanvas: overlay.querySelector('#p2p-qr-canvas'),
        btnCopy: overlay.querySelector('#p2p-btn-copy'),
        btnNextScan: overlay.querySelector('#p2p-btn-next-scan'),
        scanPane: overlay.querySelector('#p2p-scan-pane'),
        video: overlay.querySelector('#p2p-video'),
        cameraFallbackMsg: overlay.querySelector('#p2p-camera-fallback-msg'),
        pasteInput: overlay.querySelector('#p2p-paste-input'),
        btnPasteSubmit: overlay.querySelector('#p2p-btn-paste-submit'),
        btnBackQr: overlay.querySelector('#p2p-btn-back-qr')
      };

      els.btnClose.addEventListener('click', cancelAndClose);
      els.btnCopy.addEventListener('click', () => {
        if (!currentCode) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard
            .writeText(currentCode)
            .then(() => {
              els.btnCopy.textContent = '✓ Copied!';
              setTimeout(() => {
                els.btnCopy.textContent = '📋 Copy Code';
              }, 1600);
            })
            .catch(() => fallbackPromptCopy());
        } else {
          fallbackPromptCopy();
        }
      });

      els.btnNextScan.addEventListener('click', () => {
        if (currentRole === 'host') {
          enterHostScanAnswer();
        }
      });

      els.btnBackQr.addEventListener('click', () => {
        if (currentRole === 'host' && currentCode) {
          stopCamera();
          showHostOfferQR();
        }
      });

      els.btnPasteSubmit.addEventListener('click', () => {
        const val = (els.pasteInput.value || '').trim();
        if (val) handleScannedCode(val, true);
      });

      els.pasteInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = (els.pasteInput.value || '').trim();
          if (val) handleScannedCode(val, true);
        }
      });
    }

    function fallbackPromptCopy() {
      try {
        window.prompt('Copy this Battleships pairing code:', currentCode);
      } catch (_) {}
    }

    function showError(msg) {
      if (!els) return;
      if (!msg) {
        els.errorBox.classList.add('hidden');
        els.errorBox.textContent = '';
        return;
      }
      els.errorBox.textContent = msg;
      els.errorBox.classList.remove('hidden');
    }

    function setStatus(text, tone) {
      if (!els) return;
      els.statusPill.textContent = text;
      els.statusPill.className = 'p2p-status-pill' + (tone ? ` p2p-status-pill--${tone}` : '');
    }

    function clearConnectHintTimer() {
      if (connectHintTimer) {
        clearTimeout(connectHintTimer);
        connectHintTimer = null;
      }
    }

    function stopCamera() {
      if (scanTimer) {
        clearInterval(scanTimer);
        scanTimer = null;
      }
      scanBusy = false;
      handlingCode = false;
      if (cameraStream) {
        try {
          cameraStream.getTracks().forEach((t) => t.stop());
        } catch (_) {}
        cameraStream = null;
      }
      if (els && els.video) {
        try {
          els.video.pause();
          els.video.srcObject = null;
        } catch (_) {}
      }
    }

    async function startCameraScanner() {
      stopCamera();
      lastRejectedCode = '';
      lastRejectedUntil = 0;
      els.cameraFallbackMsg.classList.add('hidden');
      els.pasteInput.value = '';

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        els.cameraFallbackMsg.classList.remove('hidden');
        return;
      }

      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 720 },
            height: { ideal: 720 }
          },
          audio: false
        });
        els.video.srcObject = cameraStream;
        await els.video.play();
      } catch (_) {
        els.cameraFallbackMsg.classList.remove('hidden');
        return;
      }

      // Layer 1: Native hardware BarcodeDetector (Android Chrome/Brave/Edge)
      if (!nativeDetector && typeof global.BarcodeDetector === 'function') {
        try {
          nativeDetector = new global.BarcodeDetector({ formats: ['qr_code'] });
        } catch (_) {
          nativeDetector = null;
        }
      }

      if (!scanCanvas) {
        scanCanvas = document.createElement('canvas');
        scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
      }

      scanTimer = setInterval(async () => {
        if (scanBusy || handlingCode || !els || !els.video || els.video.readyState < 2) return;
        const vw = els.video.videoWidth;
        const vh = els.video.videoHeight;
        if (vw < 40 || vh < 40) return;

        scanBusy = true;
        try {
          let foundText = null;
          if (nativeDetector) {
            try {
              const codes = await nativeDetector.detect(els.video);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                foundText = codes[0].rawValue;
              }
            } catch (_) {
              nativeDetector = null;
            }
          }

          // Layer 2: Offline jsQR fallback (iOS Safari, Firefox, Desktop webcams)
          if (!foundText && typeof global.jsQR === 'function' && scanCtx) {
            const maxDim = 480;
            const scale = Math.min(1, maxDim / Math.max(vw, vh));
            const cw = Math.max(64, Math.floor(vw * scale));
            const ch = Math.max(64, Math.floor(vh * scale));
            if (scanCanvas.width !== cw || scanCanvas.height !== ch) {
              scanCanvas.width = cw;
              scanCanvas.height = ch;
            }
            scanCtx.drawImage(els.video, 0, 0, cw, ch);
            const imgData = scanCtx.getImageData(0, 0, cw, ch);
            const res = global.jsQR(imgData.data, cw, ch, { inversionAttempts: 'dontInvert' });
            if (res && res.data) {
              foundText = res.data;
            }
          }

          if (foundText) {
            const cleaned = foundText.trim();
            if (cleaned.startsWith(P2PRTC.SIGNAL_PREFIX)) {
              if (cleaned === lastRejectedCode && Date.now() < lastRejectedUntil) {
                return;
              }
              await handleScannedCode(cleaned, false);
            }
          }
        } finally {
          scanBusy = false;
        }
      }, 110);
    }

    function showHostOfferQR() {
      currentStep = 'host-offer';
      els.heading.textContent = 'Host Match — Step 1 of 2';
      els.stepDesc.textContent =
        'Have the other player tap "Join Match" and scan this QR code, then tap the green button below to scan their Answer QR.';
      els.qrPane.classList.remove('hidden');
      els.scanPane.classList.add('hidden');
      els.btnNextScan.classList.remove('hidden');
      QRLite.drawToCanvas(els.qrCanvas, currentCode, { sizePx: 268, quiet: 4 });
    }

    function enterHostScanAnswer() {
      currentStep = 'host-scan';
      showError('');
      els.heading.textContent = 'Host Match — Step 2 of 2';
      els.stepDesc.textContent = 'Point your camera at your opponent’s Answer QR code (or paste their code below).';
      els.qrPane.classList.add('hidden');
      els.scanPane.classList.remove('hidden');
      els.btnBackQr.classList.remove('hidden');
      setStatus('Scanning for opponent’s Answer QR…');
      startCameraScanner();
    }

    function enterGuestScanOffer() {
      currentStep = 'guest-scan';
      showError('');
      els.heading.textContent = 'Join Match — Step 1 of 2';
      els.stepDesc.textContent = 'Point your camera at the Host’s QR code (both devices on the same Wi-Fi or hotspot).';
      els.qrPane.classList.add('hidden');
      els.scanPane.classList.remove('hidden');
      els.btnBackQr.classList.add('hidden');
      setStatus('Scanning for Host’s Offer QR…');
      startCameraScanner();
    }

    function showGuestAnswerQR() {
      currentStep = 'guest-answer';
      els.heading.textContent = 'Join Match — Step 2 of 2';
      els.stepDesc.textContent =
        'Show this Answer QR code to the Host’s camera. The match starts automatically once they scan it!';
      els.scanPane.classList.add('hidden');
      els.qrPane.classList.remove('hidden');
      els.btnNextScan.classList.add('hidden');
      QRLite.drawToCanvas(els.qrCanvas, currentCode, { sizePx: 268, quiet: 4 });
    }

    async function handleScannedCode(code, isManual) {
      if (!activeP2P || handlingCode) return;
      if (!isManual && code === lastRejectedCode && Date.now() < lastRejectedUntil) return;
      handlingCode = true;
      showError('');

      try {
        if (currentStep === 'host-scan') {
          setStatus('Completing direct Wi-Fi handshake…');
          try {
            const parsed = await activeP2P.acceptHostAnswer(code, edition);
            peerName = parsed.peerName || 'Player 2';
            currentStep = 'connecting';
            stopCamera();
            els.scanPane.classList.add('hidden');
            setStatus(`Connecting to ${peerName}…`, 'connecting');
            clearConnectHintTimer();
            connectHintTimer = setTimeout(() => {
              if (currentStep === 'connecting' && activeP2P && !activeP2P.isConnected()) {
                showError(
                  'Still waiting for direct connection… Make sure both devices are on the same Wi-Fi (or one phone’s hotspot) and not on guest Wi-Fi with client isolation.'
                );
              }
            }, 10000);
          } catch (err) {
            lastRejectedCode = code;
            lastRejectedUntil = Date.now() + 3500;
            showError(err.message || 'Invalid Answer code.');
            setStatus('Scanning for opponent’s Answer QR…');
          }
        } else if (currentStep === 'guest-scan') {
          setStatus('Generating Answer QR code…');
          try {
            const res = await activeP2P.acceptOfferAndCreateAnswer(code, {
              expectedEdition: edition,
              peerName: myName
            });
            currentCode = res.code;
            peerName = res.hostName || 'Player 1';
            stopCamera();
            showGuestAnswerQR();
            const routeTxt = res.candidateCount > 0 ? `${res.candidateCount} route${res.candidateCount === 1 ? '' : 's'} ready` : 'waiting';
            setStatus(`Waiting for ${peerName} to scan (${routeTxt})…`, 'connecting');
          } catch (err) {
            lastRejectedCode = code;
            lastRejectedUntil = Date.now() + 3500;
            showError(err.message || 'Invalid Offer code.');
            setStatus('Scanning for Host’s Offer QR…');
          }
        }
      } finally {
        handlingCode = false;
      }
    }

    function cleanupListeners() {
      clearConnectHintTimer();
      if (unsubState) {
        unsubState();
        unsubState = null;
      }
    }

    function closeWithoutCancel() {
      stopCamera();
      cleanupListeners();
      if (overlay) overlay.classList.add('hidden');
    }

    function cancelAndClose() {
      stopCamera();
      cleanupListeners();
      if (activeP2P && !activeP2P.isConnected()) {
        activeP2P.close();
      }
      if (overlay) overlay.classList.add('hidden');
      const cb = activeOnCancel;
      activeOnCancel = null;
      activeOnConnected = null;
      if (typeof cb === 'function') cb();
    }

    function bindConnectionWatcher(p2p) {
      cleanupListeners();
      unsubState = p2p.onStateChange((st, detail) => {
        if (st === 'connected') {
          setStatus('✓ Direct Wi-Fi P2P Connected!', 'ok');
          const cb = activeOnConnected;
          const info = { role: currentRole, peerName };
          setTimeout(() => {
            closeWithoutCancel();
            activeOnConnected = null;
            activeOnCancel = null;
            if (typeof cb === 'function') cb(info);
          }, 260);
        } else if (st === 'failed') {
          showError(detail || 'Connection failed. Make sure both devices are on the same Wi-Fi.');
          setStatus('Connection failed', 'err');
        }
      });
    }

    async function openHost({ p2p, localName, onConnected, onCancel }) {
      ensureModalDOM();
      showError('');
      activeP2P = p2p;
      activeOnConnected = onConnected;
      activeOnCancel = onCancel;
      currentRole = 'host';
      myName = localName || 'Player 1';
      peerName = 'Player 2';
      currentCode = '';

      overlay.classList.remove('hidden');
      els.heading.textContent = 'Host Match — Generating QR…';
      els.stepDesc.textContent = 'Gathering local Wi-Fi peer address…';
      els.qrPane.classList.add('hidden');
      els.scanPane.classList.add('hidden');
      setStatus('Gathering local Wi-Fi routes…');
      bindConnectionWatcher(p2p);

      try {
        const res = await p2p.createHostOffer({ edition, peerName: myName });
        currentCode = res.code;
        showHostOfferQR();
        const routeNote = res.hasPrivateLan
          ? 'Direct LAN IP ready'
          : res.hasMdns
            ? 'Local Wi-Fi (.local) ready'
            : `${res.candidateCount} route${res.candidateCount === 1 ? '' : 's'} ready`;
        setStatus(`QR Ready • ${routeNote}`, 'ok');
      } catch (err) {
        showError(err.message || 'Could not initialize WebRTC.');
        setStatus('WebRTC error', 'err');
      }
    }

    function openJoin({ p2p, localName, onConnected, onCancel }) {
      ensureModalDOM();
      showError('');
      activeP2P = p2p;
      activeOnConnected = onConnected;
      activeOnCancel = onCancel;
      currentRole = 'guest';
      myName = localName || 'Player 2';
      peerName = 'Player 1';
      currentCode = '';

      overlay.classList.remove('hidden');
      bindConnectionWatcher(p2p);
      enterGuestScanOffer();
    }

    return {
      openHost,
      openJoin,
      close: cancelAndClose
    };
  }

  const P2PUI = { createP2PPairingModal };

  global.Battleship = global.Battleship || {};
  global.Battleship.P2PUI = P2PUI;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = P2PUI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
