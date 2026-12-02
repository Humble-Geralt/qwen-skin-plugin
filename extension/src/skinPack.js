/* ==========================================================================
   Qwen Skin Studio · Portable Skin Pack Engine (skinPack.js)
   --------------------------------------------------------------------------
   Zero-dependency browser ZIP codec, manifest validator/normalizer,
   security scanner, and external AI authoring prompt generator for
   `.qwskin.zip` / `.json` portable skin packs.
   Exposes `globalThis.__QWEN_SKIN_PACK__`.
   ========================================================================== */
(function (root) {
  'use strict';

  const SKIN_PACK_EXTENSION = '.qwskin.zip';
  const MAX_ZIP_BYTES = 18 * 1024 * 1024; // 18 MB
  const MAX_JSON_BYTES = 1 * 1024 * 1024; // 1 MB
  const MAX_UNCOMPRESSED_BYTES = 30 * 1024 * 1024; // 30 MB
  const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB per image
  const MAX_ZIP_ENTRIES = 24;

  const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp)$/i;
  const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
  const VALID_TOKEN_KEY_RE = /^--(?:ty|qw)-[a-z0-9-]+$/i;
  const FORBIDDEN_CSS_RE = /[;{}<>\\]|\/\*|\burl\s*\(|@import\b|expression\s*\(|javascript\s*:|[\r\n]/i;
  const VALID_ASSET_SLOTS = ['wallpaper', 'introImage', 'introPortrait', 'mascotChibi', 'mascotFullbody'];
  const VALID_INTRO_STYLES = new Set([
    'porcelain',
    'porcelain-starlight',
    'milktea',
    'cloud-milktea',
    'neon',
    'neon-cyber',
    'sakura',
    'sakura-twilight',
    'ink',
    'ink-jade',
    'amber',
    'amber-atelier',
    'veil',
    'velvet-veil',
    'breeze'
  ]);
  const VALID_PARTICLE_TYPES = new Set(['stardust', 'pearls', 'cyber', 'sakura', 'inkgold', 'embers']);

  /* ---------------- CRC32 ---------------- */

  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  /* ---------------- Image Magic Bytes Detection ---------------- */

  function detectImageMime(bytes) {
    if (!bytes || bytes.length < 12) return null;
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png';
    }
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    // WebP: RIFF....WEBP
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    return null;
  }

  function mimeToExt(mime) {
    if (mime === 'image/png') return 'png';
    if (mime === 'image/webp') return 'webp';
    return 'jpg';
  }

  /* ---------------- Path & Slug Sanitization ---------------- */

  function normalizeAssetPath(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim().replace(/\\/g, '/');
    if (!trimmed || trimmed.length > 240) return null;
    if (/[\x00-\x1f\x7f]/.test(trimmed)) return null;
    if (trimmed.startsWith('/') || SCHEME_RE.test(trimmed)) return null;
    const stripped = trimmed.replace(/^(?:\.\/)+/, '');
    if (!stripped) return null;
    const segs = stripped.split('/');
    if (segs.length > 3) return null;
    if (segs.some(s => !s || s === '.' || s === '..')) return null;
    if (segs.length > 1 && segs[0] !== 'assets') return null;
    const filename = segs[segs.length - 1];
    if (!IMAGE_EXT_RE.test(filename)) return null;
    return segs.join('/');
  }

  function slugifyId(raw, fallback = 'custom-skin') {
    const cleaned = String(raw || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    if (!cleaned || cleaned === 'native' || cleaned === 'native-light' || cleaned === 'replace-with-unique-skin-slug') {
      return fallback;
    }
    return cleaned;
  }

  /* ---------------- Zero-Dep Browser ZIP Reader & Writer ---------------- */

  function isZipMagic(bytes) {
    return (
      bytes &&
      bytes.length >= 4 &&
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      (bytes[2] === 0x03 || bytes[2] === 0x05) &&
      (bytes[3] === 0x04 || bytes[3] === 0x06)
    );
  }

  async function inflateRawBytes(compressed, expectedSize, maxAllowedBytes) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('当前浏览器环境不支持 DecompressionStream，请升级至 Chromium 103+');
    }
    const hardLimit = Number.isFinite(maxAllowedBytes) && maxAllowedBytes > 0
      ? maxAllowedBytes
      : MAX_UNCOMPRESSED_BYTES;
    if (expectedSize >= 0 && expectedSize > hardLimit) {
      throw new Error('压缩包条目解压体积超过安全上限');
    }
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([compressed]).stream().pipeThrough(ds);
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        total += value.byteLength;
        if (total > hardLimit || (expectedSize >= 0 && total > expectedSize)) {
          try { await reader.cancel(); } catch (_) {}
          throw new Error('检测到异常压缩率（疑似 ZIP 炸弹），已中止解压');
        }
        chunks.push(value);
      }
    } finally {
      try { reader.releaseLock(); } catch (_) {}
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    if (expectedSize >= 0 && out.length !== expectedSize) {
      throw new Error('压缩包条目解压大小不匹配，文件可能已损坏');
    }
    return out;
  }

  async function deflateRawBytes(rawBytes) {
    if (typeof CompressionStream !== 'function') {
      return { data: rawBytes, method: 0 };
    }
    try {
      const cs = new CompressionStream('deflate-raw');
      const stream = new Blob([rawBytes]).stream().pipeThrough(cs);
      const ab = await new Response(stream).arrayBuffer();
      const compressed = new Uint8Array(ab);
      if (compressed.length < rawBytes.length) {
        return { data: compressed, method: 8 };
      }
    } catch (_) {
      // Fallback safely to Store mode
    }
    return { data: rawBytes, method: 0 };
  }

  async function parseZipArchive(bytes) {
    if (!bytes || bytes.length < 22) {
      throw new Error('ZIP 文件过小或格式不完整');
    }
    if (bytes.length > MAX_ZIP_BYTES) {
      throw new Error(`皮肤压缩包不能超过 ${Math.round(MAX_ZIP_BYTES / 1024 / 1024)} MB`);
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // Locate End of Central Directory (EOCD: 0x06054b50)
    const minPos = Math.max(0, bytes.length - 65557);
    let eocdOffset = -1;
    for (let pos = bytes.length - 22; pos >= minPos; pos--) {
      if (
        bytes[pos] === 0x50 &&
        bytes[pos + 1] === 0x4b &&
        bytes[pos + 2] === 0x05 &&
        bytes[pos + 3] === 0x06
      ) {
        eocdOffset = pos;
        break;
      }
    }
    if (eocdOffset < 0) {
      throw new Error('无效的 ZIP 压缩包（未找到中央目录）');
    }

    const diskNumber = view.getUint16(eocdOffset + 4, true);
    const cdStartDisk = view.getUint16(eocdOffset + 6, true);
    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdSize = view.getUint32(eocdOffset + 12, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);

    if (diskNumber !== 0 || cdStartDisk !== 0) {
      throw new Error('不支持分卷 ZIP 压缩包');
    }
    if (totalEntries === 0xffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
      throw new Error('不支持 ZIP64 超大压缩包');
    }
    if (totalEntries > MAX_ZIP_ENTRIES * 3) {
      throw new Error(`压缩包条目数过多（上限 ${MAX_ZIP_ENTRIES} 个有效文件）`);
    }
    if (cdOffset + cdSize > bytes.length) {
      throw new Error('ZIP 中央目录越界');
    }

    const decoder = new TextDecoder('utf-8');
    const rawEntries = [];
    let cursor = cdOffset;
    let totalUncompressed = 0;

    for (let i = 0; i < totalEntries; i++) {
      if (cursor + 46 > bytes.length) {
        throw new Error('ZIP 中央目录记录截断');
      }
      if (view.getUint32(cursor, true) !== 0x02014b50) {
        throw new Error('ZIP 中央目录签名无效');
      }

      const flags = view.getUint16(cursor + 8, true);
      const method = view.getUint16(cursor + 10, true);
      const expectedCrc = view.getUint32(cursor + 16, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const uncompressedSize = view.getUint32(cursor + 24, true);
      const nameLen = view.getUint16(cursor + 28, true);
      const extraLen = view.getUint16(cursor + 30, true);
      const commentLen = view.getUint16(cursor + 32, true);
      const localHeaderOffset = view.getUint32(cursor + 42, true);

      if ((flags & 1) !== 0) {
        throw new Error('不支持加密的 ZIP 压缩包');
      }
      const nameStart = cursor + 46;
      const nameEnd = nameStart + nameLen;
      if (nameEnd + extraLen + commentLen > bytes.length) {
        throw new Error('ZIP 文件名越界');
      }
      const rawName = decoder.decode(bytes.subarray(nameStart, nameEnd)).replace(/\\/g, '/');
      cursor = nameEnd + extraLen + commentLen;

      // Skip directories and macOS Finder metadata junk
      if (!rawName || rawName.endsWith('/')) continue;
      if (rawName.startsWith('__MACOSX/') || rawName.includes('/__MACOSX/')) continue;
      const baseName = rawName.split('/').pop() || '';
      if (baseName === '.DS_Store' || baseName.startsWith('._')) continue;

      if (rawEntries.length >= MAX_ZIP_ENTRIES) {
        throw new Error(`压缩包有效文件数量超过上限（最多 ${MAX_ZIP_ENTRIES} 个）`);
      }

      if (method !== 0 && method !== 8) {
        throw new Error(`不支持的 ZIP 压缩算法（method=${method}），请使用标准 zip 打包`);
      }

      if (method === 0 && compressedSize !== uncompressedSize) {
        throw new Error(`文件 "${rawName}" 未压缩长度字段不一致，压缩包可能已篡改`);
      }

      const remainingBudget = MAX_UNCOMPRESSED_BYTES - totalUncompressed;
      if (uncompressedSize > remainingBudget) {
        throw new Error(`解压后总体积超过 ${Math.round(MAX_UNCOMPRESSED_BYTES / 1024 / 1024)} MB 安全上限`);
      }

      // Read local file header
      if (localHeaderOffset + 30 > bytes.length) {
        throw new Error('ZIP 本地文件头越界');
      }
      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new Error('ZIP 本地文件头签名无效');
      }
      const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > bytes.length) {
        throw new Error('ZIP 条目数据越界');
      }

      const slice = bytes.subarray(dataStart, dataEnd);
      const content = method === 0
        ? new Uint8Array(slice)
        : await inflateRawBytes(slice, uncompressedSize, remainingBudget);

      totalUncompressed += content.length;
      if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
        throw new Error(`解压后总体积超过 ${Math.round(MAX_UNCOMPRESSED_BYTES / 1024 / 1024)} MB 安全上限`);
      }

      if (crc32(content) !== expectedCrc) {
        throw new Error(`文件 "${rawName}" CRC32 校验失败，压缩包可能损坏`);
      }

      rawEntries.push({ name: rawName.replace(/^\/+/, ''), bytes: content });
    }

    if (rawEntries.length === 0) {
      throw new Error('ZIP 压缩包内没有有效文件');
    }

    // Auto-strip single top-level wrapper folder (e.g. Finder Compress / GitHub ZIP)
    const firstSegs = rawEntries.map(e => (e.name.includes('/') ? e.name.split('/')[0] : ''));
    const commonRoot = firstSegs[0];
    const shouldStripRoot =
      commonRoot &&
      commonRoot !== 'assets' &&
      firstSegs.every(seg => seg === commonRoot) &&
      rawEntries.every(e => e.name.startsWith(commonRoot + '/'));

    const entries = new Map();
    for (const item of rawEntries) {
      const normalized = shouldStripRoot ? item.name.slice(commonRoot.length + 1) : item.name;
      if (!normalized || normalized.includes('..')) {
        throw new Error(`检测到不安全的压缩包路径: ${item.name}`);
      }
      entries.set(normalized, item.bytes);
    }

    return entries;
  }

  async function buildZipArchive(fileEntries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const item of fileEntries) {
      const nameBytes = encoder.encode(item.name);
      const src = item.bytes != null ? item.bytes : item.data;
      const rawBytes = src instanceof Uint8Array ? src : new Uint8Array(src || 0);
      const checksum = crc32(rawBytes);

      let payload = rawBytes;
      let method = 0;
      if (item.compress) {
        const res = await deflateRawBytes(rawBytes);
        payload = res.data;
        method = res.method;
      }

      // Local file header (30 bytes + name)
      const lh = new Uint8Array(30 + nameBytes.length);
      const lhv = new DataView(lh.buffer);
      lhv.setUint32(0, 0x04034b50, true);
      lhv.setUint16(4, 20, true); // version needed
      lhv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lhv.setUint16(8, method, true);
      lhv.setUint16(10, 0, true);
      lhv.setUint16(12, 0, true);
      lhv.setUint32(14, checksum, true);
      lhv.setUint32(18, payload.length, true);
      lhv.setUint32(22, rawBytes.length, true);
      lhv.setUint16(26, nameBytes.length, true);
      lhv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, payload);

      // Central directory header (46 bytes + name)
      const ch = new Uint8Array(46 + nameBytes.length);
      const chv = new DataView(ch.buffer);
      chv.setUint32(0, 0x02014b50, true);
      chv.setUint16(4, 20, true);
      chv.setUint16(6, 20, true);
      chv.setUint16(8, 0x0800, true);
      chv.setUint16(10, method, true);
      chv.setUint16(12, 0, true);
      chv.setUint16(14, 0, true);
      chv.setUint32(16, checksum, true);
      chv.setUint32(20, payload.length, true);
      chv.setUint32(24, rawBytes.length, true);
      chv.setUint16(28, nameBytes.length, true);
      chv.setUint16(30, 0, true);
      chv.setUint16(32, 0, true);
      chv.setUint16(34, 0, true);
      chv.setUint16(36, 0, true);
      chv.setUint32(38, 0, true);
      chv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + payload.length;
    }

    const cdStart = offset;
    let cdSize = 0;
    for (const ch of centralParts) cdSize += ch.length;

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, fileEntries.length, true);
    ev.setUint16(10, fileEntries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdStart, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  }

  /* ---------------- Smart Manifest Validator & Token Compiler ---------------- */

  function parseValidColorToHex(raw) {
    if (typeof raw !== 'string') return null;
    const s = raw.trim();
    const hexMatch = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
    if (hexMatch) {
      let h = hexMatch[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return `#${h.slice(0, 6).toLowerCase()}`;
    }
    const rgbMatch = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(?:0|1(?:\.0+)?|0?\.\d+))?\s*\)$/i);
    if (rgbMatch) {
      const r = Math.min(255, Math.max(0, Number(rgbMatch[1])));
      const g = Math.min(255, Math.max(0, Number(rgbMatch[2])));
      const b = Math.min(255, Math.max(0, Number(rgbMatch[3])));
      const toHex = n => n.toString(16).padStart(2, '0');
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }
    return null;
  }

  function assertSafeParsedObject(node, depth = 0) {
    if (depth > 10 || node == null) return;
    if (typeof node === 'string') {
      if (/\burl\s*\(|@import\b|expression\s*\(|javascript\s*:/i.test(node)) {
        throw new Error('skin.json 解析后的字段含禁止的安全关键字（url( / @import / expression / javascript:）');
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) assertSafeParsedObject(item, depth + 1);
      return;
    }
    if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (/\burl\s*\(|@import\b|expression\s*\(|javascript\s*:/i.test(k)) {
          throw new Error('skin.json 字段键名含禁止的安全关键字');
        }
        assertSafeParsedObject(v, depth + 1);
      }
    }
  }

  const CORE_COLOR_TOKENS = new Set([
    '--ty-theme-primary',
    '--ty-color-primary',
    '--ty-background-base',
    '--ty-background-pc-sidebar',
    '--ty-background-card',
    '--ty-background-input',
    '--ty-text-primary',
    '--ty-text-secondary',
    '--ty-text-caption',
    '--ty-text-on-inverse'
  ]);

  function sanitizeTokens(rawTokens, baseGround) {
    const isDark = baseGround !== 'light';
    const tokenEngine = root.__QWEN_SKIN_TOKEN_ENGINE__;
    const cu = tokenEngine && tokenEngine.colorUtils;

    if (!rawTokens || typeof rawTokens !== 'object' || Array.isArray(rawTokens)) {
      throw new Error('skin.json 缺少有效的 tokens 对象');
    }

    const clean = {};
    for (const [k, v] of Object.entries(rawTokens)) {
      if (typeof k !== 'string' || !VALID_TOKEN_KEY_RE.test(k) || k.length > 80) {
        throw new Error(`不允许的 Token 键名 "${k}"（仅允许合法的 --ty-* / --qw-* 语义变量名）`);
      }
      if (typeof v !== 'string' || !v.trim()) {
        throw new Error(`Token "${k}" 的值必须为非空字符串`);
      }
      if (FORBIDDEN_CSS_RE.test(v)) {
        throw new Error(`Token "${k}" 含禁止的安全字符或外链规则`);
      }
      const trimmed = v.trim();
      if (CORE_COLOR_TOKENS.has(k) && !parseValidColorToHex(trimmed)) {
        throw new Error(`核心颜色 Token "${k}" 格式不支持（请使用 #RRGGBB 或 rgba(r,g,b,a)）：${trimmed}`);
      }
      clean[k] = trimmed;
    }

    // Derive missing core tokens gracefully so external AIs only need ~8 core variables
    const accent = clean['--ty-theme-primary'] || clean['--ty-color-primary'] || (isDark ? '#e5b969' : '#426eff');
    const baseBg = clean['--ty-background-base'] || (isDark ? '#0e1224' : '#f7f6fc');
    const sidebarBg = clean['--ty-background-pc-sidebar'] || (isDark ? (cu ? cu.mix(baseBg, '#000000', 0.72) : '#090c1a') : (cu ? cu.mix(baseBg, '#dfe4f2', 0.65) : '#f0f1f8'));
    const cardBg = clean['--ty-background-card'] || clean['--ty-background-input'] || (isDark ? (cu ? cu.mix(baseBg, '#ffffff', 0.90) : '#161e3d') : '#ffffff');
    const userQueryBg = clean['--ty-background-user-query'] || (isDark ? (cu ? cu.mix(cardBg, accent, 0.80) : '#222d5a') : (cu ? cu.mix('#ffffff', accent, 0.86) : '#ebf3ff'));
    const textPrimary = clean['--ty-text-primary'] || (isDark ? '#f4f6ff' : '#1b1f2a');
    const textSecondary = clean['--ty-text-secondary'] || (isDark ? '#c4cee8' : '#4a5268');
    const textCaption = clean['--ty-text-caption'] || (isDark ? '#94a2c7' : '#717a94');
    const inverseInk = clean['--ty-text-on-inverse'] || (cu ? cu.pickInverseText(accent) : isDark ? '#101426' : '#ffffff');

    const derived = {
      '--ty-theme-primary': accent,
      '--ty-color-primary': accent,
      '--ty-text-theme': clean['--ty-text-theme'] || accent,
      '--ty-text-link': clean['--ty-text-link'] || (isDark ? '#7ba3ff' : accent),
      '--ty-background-base': baseBg,
      '--ty-color-bg-base': baseBg,
      '--ty-background-primary': clean['--ty-background-primary'] || cardBg,
      '--ty-background-pc-sidebar': sidebarBg,
      '--ty-background-area': clean['--ty-background-area'] || cardBg,
      '--ty-background-card': cardBg,
      '--ty-background-answer-card': clean['--ty-background-answer-card'] || cardBg,
      '--ty-background-input': clean['--ty-background-input'] || cardBg,
      '--ty-background-pop': clean['--ty-background-pop'] || cardBg,
      '--ty-background-floating': clean['--ty-background-floating'] || cardBg,
      '--ty-background-menu': clean['--ty-background-menu'] || cardBg,
      '--ty-background-capsule': clean['--ty-background-capsule'] || cardBg,
      '--ty-background-setting': clean['--ty-background-setting'] || sidebarBg,
      '--ty-background-user-query': userQueryBg,
      '--ty-background-button': accent,
      '--ty-background-button-hover': clean['--ty-background-button-hover'] || accent,
      '--ty-background-black-button': accent,
      '--ty-text-primary': textPrimary,
      '--ty-text-line-base': textPrimary,
      '--ty-color-text-line': textPrimary,
      '--ty-text-secondary': textSecondary,
      '--ty-text-caption': textCaption,
      '--ty-text-on-inverse': inverseInk
    };

    return { ...derived, ...clean };
  }

  function normalizeManifest(rawManifest, hasWallpaperAsset) {
    if (!rawManifest || typeof rawManifest !== 'object' || Array.isArray(rawManifest)) {
      throw new Error('皮肤清单顶层必须是 JSON 对象');
    }
    const schemaVer = rawManifest.schemaVersion == null ? 1 : Number(rawManifest.schemaVersion);
    if (schemaVer !== 1) {
      throw new Error(`不支持的 schemaVersion: ${rawManifest.schemaVersion}（当前仅支持 1）`);
    }

    const baseGround = rawManifest.baseGround === 'light' ? 'light' : 'dark';
    const name = String(rawManifest.name || '').trim().slice(0, 40);
    if (!name) {
      throw new Error('skin.json 缺少有效的皮肤名称 "name"');
    }
    const id = slugifyId(rawManifest.id || name, 'custom-skin');
    const subtitle = String(rawManifest.subtitle || (baseGround === 'light' ? '浅色自定义主题' : '暗色自定义主题'))
      .trim()
      .slice(0, 48);
    const description = String(rawManifest.description || '外部导入的自定义千问主题皮肤。')
      .trim()
      .slice(0, 180);
    const badge = String(rawManifest.badge || '自定义').trim().slice(0, 16);

    const tokens = sanitizeTokens(rawManifest.tokens, baseGround);
    const accent = tokens['--ty-theme-primary'];

    const rawDefaults = (rawManifest.defaults && typeof rawManifest.defaults === 'object') ? rawManifest.defaults : {};
    const clampNum = (v, min, max, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
    };
    const radiusStyle = ['sharp', 'balanced', 'soft'].includes(rawDefaults.radiusStyle)
      ? rawDefaults.radiusStyle
      : 'soft';
    const mascotMode = ['none', 'chibi', 'fullbody'].includes(rawDefaults.mascotMode)
      ? rawDefaults.mascotMode
      : 'none';

    const defaults = {
      wpOpacity: clampNum(rawDefaults.wpOpacity, 0.1, 1, hasWallpaperAsset ? 0.88 : 0.85),
      wpBlur: Math.round(clampNum(rawDefaults.wpBlur, 0, 14, 0)),
      surfaceOpacity: clampNum(rawDefaults.surfaceOpacity, 0.45, 0.98, 0.82),
      scrimOpacity: clampNum(rawDefaults.scrimOpacity, 0, 1, baseGround === 'light' ? 0.52 : 0.7),
      wpPosX: Math.round(clampNum(rawDefaults.wpPosX, 35, 100, 80)),
      radiusStyle,
      mascotMode,
      mascotOpacity: clampNum(rawDefaults.mascotOpacity, 0.2, 1, 0.9),
      particles: rawDefaults.particles !== false,
      clickEffects: rawDefaults.clickEffects !== false,
      parallax: rawDefaults.parallax !== false
    };

    // Particle theme (ambientEngine requires pure #RRGGBB hex strings for Canvas addColorStop)
    const accentHex = parseValidColorToHex(accent) || (baseGround === 'light' ? '#5b5ce6' : '#e5b969');
    const linkHex = parseValidColorToHex(tokens['--ty-text-link']) || accentHex;
    const rawPt = (rawManifest.particleTheme && typeof rawManifest.particleTheme === 'object') ? rawManifest.particleTheme : {};
    const ptType = VALID_PARTICLE_TYPES.has(rawPt.type)
      ? rawPt.type
      : baseGround === 'light'
        ? 'pearls'
        : 'stardust';
    const ptColors = Array.isArray(rawPt.colors) && rawPt.colors.length
      ? rawPt.colors.map(parseValidColorToHex).filter(Boolean).slice(0, 4)
      : [accentHex, linkHex, '#ffffff'];
    const particleTheme = {
      type: ptType,
      colors: ptColors.length ? ptColors : [accentHex, '#ffffff'],
      count: Math.round(clampNum(rawPt.count, 10, 48, 28))
    };

    // Intro config (optional)
    let intro = null;
    if (rawManifest.intro && typeof rawManifest.intro === 'object') {
      const styleRaw = String(rawManifest.intro.style || '').trim();
      const style = VALID_INTRO_STYLES.has(styleRaw)
        ? styleRaw
        : baseGround === 'light'
          ? 'milktea'
          : 'porcelain';
      const normPoint = pt => {
        if (!pt || typeof pt !== 'object') return null;
        const x = Number(pt.x), y = Number(pt.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
      };
      intro = {
        style,
        kicker: String(rawManifest.intro.kicker || `QWEN SKIN · ${id.toUpperCase()}`).trim().slice(0, 64),
        title: String(rawManifest.intro.title || name).trim().slice(0, 40),
        line: String(rawManifest.intro.line || `「${name} 已就绪，开始今天的创作吧！」`).trim().slice(0, 100)
      };
      const focus = normPoint(rawManifest.intro.focus);
      const anchor = normPoint(rawManifest.intro.anchor);
      if (focus) intro.focus = focus;
      if (anchor) intro.anchor = anchor;
      if (typeof rawManifest.intro.subtitle === 'string' && rawManifest.intro.subtitle.trim()) {
        intro.subtitle = rawManifest.intro.subtitle.trim().slice(0, 40);
      }
      const wallpaperFocus = normPoint(rawManifest.intro.wallpaperFocus);
      if (wallpaperFocus) intro.wallpaperFocus = wallpaperFocus;
      if (rawManifest.intro.bridge === 'curtain' || rawManifest.intro.bridge === 'none') intro.bridge = rawManifest.intro.bridge;
      if (rawManifest.intro.titleAlign === 'right') intro.titleAlign = 'right';
      if (Array.isArray(rawManifest.intro.crops)) {
        const crops = rawManifest.intro.crops
          .map(c => {
            const pt = normPoint(c);
            const z = Number(c && c.z);
            return pt ? { ...pt, z: Number.isFinite(z) ? Math.min(4, Math.max(1.4, z)) : 2.5 } : null;
          })
          .filter(Boolean)
          .slice(0, 4);
        if (crops.length === 4) intro.crops = crops;
      }
    }

    const accentPresets = Array.isArray(rawManifest.accentPresets) && rawManifest.accentPresets.length
      ? rawManifest.accentPresets.map(parseValidColorToHex).filter(Boolean).slice(0, 6)
      : [accentHex];
    if (!accentPresets.length) accentPresets.push(accentHex);

    const mascotLines = Array.isArray(rawManifest.mascotLines) && rawManifest.mascotLines.length
      ? rawManifest.mascotLines.filter(l => typeof l === 'string' && l.trim()).map(l => l.trim().slice(0, 80)).slice(0, 5)
      : [`「${name}」已激活，随时按 ⌘⇧K 调整外观参数 ✨`];

    return {
      schemaVersion: 1,
      id,
      order: 100,
      isCustom: true,
      name,
      subtitle,
      badge,
      baseGround,
      description,
      assets: {},
      intro,
      defaults,
      particleTheme,
      tokens,
      accentPresets,
      mascotLines
    };
  }

  /* ---------------- Two-Stage Dry-Run Inspect ---------------- */

  async function inspectSkinPack(input, filename = '') {
    let rawBytes = null;
    let isTextJson = false;

    if (typeof input === 'string') {
      isTextJson = true;
      rawBytes = new TextEncoder().encode(input);
    } else if (input instanceof Blob) {
      if (!filename && typeof input.name === 'string') filename = input.name;
      if (input.size > MAX_ZIP_BYTES) {
        throw new Error(`文件体积超过上限（最大 ${Math.round(MAX_ZIP_BYTES / 1024 / 1024)} MB）`);
      }
      rawBytes = new Uint8Array(await input.arrayBuffer());
    } else if (input instanceof ArrayBuffer) {
      rawBytes = new Uint8Array(input);
    } else if (input instanceof Uint8Array) {
      rawBytes = input;
    } else {
      throw new Error('请传入 .qwskin.zip 文件、.json 文件或皮肤 JSON 文本');
    }

    if (!rawBytes || rawBytes.length === 0) {
      throw new Error('文件为空');
    }

    const isZip = !isTextJson && isZipMagic(rawBytes);
    let rawManifestText = '';
    let zipEntries = null;

    if (isZip) {
      zipEntries = await parseZipArchive(rawBytes);
      const manifestKey = ['skin.json', 'theme.json', 'manifest.json'].find(k => zipEntries.has(k));
      if (!manifestKey) {
        throw new Error('ZIP 包中未找到 skin.json（或 theme.json / manifest.json）');
      }
      const mBytes = zipEntries.get(manifestKey);
      if (mBytes.length > MAX_JSON_BYTES) {
        throw new Error('skin.json 体积超过 1 MB 上限');
      }
      rawManifestText = new TextDecoder('utf-8').decode(mBytes);
    } else {
      if (rawBytes.length > MAX_JSON_BYTES) {
        throw new Error('JSON 文件体积超过 1 MB 上限');
      }
      rawManifestText = new TextDecoder('utf-8').decode(rawBytes).replace(/^\uFEFF/, '').trim();
      // Gracefully unwrap Markdown ```json ... ``` fenced block if user pasted directly from an AI reply!
      const fenceMatch = rawManifestText.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
      if (fenceMatch) {
        rawManifestText = fenceMatch[1].trim();
      }
    }

    if (/\burl\s*\(|@import\b|javascript\s*:/i.test(rawManifestText)) {
      throw new Error('skin.json 包含禁止的安全关键字（url( / @import / javascript:）');
    }

    let parsed;
    try {
      parsed = JSON.parse(rawManifestText);
    } catch (err) {
      throw new Error(`JSON 语法解析失败：${err.message}`);
    }
    // Re-scan decoded JSON tree AFTER JSON.parse() to defeat \u0075rl( / \u0040import Unicode escapes
    assertSafeParsedObject(parsed);

    // Resolve bundled assets from ZIP
    const bundledAssets = [];
    const seenPathToEntry = new Map();
    const rawAssetsObj = parsed && parsed.assets && typeof parsed.assets === 'object' ? parsed.assets : {};

    if (isZip && zipEntries) {
      for (const slot of VALID_ASSET_SLOTS) {
        const rawRef = rawAssetsObj[slot];
        if (!rawRef || typeof rawRef !== 'string') continue;
        const normPath = normalizeAssetPath(rawRef);
        if (!normPath) {
          throw new Error(`assets.${slot} 路径非法（禁止外链、SVG 或越界路径）：${rawRef}`);
        }
        // Match exact path or case-insensitive fallback
        let entryKey = zipEntries.has(normPath) ? normPath : null;
        if (!entryKey) {
          const lowerTarget = normPath.toLowerCase();
          for (const k of zipEntries.keys()) {
            if (k.toLowerCase() === lowerTarget) {
              entryKey = k;
              break;
            }
          }
        }
        if (!entryKey) {
          throw new Error(`ZIP 包中缺少 skin.json 引用的素材文件：${normPath}`);
        }

        const fileBytes = zipEntries.get(entryKey);
        if (fileBytes.length > MAX_IMAGE_BYTES) {
          throw new Error(`图片素材 "${entryKey}" 超过 ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB 单图上限`);
        }
        const mime = detectImageMime(fileBytes);
        if (!mime) {
          throw new Error(`素材 "${entryKey}" 不是有效的 PNG / JPEG / WebP 图片（魔数校验未通过）`);
        }

        let assetItem = seenPathToEntry.get(entryKey);
        if (!assetItem) {
          assetItem = {
            slots: [slot],
            path: entryKey,
            storageKey: entryKey.replace(/\//g, '__'),
            filename: entryKey.split('/').pop() || entryKey,
            mime,
            size: fileBytes.length,
            blob: new Blob([fileBytes], { type: mime })
          };
          seenPathToEntry.set(entryKey, assetItem);
          bundledAssets.push(assetItem);
        } else {
          assetItem.slots.push(slot);
        }
      }

      // Convenience fallback: if skin.json didn't declare assets.wallpaper, auto-detect assets/wallpaper.* if present
      if (!bundledAssets.some(a => a.slots.includes('wallpaper'))) {
        for (const [k, fileBytes] of zipEntries.entries()) {
          if (/^(?:assets\/)?wallpaper\.(?:png|jpe?g|webp)$/i.test(k)) {
            const mime = detectImageMime(fileBytes);
            if (mime && fileBytes.length <= MAX_IMAGE_BYTES) {
              bundledAssets.push({
                slots: ['wallpaper'],
                path: k,
                storageKey: k.replace(/\//g, '__'),
                filename: k.split('/').pop() || k,
                mime,
                size: fileBytes.length,
                blob: new Blob([fileBytes], { type: mime })
              });
              break;
            }
          }
        }
      }
    } else {
      // Single JSON file cannot carry external image URLs
      for (const slot of VALID_ASSET_SLOTS) {
        const rawRef = rawAssetsObj[slot];
        if (rawRef && typeof rawRef === 'string' && SCHEME_RE.test(rawRef.trim())) {
          throw new Error(`单 JSON 导入不允许外链图片 (${slot})，请打包为 .qwskin.zip 后导入`);
        }
      }
    }

    const hasWallpaper = bundledAssets.some(a => a.slots.includes('wallpaper'));
    const manifest = normalizeManifest(parsed, hasWallpaper);

    // Compute WCAG contrast audit
    const tokenEngine = root.__QWEN_SKIN_TOKEN_ENGINE__;
    const scores = tokenEngine && typeof tokenEngine.computeContrast === 'function'
      ? tokenEngine.computeContrast(manifest, manifest.defaults)
      : { primary: 10, secondary: 6, button: 6 };

    const warnings = [];
    if (scores.primary < 7.0) {
      warnings.push(`主文字对比度 ${scores.primary}:1（建议 ≥ 7.0:1）`);
    }
    if (scores.secondary < 4.5) {
      warnings.push(`次级文字对比度 ${scores.secondary}:1（要求 ≥ 4.5:1）`);
    }
    if (scores.button < 4.5) {
      warnings.push(`按钮前景色对比度 ${scores.button}:1（要求 ≥ 4.5:1）`);
    }

    const wpAsset = bundledAssets.find(a => a.slots.includes('wallpaper')) || null;
    const previewWallpaperUrl = wpAsset ? URL.createObjectURL(wpAsset.blob) : '';

    return {
      format: isZip ? 'zip' : 'json',
      sourceFilename: filename || (isZip ? `${manifest.id}${SKIN_PACK_EXTENSION}` : `${manifest.id}.json`),
      manifest,
      swatch: {
        sidebar: manifest.tokens['--ty-background-pc-sidebar'],
        background: manifest.tokens['--ty-background-base'],
        card: manifest.tokens['--ty-background-card'],
        accent: manifest.tokens['--ty-theme-primary'],
        textPrimary: manifest.tokens['--ty-text-primary'],
        textSecondary: manifest.tokens['--ty-text-secondary']
      },
      contrast: {
        ...scores,
        passed: scores.primary >= 4.5 && scores.secondary >= 4.5 && scores.button >= 4.5,
        warnings
      },
      bundledAssets,
      previewWallpaperUrl
    };
  }

  /* ---------------- Export Any Skin as Portable .qwskin.zip ---------------- */

  async function exportSkinToZip(skin, resolveAssetUrl, getAssetBlob) {
    if (!skin || skin.isNative || skin.id === 'native') {
      throw new Error('原版千问无需打包导出');
    }

    const manifestCopy = {
      schemaVersion: 1,
      id: skin.id,
      order: skin.order || 100,
      name: skin.name,
      subtitle: skin.subtitle || '',
      badge: skin.badge || '自定义',
      baseGround: skin.baseGround === 'light' ? 'light' : 'dark',
      description: skin.description || '',
      assets: {},
      intro: skin.intro ? { ...skin.intro } : null,
      defaults: { ...(skin.defaults || {}) },
      particleTheme: skin.particleTheme ? { ...skin.particleTheme } : null,
      tokens: { ...(skin.tokens || {}) },
      accentPresets: Array.isArray(skin.accentPresets) ? skin.accentPresets.slice() : [],
      mascotLines: Array.isArray(skin.mascotLines) ? skin.mascotLines.slice() : []
    };

    const files = [];
    const slotFileNames = {
      wallpaper: 'wallpaper',
      introImage: 'intro-image',
      introPortrait: 'intro-portrait',
      mascotChibi: 'mascot-chibi',
      mascotFullbody: 'mascot-fullbody'
    };

    const rawAssets = skin.assets || {};
    for (const slot of VALID_ASSET_SLOTS) {
      const ref = rawAssets[slot];
      if (!ref || typeof ref !== 'string') continue;

      let blob = null;
      try {
        if (typeof getAssetBlob === 'function') {
          blob = await getAssetBlob(ref);
        }
        if (!blob && typeof resolveAssetUrl === 'function') {
          const url = resolveAssetUrl(ref);
          if (url) {
            if (url.startsWith('data:')) {
              const comma = url.indexOf(',');
              if (comma > 0) {
                const meta = url.slice(5, comma);
                const payload = url.slice(comma + 1);
                const mimeMatch = meta.match(/^([^;]+)/);
                const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
                if (/;base64/i.test(meta)) {
                  const bin = atob(payload);
                  const arr = new Uint8Array(bin.length);
                  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                  blob = new Blob([arr], { type: mimeType });
                } else {
                  blob = new Blob([decodeURIComponent(payload)], { type: mimeType });
                }
              }
            } else {
              const resp = await fetch(url);
              if (resp.ok) blob = await resp.blob();
            }
          }
        }
      } catch (_) {
        blob = null;
      }

      if (!blob || blob.size === 0) continue;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const mime = detectImageMime(bytes);
      if (!mime) continue;
      const ext = mimeToExt(mime);
      const relPath = `assets/${slotFileNames[slot]}.${ext}`;
      manifestCopy.assets[slot] = `./${relPath}`;
      files.push({ name: relPath, bytes, compress: false });
    }

    const jsonBytes = new TextEncoder().encode(JSON.stringify(manifestCopy, null, 2) + '\n');
    files.unshift({ name: 'skin.json', bytes: jsonBytes, compress: true });

    const zipBlob = await buildZipArchive(files);
    return {
      blob: zipBlob,
      filename: `${slugifyId(skin.id, 'custom-skin')}${SKIN_PACK_EXTENSION}`
    };
  }

  /* ---------------- External AI Authoring Prompt (Inspired by CC-Haha) ---------------- */

  function buildExternalSkinAuthoringPrompt(locale = 'zh') {
    if (locale === 'en') {
      return `# Qwen Skin Studio · Custom Skin Pack Authoring Spec (.qwskin.zip)

Please create a portable, upgrade-safe **Qwen Desktop / Web Skin Pack** packaged as \`<slug>.qwskin.zip\` following the exact contract below. Do NOT write arbitrary DOM CSS or JavaScript, and do NOT use external image URLs — Qwen Skin Studio renders skins strictly through declarative \`--ty-*\` semantic tokens + verified local image assets so skins survive Qianwen upgrades cleanly.

## 1. Archive Directory Layout
\`\`\`text
<slug>.qwskin.zip
├── skin.json                    # Required manifest (schemaVersion: 1)
└── assets/                      # Optional local artwork (PNG / JPEG / WebP, <= 6 MB each)
    ├── wallpaper.jpg            # Recommended 16:9 (1920x1080 or 1376x768), hero on right 65%~85%, calm left side for text
    ├── intro-portrait.png       # Optional legacy cutout (only used when no wallpaper is shipped; the v2 intro performs on wallpaper.jpg itself)
    ├── mascot-chibi.png         # Optional transparent RGBA chibi corner mascot (512~640px trimmed)
    └── mascot-fullbody.png      # Optional transparent RGBA fullbody corner mascot (512x900 trimmed)
\`\`\`

## 2. \`skin.json\` Template (Core Tokens Only — Derived Layers Auto-Compiled!)
\`\`\`json
{
  "schemaVersion": 1,
  "id": "replace-with-unique-skin-slug",
  "name": "My Custom Qwen Skin",
  "subtitle": "Style Tag · Dark / Light",
  "badge": "DIY",
  "baseGround": "dark",
  "description": "One-sentence description of the mood and palette.",
  "assets": {
    "wallpaper": "./assets/wallpaper.jpg",
    "introPortrait": "./assets/intro-portrait.png",
    "mascotChibi": "./assets/mascot-chibi.png"
  },
  "intro": {
    "style": "porcelain",
    "kicker": "QWEN SKIN · MY THEME",
    "title": "My Custom Skin",
    "line": "Welcome back! Ready to build something amazing?",
    "focus": { "x": 0.68, "y": 0.29 },
    "anchor": { "x": 0.55, "y": 0.45 }
  },
  "defaults": {
    "wpOpacity": 0.88,
    "wpBlur": 0,
    "surfaceOpacity": 0.80,
    "scrimOpacity": 0.70,
    "wpPosX": 82,
    "radiusStyle": "soft",
    "mascotMode": "none",
    "mascotOpacity": 0.90,
    "particles": true,
    "clickEffects": true,
    "parallax": true
  },
  "particleTheme": {
    "type": "stardust",
    "colors": ["#e5b969", "#8eb4ff", "#ffffff"],
    "count": 30
  },
  "tokens": {
    "--ty-theme-primary": "#e5b969",
    "--ty-text-link": "#7ba3ff",
    "--ty-background-base": "#0e1224",
    "--ty-background-pc-sidebar": "#090c1a",
    "--ty-background-card": "#161e3d",
    "--ty-background-user-query": "#222d5a",
    "--ty-text-primary": "#f4f6ff",
    "--ty-text-secondary": "#c4cee8",
    "--ty-text-caption": "#94a2c7",
    "--ty-text-on-inverse": "#101426"
  },
  "accentPresets": ["#e5b969", "#7ba3ff", "#9c8cff"],
  "mascotLines": [
    "Custom skin active! Press Cmd+Shift+K anytime to fine-tune ✨"
  ]
}
\`\`\`

## 3. Hard Constraints (Validated Automatically on Import)
- **WCAG AA Contrast**:
  - \`baseGround\`: \`"dark"\` or \`"light"\`.
  - \`--ty-text-primary\` vs \`--ty-background-card\` >= **7.0:1**; \`--ty-text-secondary\` vs \`--ty-background-base\` >= **4.5:1**; \`--ty-text-on-inverse\` vs \`--ty-theme-primary\` >= **4.5:1**.
  - All 7 Qianwen token namespaces (sidebar, segmented pills, composer, popovers, Markdown, Workbench, Settings window) are derived automatically from the 10 core tokens above.
  - Only hex (\`#RRGGBB\`) or \`rgba(...)\` values allowed. Never use \`url(...)\`, \`@import\`, or semicolons.
- **Artwork & Motion**:
  - \`assets\` slots are all optional — even a single \`wallpaper.jpg\` works cleanly!
  - \`intro.style\`: \`"veil" | "breeze" | "porcelain" | "milktea" | "neon" | "sakura" | "ink" | "amber"\` — picks the intro signature (slit-of-light / watercolour gust / glaze bloom / milk-tea swirl / glitch scan / petal wind / ink wash / lamp ignition). The intro is performed on \`wallpaper.jpg\` itself and lands pixel-exact on the backdrop.
  - \`intro.focus\` (optional): the character's eye position in the wallpaper image, normalized 0–1 (\`{ "x": 0.68, "y": 0.29 }\`). Line art starts there and the camera pulls out from it.
  - \`intro.anchor\` (optional): where the colour reveal bursts from, normalized 0–1 (fan, cup, lamp…).
  - \`particleTheme.type\`: \`"stardust" | "pearls" | "cyber" | "sakura" | "inkgold" | "embers"\`.
  - \`defaults.radiusStyle\`: \`"sharp" | "balanced" | "soft"\`.
  - Max 6 MB per image (PNG / JPEG / WebP only, no SVG), max 18 MB total zip.

## 4. Packaging Command
\`\`\`bash
(cd skin-build && zip -r ../my-qwen-skin.qwskin.zip skin.json assets)
\`\`\`
After packaging, report the \`.qwskin.zip\` path, palette hex codes, and contrast check so I can drag & drop it directly into Qwen Skin Studio (\`Cmd+Shift+K\` -> 皮肤方案 -> 导入皮肤包). (If you cannot generate files/images, output the complete \`skin.json\` code block so I can paste-import it directly.)

---
My desired Qwen skin theme / character / reference images:
`;
    }

    return `# 千问皮肤工坊 · 外部 AI / Agent 自定义皮肤包制作规范（.qwskin.zip）

请严格按照以下契约，为我创作并打包一个自包含、跨版本升级不失效的 **千问桌面端 / 网页版皮肤包**（\`<slug>.qwskin.zip\`）。
不要编写覆盖 DOM 的任意 CSS 或 JS，也不要使用任何外链图片 URL；千问皮肤工坊通过「声明式 \`--ty-*\` 语义变量 + 本地验证图片资产 + 全屏开场与粒子引擎」渲染，导入时会自动校验 WCAG 对比度与图片魔数安全格式。

## 1. 标准皮肤包目录结构
\`\`\`text
<slug>.qwskin.zip
├── skin.json                    # 必填清单文件（schemaVersion: 1）
└── assets/                      # 可选：本地图片资产（仅 PNG / JPEG / WebP，单张 <= 6 MB）
    ├── wallpaper.jpg            # 推荐 16:9 宽屏（如 1920×1080 或 1376×768），主角放右侧 65%~85%，左侧留暗/浅负空间承托文字
    ├── intro-portrait.png       # 可选（旧版兼容）：仅在没有壁纸时使用；v2 开场直接演出 wallpaper.jpg
    ├── mascot-chibi.png         # 可选：右下角 Q 版陪伴挂件（纯透明底 RGBA PNG/WebP，512~640px 裁边）
    └── mascot-fullbody.png      # 可选：右下角正比立绘挂件（纯透明底 RGBA PNG/WebP，512×900 裁边）
\`\`\`
> 提示：\`assets/\` 下所有图片均按需可选——哪怕只生成 1 张 16:9 \`wallpaper.jpg\` 也能完整导入生效；只要有壁纸，开场就会直接在你的壁纸上演出「勾线 → 显影 → 点睛」，最后一帧与壁纸逐像素对齐、主界面原地浮现！

## 2. \`skin.json\` 完整示例（只需填核心 10 个色值，其余 7 套千问变量自动派生）
\`\`\`json
{
  "schemaVersion": 1,
  "id": "replace-with-unique-skin-slug",
  "name": "我的专属千问皮肤",
  "subtitle": "主题气质 · 暗色/浅色",
  "badge": "DIY定制",
  "baseGround": "dark",
  "description": "一句话描述这套皮肤的画面氛围与配色特点。",
  "assets": {
    "wallpaper": "./assets/wallpaper.jpg",
    "introPortrait": "./assets/intro-portrait.png",
    "mascotChibi": "./assets/mascot-chibi.png"
  },
  "intro": {
    "style": "porcelain",
    "kicker": "QWEN SKIN · CUSTOM THEME",
    "title": "我的专属皮肤 · 启幕",
    "line": "「专属主题已就位，今天想一起完成什么大作呢？」",
    "focus": { "x": 0.68, "y": 0.29 },
    "anchor": { "x": 0.55, "y": 0.45 }
  },
  "defaults": {
    "wpOpacity": 0.88,
    "wpBlur": 0,
    "surfaceOpacity": 0.80,
    "scrimOpacity": 0.70,
    "wpPosX": 82,
    "radiusStyle": "soft",
    "mascotMode": "none",
    "mascotOpacity": 0.90,
    "particles": true,
    "clickEffects": true,
    "parallax": true
  },
  "particleTheme": {
    "type": "stardust",
    "colors": ["#e5b969", "#8eb4ff", "#ffffff"],
    "count": 30
  },
  "tokens": {
    "--ty-theme-primary": "#e5b969",
    "--ty-text-link": "#7ba3ff",
    "--ty-background-base": "#0e1224",
    "--ty-background-pc-sidebar": "#090c1a",
    "--ty-background-card": "#161e3d",
    "--ty-background-user-query": "#222d5a",
    "--ty-text-primary": "#f4f6ff",
    "--ty-text-secondary": "#c4cee8",
    "--ty-text-caption": "#94a2c7",
    "--ty-text-on-inverse": "#101426"
  },
  "accentPresets": ["#e5b969", "#7ba3ff", "#9c8cff", "#5cd6d0"],
  "mascotLines": [
    "专属皮肤已就位，需要我帮你写代码或整理文档吗？",
    "按 ⌘⇧K 可以随时微调壁纸、毛玻璃透明度与动效开关 ✨"
  ]
}
\`\`\`

## 3. 硬性校验规范与设计秘籍（导入时自动体检）
- **颜色层次与 WCAG AA 对比度红线**：
  - \`baseGround\` 填 \`"dark"\`（暗色）或 \`"light"\`（浅色）。
  - \`--ty-background-pc-sidebar\`（侧栏）、\`--ty-background-base\`（画布底）、\`--ty-background-card\`（卡片/输入胶囊）、\`--ty-background-user-query\`（用户气泡）请保持清晰明度阶梯，避免糊成一片。
  - 主字 \`--ty-text-primary\` 相对 \`--ty-background-card\` 建议 **≥ 7.0:1**；次字 \`--ty-text-secondary\` 相对 \`--ty-background-base\` **≥ 4.5:1**；主按钮反色字 \`--ty-text-on-inverse\` 相对 \`--ty-theme-primary\` **≥ 4.5:1**。
  - 仅使用 \`#RRGGBB\` 或 \`rgba(...)\`；严禁出现 \`url(...)\`、\`@import\`、\`javascript:\` 或分号。千问的侧栏、模型下拉、工作台、技能广场、Markdown 代码块与独立设置窗口色阶会由引擎自动编译派生。
- **开场动效、粒子与生图建议**：
  - \`intro.style\` 可选：\`"veil"\`（暗场光缝劈开 · 适合暗色电影感壁纸）/ \`"breeze"\`（风吹水彩铺开 · 适合浅色水彩壁纸）/ \`"porcelain"\`（星座勾线 · 青花釉晕开）/ \`"milktea"\`（拉花流线 · 奶茶旋涡 · 珍珠落下）/ \`"neon"\`（全息扫描 · 切片故障 · 准星锁瞳）/ \`"sakura"\`（落樱风吹显色 · 暮光斜扫）/ \`"ink"\`（飞白勾线 · 墨滴晕染 · 朱砂落印）/ \`"amber"\`（灯芯点燃 · 暖光圈照亮）。
  - \`intro.focus\`（可选）：壁纸里大小姐**眼睛**的位置（按壁纸原图归一化 0~1），勾线从这里出发、镜头从这里拉远。
  - \`intro.anchor\`（可选）：显影的爆发点（折扇 / 奶茶杯 / 台灯等），同样归一化 0~1。
  - \`particleTheme.type\` 可选：\`"stardust"\` / \`"pearls"\` / \`"cyber"\` / \`"sakura"\` / \`"inkgold"\` / \`"embers"\`。
  - \`defaults.radiusStyle\` 可选：\`"sharp"\`（机能直角）/ \`"balanced"\`（经典平衡）/ \`"soft"\`（柔和圆润）。
  - **16:9 壁纸构图秘籍**：把画面主角放在右侧 65%~85%，左侧保持干净深色（暗皮）或干净浅色留白（浅皮），并将 \`defaults.wpPosX\` 设为 \`80~85\`，保证聊天文字永远清晰可读。
  - 单张图片 ≤ 6 MB（仅 PNG / JPEG / WebP，禁 SVG），整个压缩包 ≤ 18 MB。

## 4. 打包交付命令
将生成的 \`skin.json\` 与 \`assets/\` 放进工作目录（如 \`./skin-build/\`）后执行：
\`\`\`bash
(cd skin-build && zip -r ../my-qwen-skin.qwskin.zip skin.json assets)
\`\`\`
打包完成后请汇报 \`.qwskin.zip\` 的完整路径、核心色板与对比度自检结果，我会在千问中按 \`⌘⇧K\` →「皮肤方案」→「导入皮肤包」一键拖入预览并启用！
> 若你当前环境不支持写文件或生图，也可以直接输出上面的 \`skin.json\` 完整代码块，我会点「粘贴 JSON」直接导入生效。

---
本次我想要的千问皮肤主题 / 角色设定 / 本地参考图：
`;
  }

  root.__QWEN_SKIN_PACK__ = {
    SKIN_PACK_EXTENSION,
    MAX_ZIP_BYTES,
    MAX_IMAGE_BYTES,
    VALID_ASSET_SLOTS,
    crc32,
    detectImageMime,
    normalizeAssetPath,
    slugifyId,
    parseZipArchive,
    buildZipArchive,
    normalizeManifest,
    inspectSkinPack,
    exportSkinToZip,
    buildExternalSkinAuthoringPrompt
  };
})(globalThis);
