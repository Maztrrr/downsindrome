'use strict';

/**
 * DownSindrome YouTube IFrame Player & Localhost Host
 *
 * Root cause of YouTube Error 153 in CEP:
 *   Adobe CEP loads panels from `file://`, where `window.location.origin` is "null"
 *   and cross-origin `Referer` headers are omitted or `file://`. YouTube's embed
 *   endpoint rejects missing/file:// client identification with Error 153.
 *
 * Solution:
 *   1. When running under `file://` with Node.js enabled (CEP), start an in-process
 *      HTTP server bound strictly to `127.0.0.1` on an ephemeral port that serves
 *      a lightweight player host page with `Referrer-Policy: strict-origin-when-cross-origin`.
 *   2. Inside that `http://127.0.0.1:<port>` context (or directly when already on
 *      `http://` or `https://`), initialize the official YouTube IFrame Player API
 *      with `enablejsapi=1`, `origin: window.location.origin`, and
 *      `referrerpolicy="strict-origin-when-cross-origin"`.
 */

var YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function extractYouTubeVideoId(input) {
  if (!input || typeof input !== 'string') return null;
  var trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    trimmed = 'https://' + trimmed;
  }

  var parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return null;
  }

  var host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (host === 'youtu.be') {
    var shortId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    return YOUTUBE_ID_RE.test(shortId) ? shortId : null;
  }

  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    var vParam = parsed.searchParams.get('v');
    if (vParam && YOUTUBE_ID_RE.test(vParam)) return vParam;

    var parts = parsed.pathname.replace(/^\/+/, '').split('/');
    if (parts.length >= 2 && (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v')) {
      return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
    }
  }

  return null;
}

function getYouTubeErrorDetails(code) {
  var num = Number(code);
  switch (num) {
    case 2:
      return {
        code: 2,
        title: 'Invalid Video Parameter',
        message: 'YouTube Error 2: Invalid video ID or request parameter.'
      };
    case 5:
      return {
        code: 5,
        title: 'HTML5 Player Error',
        message: 'YouTube Error 5: The requested content cannot be played in the HTML5 player.'
      };
    case 100:
      return {
        code: 100,
        title: 'Video Unavailable',
        message: 'YouTube Error 100: This video was removed or marked private.'
      };
    case 101:
    case 150:
      return {
        code: num,
        title: 'Embedding Disabled',
        message: 'YouTube Error ' + num + ': The video owner does not allow embedded playback. You can still download it directly.'
      };
    case 153:
      return {
        code: 153,
        title: 'Player Configuration Error',
        message: 'YouTube Error 153: Missing or invalid client identification/referrer context. Ensure the player is hosted over HTTP/HTTPS with Referrer-Policy: strict-origin-when-cross-origin.'
      };
    default:
      return {
        code: num || 0,
        title: 'Playback Error',
        message: 'YouTube playback error (code ' + (num || 'unknown') + ').'
      };
  }
}

