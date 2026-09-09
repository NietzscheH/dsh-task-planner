# dsh-task-planner 安装、回滚与升级验证

插件源码与构建产物都在 `task-planner/` 包内。数据文件位于
`~/.dsh/storages/task_planner.json`，安装/回滚/升级验证都不会动它。

> 当前状态：已安装进 `~/.dsh/profiles/web`（`link:` 软链到本目录），
> 在 dsh **0.1.2-rc.1** 上适配并验证通过（2026-09）。
> 客户端 API 已迁移：`@deepseek-ai/dsh-client-runtime/client` →
> `@deepseek-ai/dsh-client-store`（createSnapshotStore）与
> `@deepseek-ai/dsh-client-ui-renderer/client`（SlotRegistry 类型）；
> `dsh.client.inject` 已清空（只依赖 shell seed）。

## 一、安装

1. 编辑 `~/.dsh/profiles/web/package.json`，两处改动：

   ```diff
     "dependencies": {
   +   "@dsh-external/dsh-task-planner": "link:/Users/yuqiaohuang/Desktop/dsh-test/task-planner",
        "@deepseek-ai/dsh-mcp-client": "0.1.0-rc.6",
        ...
      },
      "dsh": {
        "profile": {
          "bundles": [
            "@deepseek-ai/dsh-base",
            "@deepseek-ai/dsh-web-app",
            "dshmarket",
            "dsh-synapse",
   +       "@dsh-external/dsh-task-planner"
          ]
        }
      }
   ```

   > `link:` 是软链到工作区（改代码 rebuild 后重启即可生效，开发友好）；
   > 想固定快照可改成 `file:`（安装时复制一份，之后改工作区需重新 `pnpm install`）。

2. 安装依赖：

   ```sh
   cd ~/.dsh/profiles/web && pnpm install
   ```

3. 重启 dsh web（当前 3080 GUI 会短暂中断，页面刷新即可恢复）。

4. 验证：

   ```sh
   dsh --profile web --dump-config | grep -A2 dsh-task-planner   # 应看到插入条目
   curl -s http://127.0.0.1:3080/api/taskplanner/state           # 应返回 JSON
   ```

   打开 GUI：侧边栏底部出现月历缩略图，点击打开面板。

## 二、回滚

1. 撤销第 1 步的两处改动。
2. `cd ~/.dsh/profiles/web && pnpm install`
3. 重启 dsh web。

数据文件 `~/.dsh/storages/task_planner.json` 保留；卸载插件只是不再读写它。

## 三、升级 dsh 后的验证流程

dsh 升级不需要重建插件（重依赖已内联，运行时外部面很小），但要跑一遍
验证套件确认兼容性。风险点：client 半边依赖的 runtime 导出、槽位名
（`sidebar.footer.action` / `shell.overlay`）、client 模块协议——若被改动，
表现为按钮/面板**静默消失**而非报错，必须靠验证抓住。

```sh
cd task-planner
pnpm run check                                        # typecheck + 单测 + 构建
# 只读 UI 探测（不改数据）：缩略图/面板/板块渲染/控制台错误
node tests/ui-probe-3080.mjs http://127.0.0.1:3080
# 全交互回归（快照-还原数据安全）：markdown 键盘/拖拽/导入导出/归档
node tests/browser-smoke4.mjs http://127.0.0.1:3080
```

若探测发现槽位消失或 runtime 导出变更，对照新版 dsh 源码调整
`src/client/index.tsx` 的注册与 `store.ts` 的 runtime 导入。

## 四、开发循环

```sh
cd task-planner
pnpm run check          # typecheck + vitest + build
pnpm exec vitest        # 单测
node tests/browser-smoke.mjs    # 冒烟1：全交互（需测试实例 + headless Chrome）
node tests/browser-smoke2.mjs   # 冒烟2：刷新持久化/拖拽/导入导出/关页兜底
node tests/browser-smoke3.mjs   # 冒烟3：主区域布局 + 常用标签
node tests/browser-smoke4.mjs   # 冒烟4：缩略图/日期跳转/markdown 键盘交互/归档
node tests/browser-smoke5.mjs   # 冒烟5：月外格/跨级拖拽/设置页/高度固定/隐藏已完成
```

> 冒烟脚本支持第二个参数指定实例地址（默认 3081）：
> `node tests/browser-smoke4.mjs http://127.0.0.1:3080`。
> 所有冒烟都是快照-还原模式，不会清除已保存数据。
> 新版 DSH 的浏览器会话需要令牌：从实例启动输出取 `?token=...` 的值，
> 以 `DSH_TEST_TOKEN=<token>` 环境变量运行冒烟脚本。

改动代码后：`pnpm run build` → 重启 dsh web（或刷新页面）→ 生效。
