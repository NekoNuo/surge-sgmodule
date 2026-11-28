/*
 * PixCake 10.x 导出计费头
 * Surge http-request 脚本
 *
 * 目标接口：POST /v7/api/app/project_list
 *
 * 实测（10.1.0-352）该请求的真实形态：
 *   POST，multipart/form-data，约 101KB
 *   头：Fix-Free-Count: "false"   ← 字符串，不是数字
 *   头：Cake-Hash / Effect-Param-Hash / Image-Id / Project-Id
 *   服务端配额为 0 时返回 400 {"code":14,"message":"套餐剩余张数不足，请及时充值"}
 *
 * pix-worker 内部日志与之对应：
 *   finish PayApi -> payImageEffect,
 *     noEffect:%d, freeEffect:%d, isFixFreeCount:%d, paletteFullFree:%d
 *   begin PayApi -> handlePayApiForNotEffect   ← Is-Origin 为空时走这条，不扣费
 *   Is-Origin
 *
 * 本脚本把 Fix-Free-Count 置 "true"、Is-Origin 置 "1"，
 * 让导出走不扣费分支，绕开服务端配额校验。
 */

(function () {
  var headers = $request.headers || {};

  // 目标：小写名 -> [规范头名, 值]
  var WANT = [
    ['fix-free-count', 'Fix-Free-Count', 'true'],
    ['is-origin', 'Is-Origin', '1']
  ];

  // 记录已存在的键（大小写不敏感），避免产生重复头
  var present = {};
  for (var k in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, k)) {
      present[k.toLowerCase()] = k;
    }
  }

  for (var i = 0; i < WANT.length; i++) {
    var low = WANT[i][0];
    var canon = WANT[i][1];
    var val = WANT[i][2];

    if (Object.prototype.hasOwnProperty.call(present, low)) {
      headers[present[low]] = val;
    } else {
      headers[canon] = val;
    }
  }

  $done({ headers: headers });
})();
