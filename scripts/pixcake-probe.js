/*
 * PixCake 调试探针 —— 只观察，不修改
 * 挂在 project_list 的 http-response 上，把响应头/体长度写进 Surge 脚本日志。
 * 用于确认：客户端拿到的是什么、有没有 Cake-Hash / Ptype。
 * 确认完毕后可整条规则注释掉。
 */

(function () {
  var h = $response.headers || {};
  var b = $response.body;

  var keys = [];
  for (var k in h) {
    if (Object.prototype.hasOwnProperty.call(h, k)) keys.push(k);
  }

  var info = {
    status: $response.status,
    bodyLen: (typeof b === 'string' ? b.length : -1),
    cakeHash: h['Cake-Hash'] || h['cake-hash'] || '(none)',
    ptype: h['Ptype'] || h['ptype'] || '(none)',
    cakeCode: h['Cake-Code'] || h['cake-code'] || '(none)',
    pdetailid: h['Pdetailid'] || h['pdetailid'] || '(none)',
    allHeaders: keys.join(',')
  };

  console.log('PROBE ' + JSON.stringify(info));
  if (typeof b === 'string' && b.length < 400) {
    console.log('PROBE-BODY ' + b);
  }

  $done({});
})();
