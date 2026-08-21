# dsh-task-planner 安装与回滚步骤

插件源码与构建产物都在 `task-planner/` 包内。以下操作会修改 `~/.dsh/profiles/web/`
里的两个文件并重启 dsh web（当前 GUI）。数据文件位于
`~/.dsh/storages/task_planner.json`，安装/回滚都不会动它。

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

   打开 GUI：侧边栏底部出现日历图标按钮，点击打开面板。

## 二、回滚

1. 撤销第 1 步的两处改动。
2. `cd ~/.dsh/profiles/web && pnpm install`
3. 重启 dsh web。

数据文件 `~/.dsh/storages/task_planner.json` 保留；卸载插件只是不再读写它。

## 三、开发循环

```sh
cd task-planner
pnpm run check          # typecheck + vitest + build
pnpm exec vitest        # 单测
node tests/browser-smoke.mjs    # 冒烟1：全交互（需 3081 实例 + headless Chrome）
node tests/browser-smoke2.mjs   # 冒烟2：刷新持久化/拖拽/导入导出/关页兜底
node tests/browser-smoke3.mjs   # 冒烟3：主区域布局 + 常用标签
node tests/browser-smoke4.mjs   # 冒烟4：缩略图/日期跳转/markdown 键盘交互/导入导出
```

改动代码后：`pnpm run build` → 重启 dsh web（或刷新页面）→ 生效。
