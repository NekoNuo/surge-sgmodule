/*
 * PixCake 10.x 导出计费标记
 * Surge http-request 脚本
 *
 * 目标接口：POST /v{1,2,3}/api/project/export/batch_post
 *
 * 依据 pix-worker（10.1.0-352）导出子进程内部逻辑：
 *
 *   finish PayApi -> payImageEffect, noEffect:%d, freeEffect:%d,
 *                   isFixFreeCount:%d, paletteFullFree:%d
 *   begin  PayApi -> handlePayApiForNotEffect      ← 不扣费分支
 *          Is-Origin                               ← 该分支的判定依据
 *   begin  PayApi -> payImageEffect                ← 扣费分支（走服务端）
 *
 * 也就是说 noEffect 为真时走本地不扣费分支，
 * 否则走 payImageEffect 由服务端校验配额，配额为 0 就返回
 *   code:14「套餐剩余张数不足」→ 导出失败 code:8
 *
 * 这里把 Is-Origin / Fix-Free-Count 一起置 1，
 * 分别对应 noEffect 与 isFixFreeCount 两个开关。
 */

(function () {
  var headers = $request.headers || {};

  // 需要置为 "1" 的头（小写 -> 规范写法）
  var WANT = {
    'is-origin': 'Is-Origin',
    'fix-free-count': 'Fix-Free-Count'
  };

  // 先收集已存在的键（大小写不敏感），避免重复
  var present = {};
  for (var k in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, k)) {
      present[k.toLowerCase()] = k;
    }
  }

  for (var low in WANT) {
    if (!Object.prototype.hasOwnProperty.call(WANT, low)) {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(present, low)) {
      headers[present[low]] = '1';
    } else {
      headers[WANT[low]] = '1';
    }
  }

  $done({ headers: headers });
})();
