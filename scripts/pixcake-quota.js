/*
 * PixCake 10.x 项目列表兜底
 * Surge http-response 脚本
 *
 * 目标接口：POST /v7/api/app/project_list
 *   （是 POST，multipart/form-data，不是 GET）
 *
 * 实测三种响应形态（10.1.0-352）：
 *
 *   A. 配额耗尽、未加头  → 400  {"code":14,"message":"套餐剩余张数不足"}
 *   B. 加了 Fix-Free-Count:true → 200  {"code":0,"data":{}}   仅 35 字节
 *   C. 正常有配额        → 200  约 270KB 的项目与图片列表
 *
 * 注意 B：code 为 0 但 data 是空对象，客户端会报
 *   错误码 7「API 请求失败」，因为拿不到项目数据。
 *
 * 所以不能只看 code，必须确认 data 有实际内容。
 * 判定为“有效”的标准：data 里至少有一个非空数组/对象字段。
 *
 * 策略：
 *   有效响应 → 原样放行，并写入持久化缓存
 *   无效响应 → 用缓存替换；无缓存则构造最小可用结构
 */

(function () {
  var KEY = 'PixCakeProjectListCache';
  var body = $response.body;

  function safeParse(s) {
    try {
      return JSON.parse(s);
    } catch (e) {
      return null;
    }
  }

  // data 是否含有真实内容（空对象 / 全空数组都算空）
  function hasPayload(data) {
    if (!data || typeof data !== 'object') {
      return false;
    }
    for (var k in data) {
      if (!Object.prototype.hasOwnProperty.call(data, k)) {
        continue;
      }
      var v = data[k];
      if (Array.isArray(v)) {
        if (v.length > 0) {
          return true;
        }
      } else if (v && typeof v === 'object') {
        if (Object.keys(v).length > 0) {
          return true;
        }
      } else if (v !== null && v !== undefined && v !== '') {
        // 字符串/数字字段也算内容，但纯配额字段不算
        if (k.indexOf('count') === -1 && k.indexOf('total') === -1) {
          return true;
        }
      }
    }
    return false;
  }

  function setQuota(s) {
    return s
      .replace(/("public_left_count_str"\s*:\s*)"-?\d+"/g, '$1"99999"')
      .replace(/("mobile_left_count_str"\s*:\s*)"-?\d+"/g, '$1"99999"');
  }

  var obj = null;
  if (typeof body === 'string' && body.length > 0) {
    obj = safeParse(body);
  }

  var valid = !!(obj && obj.code === 0 && hasPayload(obj.data));

  if (valid) {
    // 有效响应：缓存一份，原样放行
    $persistentStore.write(body, KEY);
    $done({});
    return;
  }

  // 无效响应：优先用缓存
  var cached = $persistentStore.read(KEY);
  if (cached && cached.length > 0) {
    var c = safeParse(cached);
    if (c && c.code === 0 && hasPayload(c.data)) {
      $done({ body: setQuota(cached) });
      return;
    }
  }

  // 无可用缓存：构造最小结构
  $done({
    body: JSON.stringify({
      code: 0,
      data: {
        project_list: [],
        list: [],
        total: 0,
        public_left_count_str: '99999',
        mobile_left_count_str: '99999'
      },
      toast_type: 1
    })
  });
})();