function buildPlayerHostHtml() {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <meta name="referrer" content="strict-origin-when-cross-origin">',
    '  <title>YouTube Player</title>',
    '  <style>',
    '    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #0d0f14; overflow: hidden; }',
    '    #player-wrap, #youtube-player { width: 100%; height: 100%; border: 0; display: block; }',
    '  </style>',
    '</head>',
    '<body>',
    '  <div id="player-wrap"><div id="youtube-player"></div></div>',
    '  <script>',
    '    (function () {',
    '      var params = new URLSearchParams(window.location.search);',
    '      var currentVideoId = params.get("v") || "";',
    '      var shouldAutoplay = params.get("autoplay") === "1" ? 1 : 0;',
    '      var player = null;',
    '      var apiLoaded = false;',
    '',
    '      function notifyParent(type, payload) {',
    '        try {',
    '          if (window.parent && window.parent !== window) {',
    '            window.parent.postMessage(Object.assign({ source: "ds-yt-host", type: type }, payload || {}), "*");',
    '          }',
    '        } catch (_) {}',
    '      }',
    '',
    '      function applyIframeAttributes() {',
    '        var el = document.getElementById("youtube-player");',
    '        if (el && el.tagName === "IFRAME") {',
    '          el.setAttribute("title", "YouTube Video Player");',
    '          el.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");',
    '          el.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share");',
    '          el.setAttribute("allowfullscreen", "");',
    '        }',
    '      }',
    '',
    '      function destroyPlayer() {',
    '        if (player && typeof player.destroy === "function") {',
    '          try { player.destroy(); } catch (_) {}',
    '        }',
    '        player = null;',
    '        var wrap = document.getElementById("player-wrap");',
    '        if (wrap) wrap.innerHTML = \'<div id="youtube-player"></div>\';',
    '      }',
    '',
    '      function createPlayer(videoId, autoplay) {',
    '        if (!videoId || !window.YT || !window.YT.Player) return;',
    '        destroyPlayer();',
    '        currentVideoId = videoId;',
    '        player = new window.YT.Player("youtube-player", {',
    '          width: "100%",',
    '          height: "100%",',
    '          videoId: videoId,',
    '          playerVars: {',
    '            autoplay: autoplay ? 1 : 0,',
    '            enablejsapi: 1,',
    '            origin: window.location.origin,',
    '            rel: 0,',
    '            modestbranding: 1,',
    '            playsinline: 1',
    '          },',
    '          events: {',
    '            onReady: function () {',
    '              applyIframeAttributes();',
    '              notifyParent("ready", { videoId: videoId, origin: window.location.origin });',
    '            },',
    '            onStateChange: function (e) {',
    '              notifyParent("state", { state: e.data, videoId: videoId });',
    '            },',
    '            onError: function (e) {',
    '              notifyParent("error", { code: e.data, videoId: videoId, origin: window.location.origin });',
    '            }',
    '          }',
    '        });',
    '        applyIframeAttributes();',
    '      }',
    '',
    '      window.onYouTubeIframeAPIReady = function () {',
    '        apiLoaded = true;',
    '        if (currentVideoId) createPlayer(currentVideoId, shouldAutoplay);',
    '      };',
    '',
    '      window.addEventListener("message", function (event) {',
    '        var data = event.data;',
    '        if (!data || data.target !== "ds-yt-host") return;',
    '        if (data.action === "load" && data.videoId) {',
    '          shouldAutoplay = data.autoplay ? 1 : 0;',
    '          if (apiLoaded) createPlayer(data.videoId, shouldAutoplay);',
    '          else currentVideoId = data.videoId;',
    '        } else if (data.action === "destroy") {',
    '          destroyPlayer();',
    '        }',
    '      });',
    '',
    '      if (!document.getElementById("yt-iframe-api-script")) {',
    '        var tag = document.createElement("script");',
    '        tag.id = "yt-iframe-api-script";',
    '        tag.src = "https://www.youtube.com/iframe_api";',
    '        document.head.appendChild(tag);',
    '      }',
    '    })();',
    '  </script>',
    '</body>',
    '</html>'
  ].join('\n');
}

var localServer = null;
var localOriginPromise = null;

function ensureLocalPlayerOrigin(httpModule) {
  if (localOriginPromise) return localOriginPromise;

  localOriginPromise = new Promise(function (resolve, reject) {
    var http = httpModule;
    if (!http) {
      try {
        var req = typeof window !== 'undefined' && typeof window.require === 'function'
          ? window.require
          : (typeof require === 'function' ? require : null);
        if (req) http = req('http');
      } catch (_) {}
    }

    if (!http) {
      return reject(new Error('HTTP module unavailable for localhost player host.'));
    }

    var html = buildPlayerHostHtml();
    localServer = http.createServer(function (req, res) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cache-Control': 'no-store'
      });
      res.end(html);
    });

    localServer.on('error', function (err) {
      localOriginPromise = null;
      reject(err);
    });

    localServer.listen(0, '127.0.0.1', function () {
      var addr = localServer.address();
      resolve('http://127.0.0.1:' + addr.port);
    });
  });

  return localOriginPromise;
}

function closeLocalPlayerHost() {
  if (localServer) {
    try { localServer.close(); } catch (_) {}
    localServer = null;
    localOriginPromise = null;
  }
}

var exported = {
  extractYouTubeVideoId: extractYouTubeVideoId,
  getYouTubeErrorDetails: getYouTubeErrorDetails,
  buildPlayerHostHtml: buildPlayerHostHtml,
  ensureLocalPlayerOrigin: ensureLocalPlayerOrigin,
  closeLocalPlayerHost: closeLocalPlayerHost
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = exported;
}
if (typeof window !== 'undefined') {
  window.DS_YouTubePlayer = exported;
}
