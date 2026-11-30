/**
 * DownSindrome Standalone Bundle
 * Works seamlessly in file:// protocol, local HTTP servers, and Adobe CEP After Effects panels.
 */

(function () {
  'use strict';

  // --- 1. Validation & Platform Utilities ---
  const YOUTUBE_REGEX = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|v\/|embed\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([a-zA-Z0-9_-]{11})/;
  const INSTAGRAM_REGEX = /^(https?:\/\/)?(www\.)?instagram\.com\/(p|reel|reels|tv)\/([a-zA-Z0-9_-]+)/;

  function detectPlatform(url) {
    if (!url || typeof url !== 'string') return null;
    const cleanUrl = url.trim();
    if (YOUTUBE_REGEX.test(cleanUrl)) return 'youtube';
    if (INSTAGRAM_REGEX.test(cleanUrl)) return 'instagram';
    return null;
  }

  function isValidUrl(url) {
    return detectPlatform(url) !== null;
  }

  function extractYouTubeId(url) {
    if (!url) return null;
    if (typeof window !== 'undefined' && window.DS_YouTubePlayer && typeof window.DS_YouTubePlayer.extractYouTubeVideoId === 'function') {
      return window.DS_YouTubePlayer.extractYouTubeVideoId(url);
    }
    const match = url.trim().match(YOUTUBE_REGEX);
    return match ? match[5] : null;
  }

  function extractInstagramId(url) {
    if (!url) return null;
    const match = url.trim().match(INSTAGRAM_REGEX);
    return match ? match[4] : null;
  }

  // --- 2. Settings Management ---
  const SETTINGS_KEY = 'downsindrome_settings';
  const DEFAULT_SETTINGS = {
    downloadDirectory: 'C:/Users/User/Videos/DownSindrome',
    autoImportToAE: true,
    showNotifications: true,
    hardwareAcceleration: true
  };

  const Settings = {
    get() {
      try {
        const stored = localStorage.getItem(SETTINGS_KEY);
        return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : { ...DEFAULT_SETTINGS };
      } catch (e) {
        return { ...DEFAULT_SETTINGS };
      }
    },
    save(updates) {
      try {
        const current = this.get();
        const merged = { ...current, ...updates };
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
        return merged;
      } catch (e) {
        return DEFAULT_SETTINGS;
      }
    }
  };

  // --- 3. Central Reactive State ---
  const state = {
    url: '',
    platform: 'youtube', // Active YouTube by default matching mockup
    format: 'mp4',       // Active MP4 by default matching mockup
    quality: 'Quality',
    qualityOptions: [
      { id: 'best', label: 'Best Available' },
      { id: '2160p', label: '2160p (4K)' },
      { id: '1440p', label: '1440p (2K)' },
      { id: '1080p', label: '1080p (FHD)' },
      { id: '720p', label: '720p (HD)' },
      { id: '480p', label: '480p (SD)' },
      { id: '360p', label: '360p (Low)' },
      { id: '240p', label: '240p (Mobile)' },
      { id: '144p', label: '144p (Saver)' },
      { id: 'audio', label: 'Audio Only (320k)' }
    ],
    mediaInfo: null,
    status: 'idle', // 'idle' | 'analyzing' | 'ready' | 'downloading' | 'complete' | 'error'
    progress: {
      stage: 'Preparing...',
      percent: 0,
      speed: '0 MB/s',
      eta: '--:--'
    },
    lastDownload: null,
    errorMessage: '',
    isSettingsOpen: false,
    isPlayingPreview: false
  };

  const listeners = [];
  function subscribe(fn) {
    listeners.push(fn);
  }
  function updateState(updates) {
    Object.assign(state, updates);
    listeners.forEach(fn => fn(state));
  }

  // --- 4. Downloader Engine & Metadata ---
  let isCancelled = false;

  async function fetchMediaMetadata(url, platform) {
    if (platform === 'youtube') {
      const videoId = extractYouTubeId(url);
      let title = 'Cinematic Visuals Reel';
      let author = 'Creator Studio';
      let thumbnail = videoId ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg` : '';

      try {
        const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
        if (res.ok) {
          const data = await res.json();
          title = data.title || title;
          author = data.author_name || author;
          if (data.thumbnail_url) thumbnail = data.thumbnail_url;
        }
      } catch (err) {
        console.warn('oEmbed notice:', err);
      }

      // Fetch thumbnail via Node.js as data URI so older AE (Chromium 61) never fails on modern TLS certs
      if (thumbnail) {
        try {
          const https = typeof require === 'function' ? require('https') : (window.require && window.require('https'));
          if (https) {
            const dataUri = await new Promise((resolve) => {
              const req = https.get(thumbnail, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
                if (res.statusCode !== 200) { res.resume(); return resolve(null); }
                const chunks = [];
                res.on('data', (c) => chunks.push(c));
                res.on('end', () => {
                  const mime = res.headers['content-type'] || 'image/jpeg';
                  resolve(`data:${mime};base64,${Buffer.concat(chunks).toString('base64')}`);
                });
              });
              req.on('error', () => resolve(null));
              req.setTimeout(6000, () => { req.destroy(); resolve(null); });
            });
            if (dataUri) thumbnail = dataUri;
          }
        } catch (_) { }
      }

      return {
        platform: 'youtube',
        id: videoId,
        url,
        title,
        author,
        thumbnail,
        durationFormatted: '03:42',
        embedUrl: videoId ? `https://www.youtube.com/embed/${videoId}?autoplay=1` : null,
        formats: [
          { id: 'best', label: 'Best Available' },
          { id: '2160p', label: '2160p (4K)' },
          { id: '1440p', label: '1440p (2K)' },
          { id: '1080p', label: '1080p (FHD)' },
          { id: '720p', label: '720p (HD)' },
          { id: '480p', label: '480p (SD)' },
          { id: '360p', label: '360p (Low)' },
          { id: '240p', label: '240p (Mobile)' },
          { id: '144p', label: '144p (Saver)' },
          { id: 'audio', label: 'Audio Only (320k)' }
        ]
      };
    } else {
      const mediaId = extractInstagramId(url);
      let title = `Instagram Post (${mediaId || 'Media'})`;
      let author = '@instagram';
      let thumbnail = '';
      let durationFormatted = '--:--';

      const node = getNodeContext();
      const bins = getBinaries(node);
      if (node && bins) {
        try {
          const jsonText = await new Promise((resolve, reject) => {
            const child = node.cp.spawn(
              bins.ytDlpPath,
              ['--dump-single-json', '--no-playlist', '--skip-download', '--no-warnings', url],
              { windowsHide: true, shell: false }
            );
            let out = '';
            let err = '';
            const timer = setTimeout(() => {
              try { child.kill(); } catch (_) { }
              reject(new Error('Instagram metadata lookup timed out'));
            }, 25000);
            child.stdout.on('data', (d) => { out += d.toString('utf8'); });
            child.stderr.on('data', (d) => { err += d.toString('utf8'); });
            child.on('error', (e) => { clearTimeout(timer); reject(e); });
            child.on('close', (code) => {
              clearTimeout(timer);
              if (code === 0 && out.trim()) resolve(out);
              else reject(new Error(err || `yt-dlp exited with code ${code}`));
            });
          });

          const data = JSON.parse(jsonText);
          if (data.title && !/^video by /i.test(data.title)) {
            title = data.title;
          } else if (data.description) {
            title = String(data.description).split(/[\r\n]+/)[0].slice(0, 80).trim() || data.title || title;
          } else if (data.title) {
            title = data.title;
          }
          author = data.uploader || data.channel || (data.uploader_id ? `@${data.uploader_id}` : author);
          if (typeof data.duration === 'number' && Number.isFinite(data.duration)) {
            const mins = Math.floor(data.duration / 60);
            const secs = Math.floor(data.duration % 60);
            durationFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
          }

          let rawThumb = data.thumbnail || '';
          if (!rawThumb && Array.isArray(data.thumbnails) && data.thumbnails.length > 0) {
            rawThumb = data.thumbnails[data.thumbnails.length - 1].url || '';
          }
          if (rawThumb) {
            thumbnail = rawThumb;
            // Fetch via Node.js to avoid Instagram CDN CORP/Referer blocking in CEF <img>
            try {
              const https = typeof require === 'function' ? require('https') : (window.require && window.require('https'));
              if (https) {
                const dataUri = await new Promise((resolve) => {
                  const req = https.get(rawThumb, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
                    if (res.statusCode !== 200) { res.resume(); return resolve(null); }
                    const chunks = [];
                    res.on('data', (c) => chunks.push(c));
                    res.on('end', () => {
                      const mime = res.headers['content-type'] || 'image/jpeg';
                      resolve(`data:${mime};base64,${Buffer.concat(chunks).toString('base64')}`);
                    });
                  });
                  req.on('error', () => resolve(null));
                  req.setTimeout(8000, () => { req.destroy(); resolve(null); });
                });
                if (dataUri) thumbnail = dataUri;
              }
            } catch (_) { }
          }
        } catch (err) {
          Debug.log('INSTAGRAM META', err.message, 'stderr');
        }
      }

      return {
        platform: 'instagram',
        id: mediaId,
        url,
        title,
        author,
        thumbnail,
        durationFormatted,
        embedUrl: null,
        formats: [
          { id: 'best', label: 'Best Available' },
          { id: 'original', label: 'Original Quality' }
        ]
      };
    }
  }

  // --- 5. Debug Console Subsystem (Ctrl+Alt+F12) ---
  const Debug = {
    history: [],
    historyIdx: -1,

    log(tag, msg, type = 'info') {
      const time = new Date().toLocaleTimeString();
      const terminal = document.getElementById('debug-terminal-output');
      if (!terminal) return;

      const line = document.createElement('div');
      line.className = 'debug-log-line';

      const timeEl = document.createElement('span');
      timeEl.className = 'debug-log-time';
      timeEl.textContent = `[${time}]`;

      const tagEl = document.createElement('span');
      tagEl.className = `debug-log-tag ${type}`;
      tagEl.textContent = `[${tag}]`;

      const msgEl = document.createElement('span');
      msgEl.className = 'debug-log-msg';
      msgEl.textContent = typeof msg === 'string' ? msg : JSON.stringify(msg, null, 2);

      line.appendChild(timeEl);
      line.appendChild(tagEl);
      line.appendChild(msgEl);
      terminal.appendChild(line);

      // Keep DOM bounded so long sessions don't accumulate memory
      while (terminal.children.length > 250) {
        terminal.removeChild(terminal.firstChild);
      }

      terminal.scrollTop = terminal.scrollHeight;
    },

    clear() {
      const terminal = document.getElementById('debug-terminal-output');
      if (terminal) {
        terminal.innerHTML = '';
        this.log('SYSTEM', 'Debug console cleared.', 'info');
      }
    },

    toggle(force) {
      const drawer = document.getElementById('debug-drawer');
      if (!drawer) return;
      const isOpen = drawer.classList.contains('open');
      const shouldOpen = typeof force === 'boolean' ? force : !isOpen;

      if (shouldOpen) {
        drawer.classList.add('open');
        drawer.setAttribute('aria-hidden', 'false');
        const input = document.getElementById('debug-input');
        if (input) setTimeout(() => input.focus(), 150);
      } else {
        drawer.classList.remove('open');
        drawer.setAttribute('aria-hidden', 'true');
      }
    },

    pushHistory(cmd) {
      if (cmd && (!this.history.length || this.history[this.history.length - 1] !== cmd)) {
        this.history.push(cmd);
      }
      this.historyIdx = this.history.length;
    },

    getPreviousCommand() {
      if (this.history.length === 0) return null;
      if (this.historyIdx > 0) this.historyIdx--;
      return this.history[this.historyIdx] || '';
    },

    getNextCommand() {
      if (this.historyIdx < this.history.length - 1) {
        this.historyIdx++;
        return this.history[this.historyIdx];
      }
      this.historyIdx = this.history.length;
      return '';
    },

    async testEnvironment() {
      this.log('TEST', 'Checking extension runtime environment...', 'info');
      const node = getNodeContext();
      if (node) {
        const pVersions = (typeof process !== 'undefined' && process.versions) || {};
        this.log('ENV', `Node.js: ACTIVE (v${pVersions.node || 'unknown'})`, 'stdout');
        this.log('ENV', `Platform: ${node.os.platform()} (${node.os.arch()})`, 'stdout');
        this.log('ENV', `Home Dir: ${node.os.homedir()}`, 'stdout');
      } else {
        this.log('ENV', 'Node.js in window: INACTIVE (Checking Local Engine bridge...)', 'info');
      }

      if (typeof window !== 'undefined' && window.CSInterface) {
        try {
          const cs = new window.CSInterface();
          const hostEnv = cs.getHostEnvironment ? cs.getHostEnvironment() : null;
          const hostId = hostEnv ? hostEnv.appId : 'Unknown';
          const extPath = cs.getSystemPath(window.SystemPath.EXTENSION);
          this.log('CEP', `Host App: ${hostId} | Extension Path: ${extPath}`, 'stdout');
        } catch (e) {
          this.log('CEP', `CSInterface error: ${e.message}`, 'stderr');
        }
      } else {
        this.log('CEP', 'CSInterface: Not loaded (Running in browser context)', 'info');
      }

      const bins = getBinaries(node);
      if (bins) {
        this.log('BINARIES', `Found yt-dlp: ${bins.ytDlpPath}`, 'stdout');
        this.log('BINARIES', `Found ffmpeg: ${bins.ffmpegPath}`, 'stdout');
        if (node) {
          try {
            const ver = node.cp.spawnSync(bins.ytDlpPath, ['--version'], { windowsHide: true, encoding: 'utf8' });
            this.log('YT-DLP VER', ver.stdout ? ver.stdout.trim() : 'Executed', 'stdout');
          } catch (e) {
            this.log('YT-DLP ERR', e.message, 'stderr');
          }
        }
      } else {
        this.log('BINARIES', 'Binaries not detected in CEP bundle. Expected yt-dlp.exe in bin/ directory.', 'stderr');
      }
    },

    async testDownload() {
      this.log('TEST', 'Starting real media download test...', 'info');
      const targetUrl = state.url || 'https://youtu.be/PkDKopDZid4';
      const urlInput = document.getElementById('url-input');
      if (urlInput) urlInput.value = targetUrl;
      updateState({ url: targetUrl, platform: 'youtube' });
      this.log('TEST', `Target URL: ${targetUrl}`, 'cmd');

      const info = await fetchMediaMetadata(targetUrl, 'youtube');
      updateState({ mediaInfo: info, status: 'ready' });
      this.log('TEST', `Metadata resolved: "${info.title}"`, 'stdout');
      await runDownload();
    },

    async runCommand(rawCmd) {
      const trimmed = rawCmd.trim();
      if (!trimmed) return;
      this.pushHistory(trimmed);
      this.log('USER', trimmed, 'cmd');

      const parts = trimmed.split(' ');
      const command = parts[0].toLowerCase();
      const rest = parts.slice(1).join(' ');

      const node = getNodeContext();

      switch (command) {
        case 'help':
          this.log('HELP', 'Available Console Commands:', 'info');
          this.log('HELP', '  env           - Check Node.js, CEP, and Local Engine environment', 'info');
          this.log('HELP', '  bins          - Query real yt-dlp and ffmpeg paths and versions', 'info');
          this.log('HELP', '  dl [url]      - Run real media download with live process output', 'info');
          this.log('HELP', '  exec <cmd>    - Execute Windows shell command (e.g. dir, ping, yt-dlp)', 'info');
          this.log('HELP', '  eval <js>     - Evaluate JavaScript in extension panel context', 'info');
          this.log('HELP', '  state         - Dump current reactive UI state', 'info');
          this.log('HELP', '  settings      - View saved user configuration', 'info');
          this.log('HELP', '  open          - Open download folder in Windows Explorer', 'info');
          this.log('HELP', '  clear         - Clear terminal screen', 'info');
          break;

        case 'env':
          await this.testEnvironment();
          break;

        case 'bins':
          // Check local engine first
          try {
            const bRes = await fetch('http://localhost:8081/api/bins');
            if (bRes.ok) {
              const bData = await bRes.json();
              this.log('BINS', `yt-dlp: ${bData.ytDlpPath}`, 'stdout');
              this.log('YT-DLP', `yt-dlp version: ${bData.ytDlpVersion}`, 'stdout');
              this.log('BINS', `ffmpeg: ${bData.ffmpegPath}`, 'stdout');
              this.log('FFMPEG', `FFmpeg version: ${bData.ffmpegVersion}`, 'stdout');
              return;
            }
          } catch (e) { }

          const bins = getBinaries(node);
          if (bins) {
            this.log('BINS', `Directory: ${bins.binDir}`, 'stdout');
            this.log('BINS', `yt-dlp: ${bins.ytDlpPath}`, 'stdout');
            this.log('BINS', `ffmpeg: ${bins.ffmpegPath}`, 'stdout');
            if (node) {
              try {
                const ytv = node.cp.spawnSync(bins.ytDlpPath, ['--version'], { windowsHide: true, encoding: 'utf8' });
                this.log('YT-DLP', `yt-dlp version: ${ytv.stdout ? ytv.stdout.trim() : 'OK'}`, 'stdout');
              } catch (e) {
                this.log('YT-DLP', `Error checking version: ${e.message}`, 'stderr');
              }
              try {
                const ffv = node.cp.spawnSync(bins.ffmpegPath, ['-version'], { windowsHide: true, encoding: 'utf8' });
                const firstLine = ffv.stdout ? ffv.stdout.split('\n')[0] : 'OK';
                this.log('FFMPEG', `FFmpeg version: ${firstLine}`, 'stdout');
              } catch (e) {
                this.log('FFMPEG', `Error checking version: ${e.message}`, 'stderr');
              }
            }
          } else {
            this.log('BINS', 'No binaries found. Ensure serve.ps1 is running or bin/ contains yt-dlp.exe and ffmpeg.exe', 'error');
          }
          break;

        case 'dl':
        case 'download':
          if (rest) {
            const urlInput = document.getElementById('url-input');
            if (urlInput) urlInput.value = rest;
            updateState({ url: rest, platform: detectPlatform(rest) || 'youtube' });
          }
          await this.testDownload();
          break;

        case 'state':
          this.log('STATE', JSON.stringify({
            url: state.url,
            platform: state.platform,
            format: state.format,
            quality: state.quality,
            status: state.status,
            progress: state.progress,
            lastDownload: state.lastDownload
          }, null, 2), 'stdout');
          break;

        case 'settings':
          this.log('SETTINGS', JSON.stringify(Settings.get(), null, 2), 'stdout');
          break;

        case 'open':
          if (node) {
            const dir = Settings.get().downloadDirectory;
            this.log('EXEC', `explorer.exe "${dir}"`, 'exec');
            node.cp.spawn('explorer.exe', [dir], { windowsHide: true });
          } else {
            try {
              const res = await fetch('http://localhost:8081/api/exec', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command: `explorer.exe "${Settings.get().downloadDirectory}"` })
              });
              if (res.ok) {
                this.log('EXEC', `explorer.exe opened folder`, 'stdout');
              }
            } catch (e) {
              this.log('OPEN', 'Explorer spawn unavailable (Local engine not connected)', 'stderr');
            }
          }
          break;

        case 'clear':
        case 'cls':
          this.clear();
          break;

        case 'eval':
          try {
            const res = eval(rest);
            this.log('EVAL RESULT', typeof res === 'object' ? JSON.stringify(res, null, 2) : String(res), 'stdout');
          } catch (e) {
            this.log('EVAL ERROR', e.message, 'error');
          }
          break;

        case 'exec':
          if (!rest) {
            this.log('EXEC', 'Usage: exec <shell command> (e.g. exec dir, exec yt-dlp --version)', 'stderr');
            return;
          }
          if (node) {
            this.log('EXEC', `cmd.exe /c ${rest}`, 'exec');
            const proc = node.cp.spawn('cmd.exe', ['/c', rest], { windowsHide: true });
            proc.stdout.on('data', d => this.log('STDOUT', d.toString().trim(), 'stdout'));
            proc.stderr.on('data', d => this.log('STDERR', d.toString().trim(), 'stderr'));
            proc.on('close', code => this.log('EXIT', `Command exited with code ${code}`, code === 0 ? 'stdout' : 'stderr'));
          } else {
            try {
              this.log('EXEC', `http://localhost:8081/api/exec -> ${rest}`, 'exec');
              const res = await fetch('http://localhost:8081/api/exec', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command: rest })
              });
              if (res.ok) {
                const data = await res.json();
                if (data.stdout) this.log('STDOUT', data.stdout, 'stdout');
                if (data.stderr) this.log('STDERR', data.stderr, 'stderr');
                this.log('EXIT', `Exited with code ${data.exitCode}`, data.exitCode === 0 ? 'stdout' : 'stderr');
              } else {
                this.log('EXEC', 'Local engine returned error status ' + res.status, 'stderr');
              }
            } catch (e) {
              this.log('EXEC', 'Failed to connect to local engine on http://localhost:8081. Start serve.ps1 to execute shell commands.', 'stderr');
            }
          }
          break;

        default:
          if (node) {
            this.log('EXEC', `cmd.exe /c ${trimmed}`, 'exec');
            const proc = node.cp.spawn('cmd.exe', ['/c', trimmed], { windowsHide: true });
            proc.stdout.on('data', d => this.log('STDOUT', d.toString().trim(), 'stdout'));
            proc.stderr.on('data', d => this.log('STDERR', d.toString().trim(), 'stderr'));
            proc.on('close', code => this.log('EXIT', `Exited with code ${code}`, code === 0 ? 'stdout' : 'stderr'));
          } else {
            try {
              const res = await fetch('http://localhost:8081/api/exec', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command: trimmed })
              });
              if (res.ok) {
                const data = await res.json();
                if (data.stdout) this.log('STDOUT', data.stdout, 'stdout');
                if (data.stderr) this.log('STDERR', data.stderr, 'stderr');
                this.log('EXIT', `Exited with code ${data.exitCode}`, data.exitCode === 0 ? 'stdout' : 'stderr');
                return;
              }
            } catch (e) { }

            try {
              const evaluated = eval(trimmed);
              this.log('JS RESULT', typeof evaluated === 'object' ? JSON.stringify(evaluated, null, 2) : String(evaluated), 'stdout');
            } catch (err) {
              this.log('UNKNOWN', `Command "${command}" not recognized. Type "help" for command list.`, 'stderr');
            }
          }
          break;
      }
    }
  };

  // --- 6. Real Node.js Process Execution & After Effects Bridge ---
  let cachedGpuProfile = null;
  let gpuProbePromise = null;

  function testFfmpegEncoder(cp, ffmpegPath, encoder) {
    return new Promise((resolve) => {
      let child;
      try {
        child = cp.spawn(
          ffmpegPath,
          ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.1', '-frames:v', '1', '-c:v', encoder, '-f', 'null', '-'],
          { windowsHide: true, shell: false }
        );
      } catch (_) {
        return resolve(false);
      }
      const timer = setTimeout(() => {
        try { child.kill(); } catch (_) { }
        resolve(false);
      }, 5000);
      child.on('error', () => { clearTimeout(timer); resolve(false); });
      child.on('close', (code) => { clearTimeout(timer); resolve(code === 0); });
    });
  }

  function detectGpuAcceleration(node, bins) {
    if (cachedGpuProfile) return Promise.resolve(cachedGpuProfile);
    if (gpuProbePromise) return gpuProbePromise;
    if (!node || !bins || !node.fs.existsSync(bins.ffmpegPath)) {
      return Promise.resolve({ vendor: 'cpu', encoder: 'libx264', label: 'CPU Only (FFmpeg missing)' });
    }

    gpuProbePromise = (async () => {
      if (await testFfmpegEncoder(node.cp, bins.ffmpegPath, 'h264_nvenc')) {
        cachedGpuProfile = { vendor: 'nvidia', encoder: 'h264_nvenc', label: 'NVIDIA NVENC' };
        return cachedGpuProfile;
      }
      if (await testFfmpegEncoder(node.cp, bins.ffmpegPath, 'h264_amf')) {
        cachedGpuProfile = { vendor: 'amd', encoder: 'h264_amf', label: 'AMD AMF' };
        return cachedGpuProfile;
      }
      cachedGpuProfile = { vendor: 'cpu', encoder: 'libx264', label: 'CPU Only (No NVENC/AMF)' };
      return cachedGpuProfile;
    })();

    return gpuProbePromise;
  }

  function getNodeContext() {
    try {
      var req = null;
      if (typeof window !== 'undefined' && typeof window.require === 'function') {
        req = window.require;
      } else if (typeof window !== 'undefined' && window.cep_node && typeof window.cep_node.require === 'function') {
        req = window.cep_node.require;
      } else if (typeof require === 'function') {
        req = require;
      }

      if (req) {
        return {
          cp: req('child_process'),
          path: req('path'),
          fs: req('fs'),
          os: req('os')
        };
      }
    } catch (e) {
      console.warn('[DownSindrome] Node.js check:', e);
    }
    return null;
  }

  function getBinaries(node) {
    if (!node) return null;
    const { path, fs, os } = node;

    let extPath = '';
    try {
      if (window.__adobe_cep__ && typeof window.__adobe_cep__.getSystemPath === 'function') {
        extPath = window.__adobe_cep__.getSystemPath(window.SystemPath ? window.SystemPath.EXTENSION : 'extension');
      } else if (window.CSInterface) {
        const cs = new window.CSInterface();
        extPath = cs.getSystemPath(window.SystemPath.EXTENSION);
      }
    } catch (e) { }

    const searchDirs = [
      extPath ? path.join(extPath, 'bin') : null,
      typeof __dirname !== 'undefined' ? path.resolve(__dirname, '..', 'bin') : null,
      os ? path.join(os.homedir(), 'AppData', 'Roaming', 'Adobe', 'CEP', 'extensions', 'DownSindrome', 'bin') : null,
      'G:\\Coding Projects\\DownSindrome\\bin',
      path.resolve('./bin')
    ].filter(Boolean);

    for (const dir of searchDirs) {
      const ytdlp = path.join(dir, 'yt-dlp.exe');
      if (fs.existsSync(ytdlp)) {
        return {
          binDir: dir,
          ytDlpPath: ytdlp,
          ffmpegPath: path.join(dir, 'ffmpeg.exe')
        };
      }
    }
    return null;
  }

  function importToAfterEffects(filePath) {
    return new Promise((resolve) => {
      Debug.log('STAGE 3', `Importing file to After Effects composition: ${filePath}`, 'info');
      if (typeof window !== 'undefined' && window.CSInterface) {
        const cs = new window.CSInterface();
        const cleanPath = filePath.replace(/\\/g, '/');
        const script = `importFootageToAE(${JSON.stringify(cleanPath)});`;
        Debug.log('EXTENDSCRIPT', script, 'cmd');
        cs.evalScript(script, (result) => {
          Debug.log('AE RESULT', result, 'stdout');
          try {
            const parsed = JSON.parse(result);
            resolve(parsed);
          } catch (e) {
            resolve({ success: true, result });
          }
        });
      } else {
        Debug.log('EXTENDSCRIPT [SIM]', `importFootageToAE("${filePath}")`, 'cmd');
        setTimeout(() => resolve({ success: true, simulated: true, compName: 'Active Comp' }), 400);
      }
    });
  }

  // Import video + audio as separate layers into a new AE comp
  function importVideoAudioToAE(videoPath, audioPath) {
    return new Promise((resolve) => {
      Debug.log('STAGE 3', `Importing video: ${videoPath}`, 'info');
      Debug.log('STAGE 3', `Importing audio: ${audioPath}`, 'info');
      if (typeof window !== 'undefined' && window.CSInterface) {
        const cs = new window.CSInterface();
        const cleanVideo = videoPath.replace(/\\/g, '/');
        const cleanAudio = audioPath.replace(/\\/g, '/');
        const script = `importVideoAudioToAE(${JSON.stringify(cleanVideo)}, ${JSON.stringify(cleanAudio)});`;
        Debug.log('EXTENDSCRIPT', script, 'cmd');
        cs.evalScript(script, (result) => {
          Debug.log('AE RESULT', result, 'stdout');
          try {
            const parsed = JSON.parse(result);
            resolve(parsed);
          } catch (e) {
            resolve({ success: true, result });
          }
        });
      } else {
        Debug.log('EXTENDSCRIPT [SIM]', `importVideoAudioToAE("${videoPath}", "${audioPath}")`, 'cmd');
        setTimeout(() => resolve({ success: true, simulated: true, compName: 'Active Comp' }), 400);
      }
    });
  }

  // --- 7. 3-Stage Downloader Controller ---
  let activeProcess = null;

  async function runDownload() {
    isCancelled = false;
    const { url, mediaInfo, format, quality } = state;
    if (!url || !mediaInfo) return;

    const node = getNodeContext();
    const bins = getBinaries(node);

    // Default download directory: C:/Users/User/Videos/DownSindrome
    const settings = Settings.get();
    let downloadDir = settings.downloadDirectory || 'C:/Users/User/Videos/DownSindrome';

    if (node && bins) {
      const { cp, path, fs } = node;

      // Ensure download directory exists (compatible with Node 8.6 in AE 2020+ as well as modern Node)
      const ensureDir = (dirPath) => {
        if (!dirPath || fs.existsSync(dirPath)) return;
        const parent = path.dirname(dirPath);
        if (parent && parent !== dirPath) ensureDir(parent);
        try { fs.mkdirSync(dirPath); } catch (e) { if (e.code !== 'EEXIST') throw e; }
      };
      try {
        ensureDir(downloadDir);
      } catch (err) {
        downloadDir = path.join(node.os.homedir(), 'Videos', 'DownSindrome');
        ensureDir(downloadDir);
      }

      // ==========================================
      // STAGE 1: DOWNLOAD VIDEO + AUDIO SEPARATELY VIA YT-DLP
      // ==========================================
      const timestamp = Date.now();
      const safeTitle = (mediaInfo.title || 'media').replace(/[^a-zA-Z0-9_\- ]/g, '').substring(0, 45).trim() || `video_${timestamp}`;
      const uniqueFilePath = (dir, baseName, ext) => {
        let candidate = path.join(dir, `${baseName}.${ext}`);
        let idx = 1;
        while (fs.existsSync(candidate)) {
          candidate = path.join(dir, `${baseName} (${idx++}).${ext}`);
        }
        return candidate;
      };

      // Helper: run a single yt-dlp download and return the output file path
      const runYtDlp = (dlArgs, stageLabel, progressScale) => new Promise((resolve, reject) => {
        let capturedFile = '';
        Debug.log(stageLabel, `"${bins.ytDlpPath}" ${dlArgs.map(a => a.includes(' ') ? `"${a}"` : a).join(' ')}`, 'cmd');
        activeProcess = cp.spawn(bins.ytDlpPath, dlArgs, { windowsHide: true });

        activeProcess.stdout.on('data', (data) => {
          const text = data.toString();
          const cleanText = text.trim();
          if (cleanText) Debug.log('YT-DLP', cleanText, 'stdout');

          const match = text.match(/\[download\]\s+([\d\.]+)%\s+of\s+~?([^\s]+)\s+at\s+([^\s]+)\s+ETA\s+([^\s]+)/);
          if (match) {
            const rawPct = parseFloat(match[1]);
            const [lo, hi] = progressScale;
            const scaled = Math.min(hi, Math.round(lo + (rawPct / 100) * (hi - lo)));
            updateState({ progress: { stage: stageLabel, percent: scaled, speed: match[3], eta: match[4] } });
          }

          // Capture merged output or destination line
          const mergerMatch = text.match(/\[Merger\]\s+Merging formats into\s+"?([^"\r\n]+)"?/i);
          if (mergerMatch) {
            capturedFile = mergerMatch[1].trim().replace(/^"/, '').replace(/"$/, '');
          } else {
            const destMatch = text.match(/\[(?:download|ExtractAudio)\]\s+Destination:\s+(.+)/);
            if (destMatch && (!capturedFile || !/\.f\d+\./i.test(destMatch[1]))) {
              capturedFile = destMatch[1].trim().replace(/^"/, '').replace(/"$/, '');
            }
          }
          const alreadyMatch = text.match(/\[download\]\s+(.+?)\s+has already been downloaded/i);
          if (alreadyMatch) {
            capturedFile = alreadyMatch[1].trim().replace(/^"/, '').replace(/"$/, '');
          }
        });

        activeProcess.stderr.on('data', (d) => {
          const s = d.toString().trim();
          if (s) Debug.log('YT-DLP STDERR', s, 'stderr');
        });

        activeProcess.on('close', (code) => {
          activeProcess = null;
          Debug.log('YT-DLP EXIT', `Exit code ${code}`, code === 0 ? 'stdout' : 'error');
          if (code === 0) resolve(capturedFile);
          else reject(new Error(`yt-dlp exited with code ${code}`));
        });

        activeProcess.on('error', (err) => {
          activeProcess = null;
          Debug.log('YT-DLP ERROR', err.message, 'error');
          reject(err);
        });
      });

      // Helper: locate raw file by prefix scan, prioritizing merged/complete files (not .part, not intermediate .fNNN.)
      const findRawFile = (prefix) => {
        try {
          const files = fs.readdirSync(downloadDir)
            .filter(f => f.startsWith(prefix) && !f.endsWith('.part') && !f.endsWith('.ytdl') && !f.endsWith('.temp'));
          const nonIntermediate = files.filter(f => !/\.f\d+\./i.test(f));
          if (nonIntermediate.length > 0) return path.join(downloadDir, nonIntermediate[0]);
          if (files.length > 0) return path.join(downloadDir, files[0]);
        } catch (e) { }
        return null;
      };

      // Helper: probe video/audio codecs via ffprobe to avoid unnecessary re-encoding
      const probeCodecs = (filePath) => {
        const probePath = path.join(bins.binDir, 'ffprobe.exe');
        if (!fs.existsSync(probePath)) return null;
        try {
          const res = cp.spawnSync(
            probePath,
            ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name', '-of', 'json', filePath],
            { windowsHide: true, shell: false, encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024 }
          );
          if (res.status !== 0 || !res.stdout) return null;
          const parsed = JSON.parse(res.stdout);
          const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
          const v = streams.find(s => s.codec_type === 'video');
          const a = streams.find(s => s.codec_type === 'audio');
          return { vcodec: v ? v.codec_name : null, acodec: a ? a.codec_name : null };
        } catch (_) {
          return null;
        }
      };

      // Helper: run FFmpeg asynchronously with bounded 8KB stderr tail (avoids blocking UI or 200MB buffer allocation)
      const runFFmpeg = (ffArgs, label) => new Promise((resolve) => {
        const finalArgs = ['-nostdin', '-loglevel', 'error', ...ffArgs];
        Debug.log(label, `"${bins.ffmpegPath}" ${finalArgs.map(a => a.includes(' ') ? `"${a}"` : a).join(' ')}`, 'cmd');
        let child;
        try {
          child = cp.spawn(bins.ffmpegPath, finalArgs, { windowsHide: true, shell: false });
        } catch (e) {
          Debug.log('FFMPEG ERROR', e.message, 'error');
          resolve(false);
          return;
        }
        activeProcess = child;
        let stderrTail = '';
        child.stderr.on('data', (d) => {
          stderrTail = (stderrTail + d.toString('utf8')).slice(-8192);
        });
        child.on('error', (err) => {
          if (activeProcess === child) activeProcess = null;
          Debug.log('FFMPEG ERROR', err.message, 'error');
          resolve(false);
        });
        child.on('close', (code) => {
          if (activeProcess === child) activeProcess = null;
          if (stderrTail.trim()) Debug.log('FFMPEG STDERR', stderrTail.trim(), 'stderr');
          resolve(!isCancelled && code === 0);
        });
      });

      // ---- MP3 MODE: single audio download + FFmpeg convert ----
      if (format === 'mp3') {
        updateState({ status: 'downloading', progress: { stage: '1/3: Downloading audio...', percent: 5, speed: 'Connecting...', eta: '--:--' } });

        const audioRawTemplate = path.join(downloadDir, `raw_${timestamp}_audio.%(ext)s`);
        const audioBaseArgs = ['--no-playlist', '--newline'];
        if (fs.existsSync(bins.ffmpegPath)) audioBaseArgs.push('--ffmpeg-location', bins.binDir);
        audioBaseArgs.push('-f', 'bestaudio', '-o', audioRawTemplate, url);

        let rawAudioFile = '';
        try {
          rawAudioFile = await runYtDlp(audioBaseArgs, '1/3: Downloading audio...', [5, 65]);
        } catch (dlErr) {
          updateState({ status: 'error', errorMessage: dlErr.message || 'Audio download failed.' });
          return;
        }
        if (isCancelled) return;

        if (!rawAudioFile || !fs.existsSync(rawAudioFile)) {
          rawAudioFile = findRawFile(`raw_${timestamp}_audio`);
        }
        if (!rawAudioFile || !fs.existsSync(rawAudioFile)) {
          updateState({ status: 'error', errorMessage: 'Downloaded audio file not found on disk.' });
          return;
        }
        Debug.log('STAGE 1 DONE', `Raw audio: ${rawAudioFile}`, 'stdout');

        // Convert to 320k MP3
        updateState({ progress: { stage: '2/3: Converting to 320kbps MP3...', percent: 70, speed: 'Encoding', eta: '00:01' } });
        const finalMp3 = uniqueFilePath(downloadDir, safeTitle, 'mp3');
        const ok = await runFFmpeg(['-y', '-i', rawAudioFile, '-vn', '-c:a', 'libmp3lame', '-b:a', '320k', finalMp3], 'FFMPEG MP3');

        if (ok && fs.existsSync(finalMp3)) {
          try { if (rawAudioFile !== finalMp3) fs.unlinkSync(rawAudioFile); } catch (e) { }
          Debug.log('FFMPEG', `MP3 ready: ${finalMp3}`, 'stdout');
          updateState({ progress: { stage: '2/3: Audio conversion complete!', percent: 90, speed: 'Finalizing', eta: '00:00' } });

          if (isCancelled) return;
          updateState({ progress: { stage: '3/3: Adding to After Effects...', percent: 94, speed: 'AE Bridge', eta: '00:00' } });

          let imported = false;
          let compResult = null;
          if (settings.autoImportToAE) {
            compResult = await importToAfterEffects(finalMp3);
            imported = compResult && compResult.success;
          }
          Debug.log('COMPLETE', `MP3 pipeline done! File: ${finalMp3} | AE: ${imported}`, 'stdout');
          updateState({
            status: 'complete',
            progress: { stage: 'Complete!', percent: 100, speed: 'Done', eta: '00:00' },
            lastDownload: { fileName: path.basename(finalMp3), filePath: finalMp3, imported, compName: compResult && compResult.compName ? compResult.compName : 'Active Comp' }
          });
        } else {
          updateState({ status: 'error', errorMessage: 'MP3 conversion failed — check debug console for FFmpeg output.' });
        }
        return; // MP3 done — exit runDownload
      }

      // ---- MP4 MODE: single yt-dlp call (merges bestvideo + bestaudio natively) + FFmpeg H.264 encode ----
      let heightCap = '2160';
      if (quality.includes('2160') || quality.includes('4K')) heightCap = '2160';
      else if (quality.includes('1440') || quality.includes('2K')) heightCap = '1440';
      else if (quality.includes('1080')) heightCap = '1080';
      else if (quality.includes('720')) heightCap = '720';
      else if (quality.includes('480')) heightCap = '480';
      else if (quality.includes('360')) heightCap = '360';
      else if (quality.includes('240')) heightCap = '240';
      else if (quality.includes('144')) heightCap = '144';

      // --- STAGE 1: Download video + audio together in ONE call ---
      updateState({ status: 'downloading', progress: { stage: '1/3: Downloading video + audio...', percent: 5, speed: 'Connecting...', eta: '--:--' } });
      const rawTemplate = path.join(downloadDir, `raw_${timestamp}.%(ext)s`);
      const dlArgs = ['--no-playlist', '--newline'];
      if (fs.existsSync(bins.ffmpegPath)) dlArgs.push('--ffmpeg-location', bins.binDir);
      // YouTube does not serve H.264 (avc1) above 1080p; only prefer avc1 at <=1080p so 2K/4K fetch true 1440p/2160p
      const formatSelector = Number(heightCap) > 1080
        ? `bestvideo[height<=${heightCap}]+bestaudio/best[height<=${heightCap}]/best`
        : `bestvideo[vcodec^=avc1][height<=${heightCap}]+bestaudio[acodec^=mp4a]/bestvideo[height<=${heightCap}]+bestaudio/best[height<=${heightCap}]/best`;
      dlArgs.push('-f', formatSelector);
      dlArgs.push('-o', rawTemplate, url);

      let rawFile = '';
      try {
        rawFile = await runYtDlp(dlArgs, '1/3: Downloading video + audio...', [5, 70]);
      } catch (dlErr) {
        updateState({ status: 'error', errorMessage: `Download failed: ${dlErr.message}` });
        return;
      }
      if (isCancelled) return;

      if (!rawFile || !fs.existsSync(rawFile) || /\.f\d+\./i.test(rawFile)) {
        rawFile = findRawFile(`raw_${timestamp}`);
      }
      if (!rawFile || !fs.existsSync(rawFile)) {
        updateState({ status: 'error', errorMessage: 'Downloaded media file not found on disk.' });
        return;
      }
      Debug.log('STAGE 1 DONE', `Raw merged media: ${rawFile}`, 'stdout');

      // ==========================================
      // STAGE 2: CONVERT TO AE-COMPATIBLE H.264/AAC MP4
      // ==========================================
      updateState({ progress: { stage: '2/3: Converting to AE-compatible MP4...', percent: 75, speed: 'H.264 + AAC', eta: '00:02' } });

      const finalFile = uniqueFilePath(downloadDir, safeTitle, 'mp4');
      const codecs = probeCodecs(rawFile);
      const canRemux = codecs && codecs.vcodec === 'h264' && (!codecs.acodec || codecs.acodec === 'aac' || codecs.acodec === 'mp3');
      const cpuArgs = [
        '-y',
        '-i', rawFile,
        '-threads', '4',
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '18',
        '-c:a', 'aac',
        '-b:a', '256k',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        finalFile
      ];

      let ok = false;
      if (canRemux) {
        ok = await runFFmpeg(['-y', '-i', rawFile, '-c', 'copy', '-movflags', '+faststart', finalFile], 'FFMPEG REMUX');
      } else {
        const gpu = settings.hardwareAcceleration ? await detectGpuAcceleration(node, bins) : { vendor: 'cpu', encoder: 'libx264', label: 'CPU Only' };
        if (gpu.vendor === 'nvidia') {
          const nvArgs = ['-y', '-hwaccel', 'auto', '-i', rawFile, '-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', finalFile];
          ok = await runFFmpeg(nvArgs, 'FFMPEG NVENC');
          if (!ok && !isCancelled) {
            Debug.log('FFMPEG FALLBACK', 'NVIDIA NVENC failed; falling back to CPU libx264.', 'info');
            ok = await runFFmpeg(cpuArgs, 'FFMPEG ENCODE');
          }
        } else if (gpu.vendor === 'amd') {
          const amfArgs = ['-y', '-hwaccel', 'auto', '-i', rawFile, '-c:v', 'h264_amf', '-quality', 'balanced', '-rc', 'cqp', '-qp_i', '19', '-qp_p', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', finalFile];
          ok = await runFFmpeg(amfArgs, 'FFMPEG AMF');
          if (!ok && !isCancelled) {
            Debug.log('FFMPEG FALLBACK', 'AMD AMF failed; falling back to CPU libx264.', 'info');
            ok = await runFFmpeg(cpuArgs, 'FFMPEG ENCODE');
          }
        } else {
          ok = await runFFmpeg(cpuArgs, 'FFMPEG ENCODE');
        }
      }

      if (!ok || !fs.existsSync(finalFile)) {
        updateState({ status: 'error', errorMessage: 'MP4 conversion failed — see debug console for FFmpeg output.' });
        return;
      }

      // Clean up raw temp files (keep only finalFile)
      try {
        const rawFiles = fs.readdirSync(downloadDir).filter(f => f.startsWith(`raw_${timestamp}`));
        for (const rf of rawFiles) {
          const fullP = path.join(downloadDir, rf);
          if (fullP !== finalFile) fs.unlinkSync(fullP);
        }
      } catch (e) { }

      Debug.log('FFMPEG', `Final MP4 ready: ${finalFile}`, 'stdout');
      updateState({ progress: { stage: '2/3: Conversion complete!', percent: 92, speed: 'Finalizing', eta: '00:00' } });
      Debug.log('STAGE 2 DONE', `Final file: ${finalFile}`, 'stdout');

      if (isCancelled) return;

      // ==========================================
      // STAGE 3: IMPORT INTO AE COMPOSITION
      // ==========================================
      updateState({
        progress: {
          stage: '3/3: Adding to After Effects Comp...',
          percent: 94,
          speed: 'AE Bridge',
          eta: '00:00'
        }
      });

      let imported = false;
      let compResult = null;

      if (settings.autoImportToAE) {
        compResult = await importToAfterEffects(finalFile);
        imported = compResult && compResult.success;
      }

      Debug.log('COMPLETE', `Pipeline done! Output: ${finalFile} | AE: ${imported}`, 'stdout');

      updateState({
        status: 'complete',
        progress: {
          stage: 'Complete!',
          percent: 100,
          speed: 'Done',
          eta: '00:00'
        },
        lastDownload: {
          fileName: path.basename(finalFile),
          filePath: finalFile,
          imported,
          compName: compResult && compResult.compName ? compResult.compName : 'Active Comp'
        }
      });

    } else {
      const reason = !node
        ? 'Node.js runtime is not enabled in this CEP panel. Check CSXS/manifest.xml (<CEFCommandLine>) and restart After Effects.'
        : 'yt-dlp.exe was not found in the extension bin/ directory.';
      Debug.log('ERROR', reason, 'error');
      updateState({
        status: 'error',
        errorMessage: reason
      });
    }
  }

  // --- 7. DOM Mounting & Event Binding ---
  document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const urlInput = document.getElementById('url-input');
    const submitBtn = document.getElementById('submit-btn');
    const settingsBtn = document.getElementById('settings-btn');
    const previewContainer = document.getElementById('preview-container');
    const previewImage = document.getElementById('preview-image');
    const previewVideo = document.getElementById('youtube-player');
    const previewPlayBtn = document.getElementById('preview-play-btn');
    const previewMetaBadge = document.getElementById('preview-meta-badge');
    const previewMetaTitle = document.getElementById('preview-meta-title');
    const previewMetaChannel = document.getElementById('preview-meta-channel');
    const previewMetaDuration = document.getElementById('preview-meta-duration');
    const qualityContainer = document.getElementById('quality-container');
    const qualityTrigger = document.getElementById('quality-trigger');
    const qualityLabel = document.getElementById('quality-label');
    const qualityMenu = document.getElementById('quality-menu');
    const formatMp4Btn = document.getElementById('format-mp4-btn');
    const formatMp3Btn = document.getElementById('format-mp3-btn');
    const platformYoutube = document.getElementById('platform-youtube');
    const platformInstagram = document.getElementById('platform-instagram');
    const downloadBtn = document.getElementById('download-btn');
    const progressCard = document.getElementById('progress-card');
    const progressStage = document.getElementById('progress-stage');
    const progressPercent = document.getElementById('progress-percent');
    const progressBarFill = document.getElementById('progress-bar-fill');
    const progressSpeed = document.getElementById('progress-speed');
    const progressEta = document.getElementById('progress-eta');
    const progressCancelBtn = document.getElementById('progress-cancel-btn');
    const successCard = document.getElementById('success-card');
    const successFilename = document.getElementById('success-filename');
    const successImportAeBtn = document.getElementById('success-import-ae-btn');
    const successDismissBtn = document.getElementById('success-dismiss-btn');
    const errorBanner = document.getElementById('error-banner');
    const errorMessage = document.getElementById('error-message');
    const errorRetryBtn = document.getElementById('error-retry-btn');
    const errorDismissBtn = document.getElementById('error-dismiss-btn');
    const settingsModalBackdrop = document.getElementById('settings-modal-backdrop');
    const settingsModalCloseBtn = document.getElementById('settings-modal-close-btn');
    const settingDownloadDir = document.getElementById('setting-download-dir');
    const settingAutoImport = document.getElementById('setting-auto-import');
    const settingNotifications = document.getElementById('setting-notifications');
    const settingHwAccel = document.getElementById('setting-hw-accel');
    const settingHwGpuLabel = document.getElementById('setting-hw-gpu-label');

    // Populate Quality Dropdown
    function renderQualityMenu(options) {
      qualityMenu.innerHTML = '';
      options.forEach(opt => {
        const item = document.createElement('div');
        item.className = `dropdown-item ${opt.label === state.quality ? 'active' : ''}`;
        item.textContent = opt.label;
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          updateState({ quality: opt.label });
          qualityContainer.classList.remove('open');
        });
        qualityMenu.appendChild(item);
      });
    }

    renderQualityMenu(state.qualityOptions);

    // Load Settings into UI
    const initialSettings = Settings.get();
    if (settingDownloadDir) settingDownloadDir.value = initialSettings.downloadDirectory;
    if (settingAutoImport) settingAutoImport.checked = initialSettings.autoImportToAE;
    if (settingNotifications) settingNotifications.checked = initialSettings.showNotifications;
    if (settingHwAccel) settingHwAccel.checked = initialSettings.hardwareAcceleration !== false;

    function refreshGpuStatusLabel() {
      if (!settingHwGpuLabel) return;
      const node = getNodeContext();
      const bins = getBinaries(node);
      if (!node || !bins) {
        settingHwGpuLabel.textContent = 'Detected: CPU Only';
        return;
      }
      detectGpuAcceleration(node, bins).then((gpu) => {
        if (settingHwGpuLabel) settingHwGpuLabel.textContent = 'Detected: ' + gpu.label;
      });
    }

    if (settingHwAccel) {
      settingHwAccel.addEventListener('change', (e) => {
        Settings.save({ hardwareAcceleration: e.target.checked });
      });
    }

    // Platform click listeners
    platformYoutube.addEventListener('click', () => {
      updateState({ platform: 'youtube' });
    });
    platformInstagram.addEventListener('click', () => {
      updateState({ platform: 'instagram' });
    });

    // Format click listeners
    formatMp4Btn.addEventListener('click', () => {
      updateState({ format: 'mp4' });
    });
    formatMp3Btn.addEventListener('click', () => {
      updateState({ format: 'mp3' });
    });

    // Quality toggle
    qualityTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      qualityContainer.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!qualityContainer.contains(e.target)) {
        qualityContainer.classList.remove('open');
      }
    });

    // yt-dlp Auto-Updater (Once-per-day + Manual "Update Now")
    const ytInstalledEl = document.getElementById('yt-version-installed');
    const ytLatestEl = document.getElementById('yt-version-latest');
    const updaterStatusEl = document.getElementById('updater-status');
    const ytUpdateBtn = document.getElementById('yt-update-btn');

    function getUpdaterContext() {
      const node = getNodeContext();
      const bins = getBinaries(node);
      let updater = typeof window !== 'undefined' && window.DS_Updater ? window.DS_Updater : null;
      if (!updater && node) {
        try {
          const req = (typeof window !== 'undefined' && typeof window.require === 'function')
            ? window.require
            : (typeof window !== 'undefined' && window.cep_node && typeof window.cep_node.require === 'function')
              ? window.cep_node.require
              : (typeof require === 'function' ? require : null);
          if (req) updater = req(node.path.resolve(bins ? bins.binDir : '.', '..', 'js', 'updater.js'));
        } catch (_) { }
      }
      const cachePath = node ? node.path.join(node.os.homedir(), 'AppData', 'Roaming', 'DownSindrome', 'updater-cache.json') : null;
      return { node, bins, updater, cachePath };
    }

    function setUpdaterStatus(msg, kind) {
      if (!updaterStatusEl) return;
      if (!msg) {
        updaterStatusEl.textContent = '';
        updaterStatusEl.style.display = 'none';
        updaterStatusEl.className = 'updater-status';
        return;
      }
      updaterStatusEl.style.display = 'block';
      updaterStatusEl.textContent = msg;
      updaterStatusEl.className = 'updater-status' + (kind ? ' ' + kind : '');
    }

    function refreshYtVersionDisplay() {
      if (!ytInstalledEl || !ytLatestEl) return;
      const { bins, updater, cachePath } = getUpdaterContext();
      if (!updater || !bins) {
        ytInstalledEl.textContent = 'Installed: unavailable';
        ytLatestEl.textContent = 'Latest: unavailable';
        return;
      }

      if (updater.updaterState.lastCheckedVersion) {
        ytInstalledEl.textContent = 'Installed: v' + updater.updaterState.lastCheckedVersion;
      } else {
        ytInstalledEl.textContent = 'Installed: checking…';
        updater.getLocalVersion(bins.ytDlpPath).then((ver) => {
          ytInstalledEl.textContent = 'Installed: ' + (ver ? 'v' + ver : 'not detected');
          if (ver) updater.updaterState.lastCheckedVersion = ver;
        });
      }

      if (updater.updaterState.latestReleaseInfo) {
        ytLatestEl.textContent = 'Latest: v' + updater.updaterState.latestReleaseInfo.version;
      } else {
        const cached = updater.loadCache(cachePath);
        if (cached && cached.latestVersion) {
          updater.updaterState.latestReleaseInfo = { version: cached.latestVersion };
          ytLatestEl.textContent = 'Latest: v' + cached.latestVersion;
        } else {
          ytLatestEl.textContent = 'Latest: not checked';
        }
      }
    }

    function handleManualUpdate() {
      const { bins, updater, cachePath } = getUpdaterContext();
      if (!updater || !bins) {
        setUpdaterStatus('Updater unavailable: yt-dlp.exe or Node.js runtime missing.', 'error');
        return;
      }
      if (ytUpdateBtn) ytUpdateBtn.disabled = true;
      setUpdaterStatus('Checking for updates…', '');

      updater.checkAndUpdate({
        ytPath: bins.ytDlpPath,
        cachePath: cachePath,
        force: true,
        silent: false,
        isBusy: () => activeProcess !== null || state.status === 'downloading',
        onProgress: (prog) => {
          if (prog.stage === 'downloading') {
            setUpdaterStatus(prog.percent !== null ? `Downloading yt-dlp (${prog.percent}%)…` : 'Downloading yt-dlp…', '');
          } else if (prog.stage === 'verifying') {
            setUpdaterStatus('Verifying downloaded binary…', '');
          } else if (prog.stage === 'replacing') {
            setUpdaterStatus('Installing update…', '');
          } else {
            setUpdaterStatus(prog.message || 'Updating…', '');
          }
        }
      }).then((res) => {
        if (res.status === 'updated') {
          setUpdaterStatus(`Updated to v${res.installedVersion} successfully!`, 'success');
          if (ytInstalledEl) ytInstalledEl.textContent = 'Installed: v' + res.installedVersion;
          Debug.log('UPDATER', `Updated yt-dlp to v${res.installedVersion}`, 'stdout');
        } else if (res.status === 'up_to_date') {
          setUpdaterStatus(`yt-dlp is already up to date (v${res.installedVersion}).`, 'success');
        } else if (res.status === 'busy') {
          setUpdaterStatus('Cannot update while a download is active.', 'error');
        } else if (res.status === 'already_updating') {
          setUpdaterStatus('Update already in progress.', '');
        }
      }).catch((err) => {
        setUpdaterStatus('Update failed: ' + err.message, 'error');
        Debug.log('UPDATER', err.message, 'error');
      }).then(() => {
        if (ytUpdateBtn) ytUpdateBtn.disabled = false;
        refreshYtVersionDisplay();
      });
    }

    if (ytUpdateBtn) {
      ytUpdateBtn.addEventListener('click', handleManualUpdate);
    }

    // Non-blocking silent once-per-day update check on launch
    setTimeout(() => {
      const { bins, updater, cachePath } = getUpdaterContext();
      if (!updater || !bins) return;
      updater.checkAndUpdate({
        ytPath: bins.ytDlpPath,
        cachePath: cachePath,
        force: false,
        silent: true,
        isBusy: () => activeProcess !== null || state.status === 'downloading'
      }).then((res) => {
        if (res && res.status === 'updated') {
          Debug.log('UPDATER', `Auto-updated yt-dlp to v${res.installedVersion}`, 'stdout');
        }
      }).catch(() => { });
    }, 2000);

    // Settings Modal
    settingsBtn.addEventListener('click', () => {
      setUpdaterStatus('', '');
      refreshYtVersionDisplay();
      refreshGpuStatusLabel();
      updateState({ isSettingsOpen: true });
    });
    settingsModalCloseBtn.addEventListener('click', () => {
      updateState({ isSettingsOpen: false });
    });
    settingsModalBackdrop.addEventListener('click', (e) => {
      if (e.target === settingsModalBackdrop) {
        updateState({ isSettingsOpen: false });
      }
    });

    settingDownloadDir.addEventListener('change', (e) => {
      Settings.save({ downloadDirectory: e.target.value.trim() });
    });
    settingAutoImport.addEventListener('change', (e) => {
      Settings.save({ autoImportToAE: e.target.checked });
    });
    settingNotifications.addEventListener('change', (e) => {
      Settings.save({ showNotifications: e.target.checked });
    });

    // Input auto-detection
    urlInput.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      const detected = detectPlatform(val);
      if (detected) {
        updateState({ platform: detected });
      }
    });

    // URL Submit
    async function handleAnalyze() {
      const val = urlInput.value.trim();
      if (!val) {
        urlInput.focus();
        return;
      }
      if (!isValidUrl(val)) {
        updateState({
          status: 'error',
          errorMessage: 'Unsupported URL. Please enter a valid YouTube or Instagram link.'
        });
        return;
      }

      const platform = detectPlatform(val);
      stopAndDestroyYouTubePlayer();
      updateState({
        url: val,
        platform,
        status: 'analyzing',
        isPlayingPreview: false,
        errorMessage: ''
      });

      try {
        const info = await fetchMediaMetadata(val, platform);
        if (info.formats && info.formats.length > 0) {
          updateState({
            qualityOptions: info.formats,
            quality: info.formats[0].label
          });
          renderQualityMenu(info.formats);
        }
        updateState({
          mediaInfo: info,
          status: 'ready'
        });
      } catch (err) {
        updateState({
          status: 'error',
          errorMessage: err.message || 'Failed to analyze URL.'
        });
      }
    }

    submitBtn.addEventListener('click', handleAnalyze);
    urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleAnalyze();
    });

    // Download action
    downloadBtn.addEventListener('click', () => {
      runDownload();
    });

    // Cancel (terminates active yt-dlp / ffmpeg process tree cleanly so no RAM is leaked)
    progressCancelBtn.addEventListener('click', () => {
      isCancelled = true;
      if (activeProcess) {
        const proc = activeProcess;
        activeProcess = null;
        try { proc.kill(); } catch (_) { }
        const node = getNodeContext();
        if (node && process.platform === 'win32' && proc.pid) {
          try {
            const taskkill = node.path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
            node.cp.spawn(taskkill, ['/PID', String(proc.pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore' });
          } catch (_) { }
        }
      }
      updateState({
        status: state.mediaInfo ? 'ready' : 'idle',
        progress: { stage: 'Cancelled', percent: 0, speed: '0 MB/s', eta: '--:--' }
      });
    });

    // AE Import Re-click (optional if button exists)
    if (successImportAeBtn) {
      successImportAeBtn.addEventListener('click', async () => {
        if (state.lastDownload && state.lastDownload.filePath) {
          await importToAfterEffects(state.lastDownload.filePath);
          successImportAeBtn.textContent = '✓ Imported to AE';
          successImportAeBtn.disabled = true;
        }
      });
    }

    if (successDismissBtn) {
      successDismissBtn.addEventListener('click', () => {
        updateState({ status: state.mediaInfo ? 'ready' : 'idle' });
      });
    }

    const creatorLink = document.getElementById('creator-link');
    if (creatorLink) {
      creatorLink.addEventListener('click', (e) => {
        const url = 'https://www.youtube.com/@maztrae';
        if (typeof window !== 'undefined' && window.CSInterface) {
          e.preventDefault();
          try {
            new window.CSInterface().openURLInDefaultBrowser(url);
          } catch (_) {
            window.open(url, '_blank');
          }
        }
      });
    }

    errorRetryBtn.addEventListener('click', () => {
      updateState({ status: 'idle', errorMessage: '' });
      handleAnalyze();
    });

    if (errorDismissBtn) {
      errorDismissBtn.addEventListener('click', () => {
        updateState({ status: state.mediaInfo ? 'ready' : 'idle', errorMessage: '' });
      });
    }

    // Official YouTube IFrame Player integration (with localhost HTTP host for file:// CEP)
    const ytHostOriginPromise = (function () {
      const ytMod = typeof window !== 'undefined' ? window.DS_YouTubePlayer : null;
      if (ytMod && window.location.protocol === 'file:' && typeof ytMod.ensureLocalPlayerOrigin === 'function') {
        return ytMod.ensureLocalPlayerOrigin().catch((err) => {
          Debug.log('PLAYER HOST', 'Localhost player host unavailable: ' + err.message, 'stderr');
          return null;
        });
      }
      return Promise.resolve(null);
    })();

    function stopAndDestroyYouTubePlayer() {
      if (!previewVideo) return;
      try {
        if (previewVideo.contentWindow) {
          previewVideo.contentWindow.postMessage({ target: 'ds-yt-host', action: 'destroy' }, '*');
        }
      } catch (_) { }
      previewVideo.src = 'about:blank';
      previewVideo.style.display = 'none';
      if (previewPlayBtn) previewPlayBtn.style.display = 'flex';
    }

    async function loadYouTubePreview(videoId) {
      if (!previewVideo || !videoId) return;
      const ytMod = typeof window !== 'undefined' ? window.DS_YouTubePlayer : null;

      previewVideo.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      previewVideo.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
      previewVideo.setAttribute('allowfullscreen', '');

      if (window.location.protocol === 'file:') {
        const hostOrigin = await ytHostOriginPromise;
        if (hostOrigin) {
          previewVideo.src = `${hostOrigin}/player.html?v=${encodeURIComponent(videoId)}&autoplay=1`;
        } else {
          const details = ytMod ? ytMod.getYouTubeErrorDetails(153) : { message: 'YouTube Error 153: Local HTTP origin unavailable.' };
          Debug.log('PLAYER ERROR 153', JSON.stringify({ protocol: window.location.protocol, origin: window.location.origin, videoId }), 'error');
          updateState({ status: 'error', errorMessage: details.message });
          return;
        }
      } else {
        const origin = encodeURIComponent(window.location.origin);
        previewVideo.src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&enablejsapi=1&origin=${origin}&rel=0&modestbranding=1&playsinline=1`;
      }

      previewVideo.style.display = 'block';
      if (previewPlayBtn) previewPlayBtn.style.display = 'none';
      updateState({ isPlayingPreview: true });
    }

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || data.source !== 'ds-yt-host') return;
      if (data.type === 'ready') {
        Debug.log('YT PLAYER', `Ready (videoId=${data.videoId}, origin=${data.origin})`, 'stdout');
      } else if (data.type === 'error') {
        const ytMod = typeof window !== 'undefined' ? window.DS_YouTubePlayer : null;
        const details = ytMod ? ytMod.getYouTubeErrorDetails(data.code) : { code: data.code, message: `YouTube playback error (${data.code})` };
        Debug.log(`YT PLAYER ERROR ${details.code}`, JSON.stringify({
          code: details.code,
          videoId: data.videoId,
          origin: data.origin,
          referrerPolicy: 'strict-origin-when-cross-origin'
        }), 'error');
        stopAndDestroyYouTubePlayer();
        updateState({
          isPlayingPreview: false,
          status: state.mediaInfo ? 'ready' : 'error',
          errorMessage: details.message
        });
        if (errorBanner && errorMessage) {
          errorMessage.textContent = details.message;
          errorBanner.classList.add('active');
        }
      }
    });

    window.addEventListener('beforeunload', () => {
      if (typeof window !== 'undefined' && window.DS_YouTubePlayer) {
        window.DS_YouTubePlayer.closeLocalPlayerHost();
      }
    });

    // Preview play toggle
    previewContainer.addEventListener('click', () => {
      if (state.mediaInfo && state.mediaInfo.platform === 'youtube' && state.mediaInfo.id) {
        if (!state.isPlayingPreview) {
          loadYouTubePreview(state.mediaInfo.id);
        } else {
          stopAndDestroyYouTubePlayer();
          updateState({ isPlayingPreview: false });
        }
      }
    });

    // --- Debug Console Controls & Ctrl+Alt+F12 Hotkey ---
    const debugDrawer = document.getElementById('debug-drawer');
    const debugBtnClose = document.getElementById('debug-btn-close');
    const debugBtnClear = document.getElementById('debug-btn-clear');
    const debugBtnTestEnv = document.getElementById('debug-btn-test-env');
    const debugBtnTestDl = document.getElementById('debug-btn-test-dl');
    const debugInput = document.getElementById('debug-input');
    const debugRunBtn = document.getElementById('debug-run-btn');
    const openDebugConsoleBtn = document.getElementById('open-debug-console-btn');

    // Hotkey: Ctrl+Alt+F12 to toggle console anytime
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.altKey && (e.key === 'F12' || e.code === 'F12' || e.keyCode === 123)) {
        e.preventDefault();
        Debug.toggle();
      }
    });

    if (debugBtnClose) {
      debugBtnClose.addEventListener('click', () => Debug.toggle(false));
    }

    if (debugBtnClear) {
      debugBtnClear.addEventListener('click', () => Debug.clear());
    }

    if (debugBtnTestEnv) {
      debugBtnTestEnv.addEventListener('click', () => Debug.testEnvironment());
    }

    if (debugBtnTestDl) {
      debugBtnTestDl.addEventListener('click', () => Debug.testDownload());
    }

    if (openDebugConsoleBtn) {
      openDebugConsoleBtn.addEventListener('click', () => {
        updateState({ isSettingsOpen: false });
        Debug.toggle(true);
      });
    }

    if (debugInput) {
      debugInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = debugInput.value.trim();
          if (val) {
            Debug.runCommand(val);
            debugInput.value = '';
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          const prev = Debug.getPreviousCommand();
          if (prev !== null) debugInput.value = prev;
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          const next = Debug.getNextCommand();
          if (next !== null) debugInput.value = next;
        }
      });
    }

    if (debugRunBtn) {
      debugRunBtn.addEventListener('click', () => {
        if (debugInput) {
          const val = debugInput.value.trim();
          if (val) {
            Debug.runCommand(val);
            debugInput.value = '';
          }
        }
      });
    }

    // Initial environment diagnostics on load
    Debug.log('INIT', 'DownSindrome extension mounted.', 'info');
    Debug.log('KEYBOARD', 'Shortcut active: Press Ctrl+Alt+F12 to toggle live background CMD console.', 'stdout');
    Debug.testEnvironment();

    // --- State Subscriber (Updates the View) ---
    subscribe((s) => {
      // Platform Buttons
      if (s.platform === 'youtube') {
        platformYoutube.classList.add('active');
        platformInstagram.classList.remove('active');
      } else {
        platformInstagram.classList.add('active');
        platformYoutube.classList.remove('active');
      }

      // Format Switcher
      if (s.format === 'mp4') {
        formatMp4Btn.classList.add('active');
        formatMp3Btn.classList.remove('active');
      } else {
        formatMp3Btn.classList.add('active');
        formatMp4Btn.classList.remove('active');
      }

      // Quality (show B/A when closed for Best Available)
      qualityLabel.textContent = s.quality === 'Best Available' ? 'B/A' : (s.quality || 'Quality');

      // Settings Modal
      if (s.isSettingsOpen) {
        settingsModalBackdrop.classList.add('open');
      } else {
        settingsModalBackdrop.classList.remove('open');
      }

      // Preview Frame
      if (s.mediaInfo && s.mediaInfo.thumbnail) {
        previewImage.src = s.mediaInfo.thumbnail;
        previewImage.classList.add('active');
        previewMetaTitle.textContent = s.mediaInfo.title || 'Video Title';
        previewMetaChannel.textContent = s.mediaInfo.author || 'Creator';
        previewMetaDuration.textContent = s.mediaInfo.durationFormatted || '00:00';
        previewMetaBadge.classList.add('visible');
      } else {
        previewImage.classList.remove('active');
        previewMetaBadge.classList.remove('visible');
        previewVideo.style.display = 'none';
        previewPlayBtn.style.display = 'flex';
      }

      // Action / Progress / Success / Error (Download button stays visible in bottom bar)
      downloadBtn.disabled = !(s.status === 'ready' || s.status === 'complete');

      if (s.status === 'ready') {
        progressCard.classList.remove('active');
        successCard.classList.remove('active');
        errorBanner.classList.remove('active');
        submitBtn.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"></line>
            <polyline points="12 5 19 12 12 19"></polyline>
          </svg>
        `;
      } else if (s.status === 'analyzing') {
        progressCard.classList.remove('active');
        successCard.classList.remove('active');
        errorBanner.classList.remove('active');
        submitBtn.innerHTML = `
          <svg class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
            <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
          </svg>
        `;
      } else if (s.status === 'downloading') {
        progressCard.classList.add('active');
        successCard.classList.remove('active');
        errorBanner.classList.remove('active');

        progressStage.textContent = s.progress.stage;
        progressPercent.textContent = `${s.progress.percent}%`;
        progressBarFill.style.width = `${s.progress.percent}%`;
        progressSpeed.textContent = s.progress.speed;
        progressEta.textContent = `ETA ${s.progress.eta}`;
      } else if (s.status === 'complete') {
        progressCard.classList.remove('active');
        errorBanner.classList.remove('active');
        successCard.classList.remove('fading');
        successCard.classList.add('active');

        if (s.lastDownload && successFilename) {
          successFilename.textContent = s.lastDownload.imported
            ? `${s.lastDownload.fileName} imported to timeline`
            : `${s.lastDownload.fileName} downloaded`;
        }

        if (window._dsToastTimer) clearTimeout(window._dsToastTimer);
        if (window._dsToastFadeTimer) clearTimeout(window._dsToastFadeTimer);
        window._dsToastTimer = setTimeout(() => {
          successCard.classList.add('fading');
          window._dsToastFadeTimer = setTimeout(() => {
            successCard.classList.remove('active', 'fading');
            if (state.status === 'complete') {
              updateState({ status: state.mediaInfo ? 'ready' : 'idle' });
            }
          }, 260);
        }, 700);
      } else if (s.status === 'error') {
        progressCard.classList.remove('active');
        successCard.classList.remove('active');
        errorBanner.classList.add('active');
        errorMessage.textContent = s.errorMessage;
      } else {
        // Idle
        progressCard.classList.remove('active');
        successCard.classList.remove('active');
        errorBanner.classList.remove('active');
        submitBtn.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"></line>
            <polyline points="12 5 19 12 12 19"></polyline>
          </svg>
        `;
      }
    });
  });
})();
