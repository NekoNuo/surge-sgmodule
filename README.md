# surge-sgmodule

个人 Surge 模块集合。

## 模块列表

| 模块 | 说明 | 适用版本 |
|---|---|---|
| [PixCake-10x](PixCake-10x.sgmodule) | 像素蛋糕会员 / 张数 / 水印解锁 | 10.1.0+ |

## 安装

模块 → 从 URL 安装：

```
https://raw.githubusercontent.com/NekoNuo/surge-sgmodule/main/PixCake-10x.sgmodule
```

装好后**完全退出**目标 App（⌘Q）再重新打开，否则 MITM 不会注入已运行的进程。

---

## PixCake 10.x 解锁

### 三条脚本分别在做什么

像素蛋糕有**两条独立的额度通道**，这也是这套模块需要三个脚本的原因：

| 通道 | 接口 | 谁在请求 | 影响什么 |
|---|---|---|---|
| 显示 | `GET /v1/api/app/user/info` | 主进程 | 界面上的剩余张数、会员标识、功能入口 |
| 计费 | `GET /v7/api/app/project_list` | **仅导出子进程** | 能不能导出 |

第二点很反直觉：主进程从不请求 `project_list`。
所以只改 `user/info` 会出现「界面显示 99999，但一导出就提示套餐剩余张数不足」。

| 脚本 | 拦截 | 作用 |
|---|---|---|
| `pixcake.js` | `user/info` 响应 | 张数、会员、免费权益、点数 |
| `pixcake-quota.js` | `project_list` 响应 | 导出闸门，含缓存兜底 |
| `pixcake-export.js` | `batch_post` 请求 | 上报时标记 `Fix-Free-Count: 1` |

### 关键字段

导出子进程失败时的日志长这样：

```
finish PayApi -> payImageEffect, noEffect:0, freeEffect:0, isFixFreeCount:0, paletteFullFree:0
payImageEffect fail: {"code":14,"data":null,"message":"套餐剩余张数不足，请及时充值"}
onExportResultCallback: {"code":8,...}
```

`code:14` 来自 `project_list` 的 HTTP 400，不是 `/project/export/result`
（该接口在 10.1.0 里根本不请求）。

配额字段有四个，改前两个不够：

| 字段 | 谁读 |
|---|---|
| `left_count_str` | 界面 |
| `total_count_str` | 界面 |
| `public_left_count_str` | **导出校验** |
| `mobile_left_count_str` | 移动端 |

### 缓存兜底：先导一张原图

`project_list` 正常时返回约 270KB 的项目列表，异常时返回 400 错误体。
`pixcake-quota.js` 的策略是：

1. 收到正常响应 → 原样放行，同时把 body 存进 Surge 持久化存储
2. 收到错误响应 → 用缓存替换，并把配额刷成 99999
3. 错误且无缓存 → 返回最小结构（空列表）

**所以首次使用建议先导出一张「原图」。**

原图导出（`Is-Origin`）不扣张数，`project_list` 会正常返回 200，
这份响应被缓存下来。之后再导出精修图时，即使配额耗尽，
也能用缓存里的真实项目列表兜底，避免出现"项目列表为空"导致的其它报错。

> 若跳过这一步直接导精修图，会走第 3 层兜底，列表为空，
> 部分版本可能因此报「图片不存在」之类的次级错误。

### 排查

更新模块后确认 `[Script]` 里有**三条**规则。日志里出现 `配置已被重载`
才算加载成功——只改 URL 不触发重载时，旧规则会一直生效。

看导出进程日志：

```bash
tail -80 ~/Library/Application\ Support/PixCake-qt_pro/logs/*/export/client*.txt
```

| 现象 | 含义 |
|---|---|
| `code:1` + `cost-code` | 导出成功 |
| `code:8` + `code:14` | `project_list` 仍返回 400，检查规则是否加载 |
| `code:8` + 其它 message | 400 已拦住，但换成新问题，需看 message |

---

## 说明

这些模块只改写客户端可见字段，不改变服务端的实际计费记录。
