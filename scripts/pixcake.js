/*
 * PixCake 10.x 解锁
 * Surge http-response 脚本
 *
 * 目标接口：GET https://api.pixcakeai.com/v1/api/app/user/info
 * 适用版本：10.0 及以上（8.x 字段较少，本脚本向下兼容）
 *
 * 依据 10.1.0-352 客户端二进制中的 UserModel 解析字段表：
 *   free_pro_end_time / left_count_str / total_count_str / user_info /
 *   show_modify_info_button / org_info / can_switch_org / points /
 *   aigc_points / is_hidden_count / is_hidden_aigc_count / org_erp_infos /
 *   allow_join_points_task / userMenu / aigcPointsDetail / cake_menu / modify_info_url
 *
 * 注意：本脚本只改写客户端可见字段。
 *      服务端 /project/export/result 的实际扣费记录不受影响，
 *      若导出仍提示余额不足，需另行处理 batch_post 的 Fix-Free-Count / Is-Origin 头。
 */

(function () {
  var obj;
  try {
    obj = JSON.parse($response.body);
  } catch (e) {
    $done({});
    return;
  }
  if (!obj || typeof obj !== 'object') {
    $done({});
    return;
  }

  // 兼容 data / result 包裹，否则视为扁平结构
  var d = obj;
  if (obj.data && typeof obj.data === 'object') {
    d = obj.data;
  } else if (obj.result && typeof obj.result === 'object') {
    d = obj.result;
  }

  var FAR = 4102444799;                              // 2100-01-01
  var FAR_ISO = '2099-12-31T23:59:59+08:00';
  var N = '99999';
  var MAX = 99999;

  // ── 张数 ──────────────────────────────────────────
  d.vip_info = [{
    start_time: '2025-01-01T00:00:00+08:00',
    end_time: FAR_ISO,
    total_count: MAX,
    pre_left_count: MAX,
    left_count: MAX
  }];
  d.left_count_str = N;
  d.total_count_str = N;
  d.vip_end_time = FAR;

  // 真实配额字段：导出预扣费校验读的是这两个
  d.public_left_count_str = N;
  d.mobile_left_count_str = N;

  // ── 10.x 新增的免费 Pro 权益字段 ──────────────────
  d.free_pro_end_time = FAR;
  d.free_pro_left_time = 315360000;

  // ── 水印与显示开关 ────────────────────────────────
  d.watermark = 0;
  d.is_hidden_count = false;
  d.is_hidden_aigc_count = false;

  // ── 点数 ──────────────────────────────────────────
  d.points = Math.max(Number(d.points) || 0, MAX);
  d.aigc_points = Math.max(Number(d.aigc_points) || 0, MAX);

  // ── 文案 ──────────────────────────────────────────
  d.subscription_desc = '会员';

  // ── 用户层 ────────────────────────────────────────
  if (d.user_info && typeof d.user_info === 'object') {
    d.user_info.is_vip = 1;
    if (d.user_info.state === 0) {
      d.user_info.state = 1;
    }
  }

  // ── 商家 / 组织层（10.x 判定主要在这里）──────────
  if (d.org_info && typeof d.org_info === 'object') {
    d.org_info.subscription_is_active = true;
    d.org_info.subscription_active_tag = 1;
    d.org_info.org_vip_level = Math.max(Number(d.org_info.org_vip_level) || 0, 9);
    d.org_info.pay_level = Math.max(Number(d.org_info.pay_level) || 0, 9);
  }

  $done({ body: JSON.stringify(obj) });
})();
