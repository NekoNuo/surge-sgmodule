/*
 * PixCake 10.x 导出计费头
 * Surge http-request 脚本
 *
 * 目标接口：POST /v7/api/app/project_list
 *
 * 实测结论（10.1.0-352）：
 *
 *   原始请求头  Fix-Free-Count: "false"
 *   加入        Fix-Free-Count: "true"
 *     → 服务端不再返回 400 配额不足，但改为返回 {"code":0,"data":{}}
 *       仅有 35 字节，客户端拿不到项目数据，报「错误码 7 API 请求失败」
 *
 *   也就是说 Fix-Free-Count=true 让服务端跳过了数据装配，
 *   只解决了额度校验，没有解决数据返回。
 *
 * 因此 v5 只设置 Is-Origin，保持 Fix-Free-Count 原值：
 *   pix-worker 内部逻辑
 *     begin PayApi -> handlePayApiForNotEffect   ← Is-Origin 判定
 *     Is-Origin
 *     begin PayApi -> payImageEffect
 *   若 Is-Origin 能让客户端走不扣费分支，
 *   服务端就不必跳过数据装配，可继续返回完整项目列表。
 */

(function () {
  var headers = $request.headers || {};

  var low = 'is-origin';
  var canon = 'Is-Origin';
  var val = "true";

  var found = null;
  for (var k in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, k) && k.toLowerCase() === low) {
      found = k;
      break;
    }
  }

  if (found) {
    headers[found] = val;
  } else {
    headers[canon] = val;
  }

  $done({ headers: headers });
})();
