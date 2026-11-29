/*
 * PixCake 10.x 配额兜底（含 md5 同步）
 * Surge http-response 脚本
 *
 * 目标接口：POST /v7/api/app/project_list
 *
 * 【关键机制】
 *   客户端会校验：md5(响应body) === 响应头 Cake-Hash
 *   因此改写 body 后，必须同步把响应头 Cake-Hash 改成新 body 的 md5，
 *   否则报错误码 15「校验结果数据的md5失败」。
 *
 * 【响应形态】
 *   A. 配额充足 → 200，约 270KB，Cake-Code:0，带完整 project_list
 *   B. 配额耗尽 → 400，{"code":14,"message":"套餐剩余张数不足"}
 *   C. Fix-Free-Count:true → 200，{"code":0,"data":{}} 仅 35 字节
 *
 * 【策略】
 *   1) A 形态：缓存 body 与 headers，原样放行
 *   2) B / C 形态：用缓存替换 body，并按新 body 重算 Cake-Hash
 *   3) 无缓存：构造最小结构，同样重算 md5
 */

(function () {
  var CACHE_KEY = 'PixCakeProjectListCache';
  var body = $response.body;
  var headers = $response.headers || {};

  // ── MD5（内联，避免依赖外部文件）──────────────────────
  function md5(s) {
    function add32(a, b) { return (a + b) & 0xFFFFFFFF; }
    function cmn(q, a, b, x, t) {
      a = add32(add32(a, q), add32(x, t));
      return add32((a << 0) | 0, b);
    }
    function rot(a, s) { return (a << s) | (a >>> (32 - s)); }

    // UTF-8 编码
    var bytes = [], u = unescape(encodeURIComponent(s));
    for (var i = 0; i < u.length; i++) bytes.push(u.charCodeAt(i));

    var n = bytes.length, bl = n * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    var lo = bl & 0xFFFFFFFF, hi = Math.floor(bl / 4294967296);
    bytes.push(lo & 0xFF, (lo >>> 8) & 0xFF, (lo >>> 16) & 0xFF, (lo >>> 24) & 0xFF);
    bytes.push(hi & 0xFF, (hi >>> 8) & 0xFF, (hi >>> 16) & 0xFF, (hi >>> 24) & 0xFF);

    var S = [
      7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
      5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
      4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
      6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21
    ];
    var K = [];
    for (var k = 0; k < 64; k++) {
      K[k] = Math.floor(Math.abs(Math.sin(k + 1)) * 4294967296) | 0;
    }

    var a0 = 0x67452301, b0 = 0xEFCDAB89, c0 = 0x98BADCFE, d0 = 0x10325476;

    for (var off = 0; off < bytes.length; off += 64) {
      var M = [];
      for (var j = 0; j < 16; j++) {
        M[j] = bytes[off + j * 4] | (bytes[off + j * 4 + 1] << 8) |
               (bytes[off + j * 4 + 2] << 16) | (bytes[off + j * 4 + 3] << 24);
      }
      var A = a0, B = b0, C = c0, D = d0;

      for (var r = 0; r < 64; r++) {
        var F, g;
        if (r < 16)      { F = (B & C) | (~B & D); g = r; }
        else if (r < 32) { F = (D & B) | (~D & C); g = (5 * r + 1) % 16; }
        else if (r < 48) { F = B ^ C ^ D;          g = (3 * r + 5) % 16; }
        else             { F = C ^ (B | ~D);       g = (7 * r) % 16; }

        F = (F + A + K[r] + M[g]) | 0;
        A = D; D = C; C = B;
        B = (B + rot(F, S[r])) | 0;
      }
      a0 = add32(a0, A); b0 = add32(b0, B);
      c0 = add32(c0, C); d0 = add32(d0, D);
    }

    function hx(v) {
      var s = '';
      for (var i = 0; i < 4; i++) {
        s += ((v >>> (i * 8)) & 0xFF).toString(16).padStart(2, '0');
      }
      return s;
    }
    return hx(a0) + hx(b0) + hx(c0) + hx(d0);
  }

  // ── 工具 ──────────────────────────────────────────────
  function safeParse(s) {
    try { return JSON.parse(s); } catch (e) { return null; }
  }

  function hasPayload(data) {
    if (!data || typeof data !== 'object') return false;
    for (var kk in data) {
      if (!Object.prototype.hasOwnProperty.call(data, kk)) continue;
      var v = data[kk];
      if (Array.isArray(v)) {
        if (v.length > 0) return true;
      } else if (v && typeof v === 'object') {
        if (Object.keys(v).length > 0) return true;
      } else if (v !== null && v !== undefined && v !== '') {
        if (kk.indexOf('count') === -1 && kk.indexOf('total') === -1) return true;
      }
    }
    return false;
  }

  function setHeader(hs, name, value) {
    var low = name.toLowerCase(), hit = null;
    for (var h in hs) {
      if (Object.prototype.hasOwnProperty.call(hs, h) && h.toLowerCase() === low) {
        hit = h; break;
      }
    }
    hs[hit || name] = value;
  }

  // 原响应里是否本来就有 Cake-Hash（只有带真实数据的响应才有）
  function findHeader(hs, name) {
    var low = name.toLowerCase();
    for (var h in hs) {
      if (Object.prototype.hasOwnProperty.call(hs, h) && h.toLowerCase() === low) return h;
    }
    return null;
  }

  var hasCakeHash = !!findHeader(headers, 'Cake-Hash');

  // 把 body 吐出去。
  // 若原响应带 Cake-Hash，说明客户端会校验，必须同步重算；
  // 若原本没有，就不要新增，否则反而触发校验。
  function emit(newBody) {
    if (hasCakeHash) {
      setHeader(headers, 'Cake-Hash', md5(newBody));
    }
    setHeader(headers, 'Content-Length', String(newBody.length));
    $done({ body: newBody, headers: headers });
  }

  // ── 主逻辑 ────────────────────────────────────────────
  var obj = (typeof body === 'string' && body.length) ? safeParse(body) : null;
  var valid = !!(obj && obj.code === 0 && hasPayload(obj.data));

  if (valid) {
    // A 形态：缓存并放行
    $persistentStore.write(body, CACHE_KEY);
    $done({});
    return;
  }

  // B / C 形态：优先用缓存
  var cached = $persistentStore.read(CACHE_KEY);
  if (cached) {
    var c = safeParse(cached);
    if (c && c.code === 0 && hasPayload(c.data)) {
      emit(cached);
      return;
    }
  }

  // 无缓存：构造最小结构
  emit(JSON.stringify({
    code: 0,
    data: {
      project_list: [],
      list: [],
      total: 0,
      public_left_count_str: '99999',
      mobile_left_count_str: '99999'
    },
    toast_type: 1
  }));
})();
