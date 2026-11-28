/*
 * PixCake 10.x 导出闸门
 * Surge http-response 脚本
 *
 * 目标接口：GET /v7/api/app/project_list
 *
 * 背景（实测证据）：
 *   只有导出子进程（pix-worker）会请求 project_list，主进程不请求。
 *   该请求是无参数的 GET，服务端凭账号配额决定成败：
 *     配额充足 → 200，body 约 270KB（项目 + 图片列表）
 *     配额为 0 → 400 {"code":14,"message":"套餐剩余张数不足，请及时充值"}
 *   客户端随后 log：payImageEffect fail → 导出失败 code:8
 *
 * 策略：
 *   1) 响应正常（code:0）→ 原样放行，同时把 body 缓存起来备用
 *   2) 响应异常（非 0）→ 用缓存替换；无缓存则构造最小可用结构
 *
 *   缓存是为了保住项目列表数据，避免替换后导出进程找不到项目。
 */

(function () {
  var KEY = 'PixCakeProjectListCache';
  var body = $response.body;
  var status = $response.status || 0;

  function safeParse(s) {
    try {
      return JSON.parse(s);
    } catch (e) {
      return null;
    }
  }

  var ok = false;
  var obj = null;

  if (typeof body === 'string' && body.length > 0) {
    obj = safeParse(body);
    if (obj && obj.code === 0) {
      ok = true;
    }
  }

  // ── 正常响应：缓存并放行 ────────────────────────────
  if (ok) {
    // 只有带数据的响应才值得缓存，避免把空壳覆盖掉好数据
    var d = obj.data;
    var hasList = d && typeof d === 'object' && Object.keys(d).length > 0;
    if (hasList) {
      $persistentStore.write(body, KEY);
    }
    $done({});
    return;
  }

  // ── 异常响应：用缓存兜底 ────────────────────────────
  $done({ body: bodyIfCached() });

  function bodyIfCached() {
    var cached = $persistentStore.read(KEY);
    if (cached && cached.length > 0) {
      var c = safeParse(cached);
      if (c && c.code === 0) {
        // 把配额字段刷成充足值再交还给客户端
        return cached
          .replace(/("public_left_count_str"\s*:\s*)"-?\d+"/g, '$1"99999"')
          .replace(/("mobile_left_count_str"\s*:\s*)"-?\d+"/g, '$1"99999"');
      }
    }

    // 无缓存：构造最小结构，至少让 code 变成 0
    return JSON.stringify({
      code: 0,
      data: {
        public_left_count_str: '99999',
        mobile_left_count_str: '99999',
        list: [],
        total: 0
      },
      toast_type: 1
    });
  }
})();
