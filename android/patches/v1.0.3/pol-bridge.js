(function(){
  // === Pol Studio Bridge v1.1.0 ===
  // 1. Preserve WebGL drawing buffer for crisp 1-tap PNG snapshots & WebM video recording
  try {
    var _origGetCtx = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, attrs) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
        var merged = Object.assign({ preserveDrawingBuffer: true, antialias: true }, attrs || {});
        return _origGetCtx.call(this, type, merged);
      }
      return _origGetCtx.call(this, type, attrs);
    };
  } catch (_) {}

  // 2. Runtime QA Telemetry Collector (used by artifact_verify MCP tool)
  var _qaErrors = [];
  var _origConsoleErr = console.error;
  try {
    console.error = function() {
      try {
        var msg = Array.prototype.slice.call(arguments).map(function(a) {
          return typeof a === 'object' ? (a && a.message ? a.message : JSON.stringify(a)) : String(a);
        }).join(' ');
        if (_qaErrors.length < 25) _qaErrors.push({ type: 'console.error', message: msg.slice(0, 320) });
      } catch (_) {}
      return _origConsoleErr.apply(console, arguments);
    };
    window.addEventListener('error', function(ev) {
      if (_qaErrors.length < 25) {
        _qaErrors.push({
          type: 'runtime',
          message: String(ev.message || 'Script error').slice(0, 320),
          line: ev.lineno || 0,
          col: ev.colno || 0
        });
      }
    });
    window.addEventListener('unhandledrejection', function(ev) {
      if (_qaErrors.length < 25) {
        var r = ev.reason;
        _qaErrors.push({
          type: 'promise',
          message: String((r && r.message) || r || 'Unhandled promise rejection').slice(0, 320)
        });
      }
    });
  } catch (_) {}

  var _activeRecorder = null;
  var _activeChunks = [];
  var _activeTimer = null;
  var _activeFilename = 'pol-video.webm';
  var _scrollLocked = false;
  var _touchGuard = function(e) { if (_scrollLocked) e.stopPropagation(); };

  function notifyParent(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      }
    } catch (_) {}
  }

  function findBestCanvas(target) {
    if (target && typeof target === 'string') {
      var el = document.querySelector(target);
      if (el && el.tagName === 'CANVAS') return el;
    } else if (target && target.tagName === 'CANVAS') {
      return target;
    }
    var canvases = Array.prototype.slice.call(document.querySelectorAll('canvas'));
    if (!canvases.length) return null;
    canvases.sort(function(a, b) {
      return (b.width * b.height) - (a.width * a.height);
    });
    return canvases[0];
  }

  function pickRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    var cands = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (var i = 0; i < cands.length; i++) {
      try {
        if (MediaRecorder.isTypeSupported(cands[i])) return cands[i];
      } catch (_) {}
    }
    return '';
  }

  function tryGetAudioTracks() {
    try {
      if (window.Tone && Tone.getContext) {
        var ctx = Tone.getContext().rawContext;
        if (ctx && ctx.createMediaStreamDestination && Tone.Destination) {
          if (!window.__polAudioDest) {
            window.__polAudioDest = ctx.createMediaStreamDestination();
            Tone.Destination.connect(window.__polAudioDest);
          }
          return window.__polAudioDest.stream.getAudioTracks();
        }
      }
    } catch (_) {}
    return [];
  }

  function checkCanvasNonBlank(canvas) {
    try {
      var w = canvas.width || 0, h = canvas.height || 0;
      if (w < 4 || h < 4) return { ok: false, reason: 'tiny_canvas', width: w, height: h };
      var probe = document.createElement('canvas');
      probe.width = 24; probe.height = 24;
      var ctx = probe.getContext('2d');
      ctx.drawImage(canvas, 0, 0, 24, 24);
      var data = ctx.getImageData(0, 0, 24, 24).data;
      var firstR = data[0], firstG = data[1], firstB = data[2], firstA = data[3];
      var diffPixels = 0, nonTransparent = 0;
      for (var i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 10) nonTransparent++;
        if (Math.abs(data[i] - firstR) + Math.abs(data[i + 1] - firstG) + Math.abs(data[i + 2] - firstB) + Math.abs(data[i + 3] - firstA) > 12) {
          diffPixels++;
        }
      }
      return {
        ok: nonTransparent > 10 && diffPixels > 6,
        width: w, height: h,
        nonTransparent: nonTransparent,
        variedPixels: diffPixels
      };
    } catch (e) {
      return { ok: true, reason: 'probe_restricted' };
    }
  }

  var api = {
    version: '1.1.0',

    downloadBlob: function(blob, filename) {
      try {
        if (window.parent && window.parent !== window) {
          var r = new FileReader();
          r.onload = function() {
            var s = String(r.result || '');
            var c = s.indexOf(',');
            notifyParent({
              __polArtifactDownload: true,
              filename: filename || 'artifact-export.bin',
              mime: blob.type || 'application/octet-stream',
              base64: c >= 0 ? s.slice(c + 1) : s
            });
          };
          r.readAsDataURL(blob);
          return;
        }
      } catch (_) {}
      var u = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = u; a.download = filename || 'artifact-export.bin';
      document.body.appendChild(a); a.click();
      setTimeout(function(){ URL.revokeObjectURL(u); a.remove(); }, 1500);
    },

    downloadText: function(text, filename, mime) {
      this.downloadBlob(new Blob([text], { type: mime || 'text/plain;charset=utf-8' }), filename);
    },

    copyText: function(text) {
      try {
        if (window.parent && window.parent !== window) {
          notifyParent({ __polArtifactCopy: true, text: String(text || '') });
          return;
        }
      } catch (_) {}
      try { navigator.clipboard.writeText(String(text || '')); } catch (_) {}
    },

    polyforkUrl: function(path) {
      return '/pol-proxy/polyfork/' + String(path || '').replace(/^\/+/, '');
    },

    setScrollLock: function(locked) {
      _scrollLocked = !!locked;
      try {
        document.documentElement.style.touchAction = _scrollLocked ? 'none' : '';
        document.documentElement.style.overscrollBehavior = _scrollLocked ? 'contain' : '';
        if (document.body) {
          document.body.style.touchAction = _scrollLocked ? 'none' : '';
          document.body.style.overscrollBehavior = _scrollLocked ? 'contain' : '';
        }
      } catch (_) {}
      notifyParent({ __polArtifactScrollLock: true, locked: _scrollLocked });
      return _scrollLocked;
    },

    captureRetinaPng: function(target, filename, scale, bgColor) {
      var fname = filename || ('pol-poster-' + Date.now() + '.png');
      var mult = Math.max(1, Math.min(4, Number(scale) || 2));
      var canvas = findBestCanvas(target);
      if (canvas) {
        try {
          var out = document.createElement('canvas');
          out.width = Math.max(canvas.width, Math.round((canvas.clientWidth || canvas.width) * mult));
          out.height = Math.max(canvas.height, Math.round((canvas.clientHeight || canvas.height) * mult));
          var ctx = out.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          if (bgColor) {
            ctx.fillStyle = bgColor;
            ctx.fillRect(0, 0, out.width, out.height);
          }
          ctx.drawImage(canvas, 0, 0, out.width, out.height);
          out.toBlob(function(blob) {
            if (blob) api.downloadBlob(blob, fname);
          }, 'image/png');
          return true;
        } catch (_) {}
      }
      var svg = document.querySelector('svg');
      if (svg) {
        try {
          var rect = svg.getBoundingClientRect();
          var w = Math.max(960, Math.round((rect.width || 800) * mult));
          var h = Math.max(640, Math.round((rect.height || 600) * mult));
          var xml = new XMLSerializer().serializeToString(svg);
          var svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
          var url = URL.createObjectURL(svgBlob);
          var img = new Image();
          img.onload = function() {
            var c = document.createElement('canvas');
            c.width = w; c.height = h;
            var g = c.getContext('2d');
            if (bgColor !== 'transparent') {
              g.fillStyle = bgColor || '#0d1117';
              g.fillRect(0, 0, w, h);
            }
            g.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(url);
            c.toBlob(function(b){ if (b) api.downloadBlob(b, fname); }, 'image/png');
          };
          img.src = url;
          return true;
        } catch (_) {}
      }
      return api.capturePng(target, fname);
    },

    capturePng: function(target, filename) {
      var fname = filename || ('pol-snap-' + Date.now() + '.png');
      var canvas = findBestCanvas(target);
      if (canvas) {
        try {
          if (canvas.toBlob) {
            canvas.toBlob(function(blob) {
              if (blob) api.downloadBlob(blob, fname);
            }, 'image/png');
            return true;
          }
          var dataUrl = canvas.toDataURL('image/png');
          var comma = dataUrl.indexOf(',');
          notifyParent({
            __polArtifactDownload: true,
            filename: fname,
            mime: 'image/png',
            base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
          });
          return true;
        } catch (e) {
          notifyParent({ __polArtifactToast: true, text: 'خطا در عکس گرفتن از بوم: ' + (e.message || e) });
          return false;
        }
      }
      return api.captureRetinaPng(target, fname, 2);
    },

    isRecording: function() {
      return !!(_activeRecorder && _activeRecorder.state === 'recording');
    },

    startRecording: function(target, filename, fps, maxMs, onDone) {
      if (api.isRecording()) return true;
      var canvas = findBestCanvas(target);
      if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
        notifyParent({ __polArtifactToast: true, text: 'این کارت بوم قابل ضبط ویدئو ندارد (از PNG یا ذخیره HTML استفاده کنید)' });
        notifyParent({ __polArtifactRecState: true, recording: false });
        if (onDone) onDone(false);
        return false;
      }
      try {
        var stream = canvas.captureStream(fps || 30);
        var audioTracks = tryGetAudioTracks();
        if (audioTracks && audioTracks.length) {
          audioTracks.forEach(function(t){ try { stream.addTrack(t); } catch (_) {} });
        }
        var mime = pickRecorderMime();
        var opts = mime ? { mimeType: mime, videoBitsPerSecond: 6000000 } : { videoBitsPerSecond: 6000000 };
        _activeChunks = [];
        _activeFilename = filename || ('pol-video-' + Date.now() + '.webm');
        _activeRecorder = new MediaRecorder(stream, opts);
        _activeRecorder.ondataavailable = function(ev) {
          if (ev.data && ev.data.size > 0) _activeChunks.push(ev.data);
        };
        _activeRecorder.onstop = function() {
          if (_activeTimer) { clearTimeout(_activeTimer); _activeTimer = null; }
          var blob = new Blob(_activeChunks, { type: mime || 'video/webm' });
          _activeChunks = [];
          _activeRecorder = null;
          notifyParent({ __polArtifactRecState: true, recording: false });
          if (blob.size > 0) api.downloadBlob(blob, _activeFilename);
          if (onDone) onDone(blob.size > 0);
        };
        _activeRecorder.start(200);
        notifyParent({ __polArtifactRecState: true, recording: true });
        if (maxMs && maxMs > 400) {
          _activeTimer = setTimeout(function(){ api.stopRecording(); }, maxMs);
        }
        return true;
      } catch (e) {
        _activeRecorder = null;
        notifyParent({ __polArtifactRecState: true, recording: false });
        notifyParent({ __polArtifactToast: true, text: 'خطا در شروع ضبط ویدئو: ' + (e.message || e) });
        if (onDone) onDone(false);
        return false;
      }
    },

    stopRecording: function() {
      if (_activeTimer) { clearTimeout(_activeTimer); _activeTimer = null; }
      if (_activeRecorder && _activeRecorder.state !== 'inactive') {
        try { _activeRecorder.stop(); } catch (_) {}
      }
    },

    recordVideo: function(target, durationMs, filename, fps) {
      return api.startRecording(target, filename, fps || 30, durationMs || 6000);
    },

    recordExactLoop: function(target, durationMs, filename, fps) {
      var dur = Math.max(1000, Math.min(60000, Number(durationMs) || 8000));
      var rate = Math.max(15, Math.min(60, Number(fps) || 30));
      var fname = filename || ('pol-loop-' + Math.round(dur / 1000) + 's.webm');
      return new Promise(function(resolve) {
        notifyParent({ __polArtifactToast: true, text: 'در حال ضبط دقیق لوپ (' + (dur / 1000).toFixed(1) + ' ثانیه)...' });
        var started = api.startRecording(target, fname, rate, dur, function(ok) {
          resolve(ok);
        });
        if (!started) resolve(false);
      });
    },

    qaAudit: function() {
      var vw = window.innerWidth || document.documentElement.clientWidth || 360;
      var vh = window.innerHeight || document.documentElement.clientHeight || 640;
      var sw = Math.max(document.documentElement.scrollWidth || 0, document.body ? document.body.scrollWidth : 0);
      var sh = Math.max(document.documentElement.scrollHeight || 0, document.body ? document.body.scrollHeight : 0);
      var overflowX = Math.max(0, sw - vw);
      var canvases = Array.prototype.slice.call(document.querySelectorAll('canvas'));
      var svgs = Array.prototype.slice.call(document.querySelectorAll('svg'));
      var canvasChecks = canvases.slice(0, 5).map(checkCanvasNonBlank);
      var textLen = (document.body && document.body.innerText) ? document.body.innerText.trim().length : 0;
      var buttons = document.querySelectorAll('button,a,[role="button"],input,select').length;
      return {
        ok: _qaErrors.length === 0 && overflowX <= 8 && (textLen > 12 || canvases.length > 0 || svgs.length > 0),
        viewport: { width: vw, height: vh },
        document: { scrollWidth: sw, scrollHeight: sh, horizontalOverflowPx: overflowX },
        errors: _qaErrors.slice(0, 20),
        errorCount: _qaErrors.length,
        canvasCount: canvases.length,
        canvasChecks: canvasChecks,
        svgCount: svgs.length,
        interactiveControls: buttons,
        visibleTextLength: textLen,
        title: document.title || ''
      };
    }
  };

  window.PolArtifact = api;
  window.PolBridge = api;
  window.__polQaAudit = api.qaAudit;

  window.addEventListener('touchmove', _touchGuard, { passive: true });

  window.addEventListener('message', function(ev) {
    var d = ev && ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.__polCmd === 'capturePng') {
      api.captureRetinaPng(null, d.filename || ('pol-snap-' + Date.now() + '.png'), d.scale || 2);
    } else if (d.__polCmd === 'toggleRecord') {
      if (api.isRecording()) api.stopRecording();
      else api.startRecording(null, d.filename || ('pol-video-' + Date.now() + '.webm'), 30, 30000);
    } else if (d.__polCmd === 'recordExactLoop') {
      api.recordExactLoop(null, d.durationMs || 10000, d.filename, d.fps || 30);
    } else if (d.__polCmd === 'setScrollLock') {
      api.setScrollLock(!!d.locked);
    }
  });
})();
