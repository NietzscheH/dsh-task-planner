# 在其他设备安装本插件（GitHub 分发）

本插件是 DSH 第三方插件（双半边：node 持久化 + client UI），
与 `dsh-sidechain` 同一分发模式：GitHub 仓库 + profile 的 `github:` 依赖。

## 0. 数据说明（重要）

- 任务数据只保存在**本机** `~/.dsh/storages/task_planner.json`，
  不在插件目录、不在 git 仓库（仓库内只有代码、配置、测试与构建产物）。
- 其他设备安装插件**只会下载代码**，拿到的是空白数据文件，
  看不到、也不会覆盖本机的任务数据。各设备数据相互独立。
- 想把数据带到新设备：面板右上角「导出 JSON 备份」→ 传到新设备 →
  「导入 JSON 备份」。

## 一、本机：推送到 GitHub（一次性）

1. 在 GitHub 新建空仓库（公开或私有均可），本仓库：`NietzscheH/dsh-task-planner`。
2. 本机仓库添加远端并推送（分支与标签）：

   ```sh
   cd /path/to/task-planner
   git remote add origin https://github.com/NietzscheH/dsh-task-planner.git
   git push -u origin main
   git push origin v1.1.0
   ```

   仓库已包含构建产物 `lib/`，其他设备无需构建。

## 二、其他设备：安装

前提：该设备已装好 DSH 并有 profile（web 或自建），pnpm 可用
（DSH profile 目录本身就是 pnpm workspace）。

1. 编辑 `~/.dsh/profiles/<profile名>/package.json`，两处改动：

   ```jsonc
   "dependencies": {
     "@dsh-external/dsh-task-planner": "github:NietzscheH/dsh-task-planner#v1.1.0"
   },
   "dsh": { "profile": { "bundles": [
     // 原有 bundles...
     "@dsh-external/dsh-task-planner"
   ] } }
   ```

2. 安装依赖并重启：

   ```sh
   cd ~/.dsh/profiles/<profile名>
   pnpm install
   # 然后重启该 profile（web 为 dsh web）
   ```

3. 验证：

   ```sh
   dsh --profile <profile名> --dump-config | grep -A2 dsh-task-planner
   curl -s http://127.0.0.1:3080/api/taskplanner/state   # 返回空 JSON 即正常
   ```

   GUI 侧边栏出现月历缩略图即成功。

## 三、更新插件到新版本

1. 本机：改代码 → `pnpm run check` → `pnpm run build` → 提交 →
   打新标签 `git tag -a v1.1.1 -m ...` → `git push origin main v1.1.1`。
2. 其他设备：把 profile 里的 `#v1.1.0` 改成 `#v1.1.1` 后
   `pnpm install` 并重启（或改 `#main` 跟随最新）。

## 四、回滚

1. 撤销 profile package.json 的两处改动；
2. `pnpm install` 并重启。
数据文件保留，卸载插件只是不再读写它。

## 备注

- 本机开发用的是 `link:`（软链到工作区，改代码即生效）；
  分发用 `github:`（固定版本快照）。
- 仓库不包含本机绝对路径，任何设备可直接安装。
