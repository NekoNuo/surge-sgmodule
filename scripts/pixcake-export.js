/*
 * PixCake 10.x 导出计费标记
 * Surge http-request 脚本
 *
 * 目标接口：POST /v{1,2,3}/api/project/export/batch_post
 *
 * 依据 10.1.0-352 导出子进程日志：
 *   finish PayApi -> payImageEffect,
 *     noEffect:0, freeEffect:0, isFixFreeCount:0, paletteFullFree:0
 *
 * 客户端把这几个开关算好后通过请求头带给服务端：
 *   Export-Ids / Effect-Param / Effect-Param-Hash / Image-Type / Image-Format
 *   Fix-Free-Count / Is-Origin / Cake-Hash2-List / Cake-Hash4 / Cake-Hash5
 *
 * isFixFreeCount 对应 Fix-Free-Count，置 1 表示不计费。
 */

(function () {
  var headers = ($request.headers || {});
  var TARGET = 'fix-free-count';
  var found = false;

  // 大小写不敏感地查找已有键，避免产生重复头
  for (var k in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, k) &&
        k.toLowerCase() === TARGET) {
      headers[k] = '1';
      found = true;
      break;
    }
  }

  if (!found) {
    headers['Fix-Free-Count'] = '1';
  }

  $done({ headers: headers });
})();
