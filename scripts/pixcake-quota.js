/*
 * PixCake 10.x 项目列表配额
 * Surge http-response 脚本
 *
 * 目标接口：GET /v7/api/app/project_list
 *
 * 为什么需要它：
 *   导出子进程（pix-worker）在导出前会请求 project_list，
 *   服务端在该响应里做额度校验并下发 public_left_count_str。
 *   额度不足时返回 400 code 14「套餐剩余张数不足，请及时充值」，
 *   随后 PayApi 的 payImageEffect 失败，导出以 code:8 结束。
 *
 *   实测：buffered user/info 改成 99999 后界面显示正常，
 *   但 public_left_count_str 仍为真实值（2/1/0 递减），导出依旧被拦。
 *
 * 实现说明：
 *   该响应约 270KB，包含项目/图片列表，整包 JSON.parse 再 stringify
 *   既慢又可能改变数字精度与字段顺序，因此只做精确字符串替换。
 */

(function () {
  var body = $response.body;
  if (typeof body !== 'string' || body.length === 0) {
    $done({});
    return;
  }

  var N = '99999';

  // 匹配 "public_left_count_str":"<数字>" / "mobile_left_count_str":"<数字>"
  // 允许空白与整数、负数
  var rePublic = /("public_left_count_str"\s*:\s*)"-?\d+"/g;
  var reMobile = /("mobile_left_count_str"\s*:\s*)"-?\d+"/g;

  var before = body;
  body = body.replace(rePublic, '$1"' + N + '"');
  body = body.replace(reMobile, '$1"' + N + '"');

  // 没有命中就不要改动，避免无谓的 body 重写
  if (body === before) {
    $done({});
    return;
  }

  $done({ body: body });
})();
