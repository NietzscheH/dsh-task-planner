window.__ModuleLoader__.load({
	id: "@dsh-external/dsh-task-planner",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		let react_dom = require("react-dom");
		//#region src/data.ts
		const DEFAULT_SETTINGS = {
			rollCopy: false,
			autoRoll: false,
			rollFuture: true,
			pendingTodayOnly: false,
			autoRollDate: ""
		};
		function emptyData() {
			return {
				version: 1,
				tags: [],
				daily: {},
				weekly: {},
				monthly: {},
				projects: [],
				tagPresets: [],
				settings: { ...DEFAULT_SETTINGS }
			};
		}
		/** 补齐缺失字段（导入旧版备份文件时使用）；结构不合法返回 null。 */
		function normalizeData(value) {
			if (!looksLikeData(value)) return null;
			const v = value;
			if (!Array.isArray(v.tagPresets)) v.tagPresets = [];
			if (typeof v.weekly !== "object" || v.weekly === null || Array.isArray(v.weekly)) v.weekly = {};
			const normalizeTasks = (list) => {
				for (const task of list) {
					if (typeof task.doneAt !== "string") task.doneAt = "";
					normalizeTasks(task.children);
				}
			};
			for (const list of Object.values(v.daily)) normalizeTasks(list);
			for (const list of Object.values(v.weekly)) normalizeTasks(list);
			if (v.monthly) for (const list of Object.values(v.monthly)) normalizeTasks(list);
			for (const project of v.projects) {
				if (typeof project.archived !== "boolean") project.archived = false;
				if (typeof project.color !== "string") project.color = "";
				if (typeof project.hideDone !== "boolean") project.hideDone = false;
				normalizeTasks(project.tasks);
			}
			const rawSettings = typeof v.settings === "object" && v.settings !== null ? v.settings : {};
			v.settings = {
				...DEFAULT_SETTINGS,
				...rawSettings,
				rollCopy: Boolean(rawSettings.rollCopy),
				autoRoll: Boolean(rawSettings.autoRoll),
				rollFuture: rawSettings.rollFuture === void 0 ? true : Boolean(rawSettings.rollFuture),
				pendingTodayOnly: Boolean(rawSettings.pendingTodayOnly),
				autoRollDate: typeof rawSettings.autoRollDate === "string" ? rawSettings.autoRollDate : ""
			};
			return v;
		}
		/** 标签色板（与面板里的色块一致）。 */
		const TAG_COLORS = [
			"#f87171",
			"#fb923c",
			"#facc15",
			"#4ade80",
			"#2dd4bf",
			"#60a5fa",
			"#a78bfa",
			"#f472b6"
		];
		/** 生成新 id。浏览器用 crypto.randomUUID；非浏览器环境回退到时间戳+随机。 */
		function newId() {
			const g = globalThis;
			if (g.crypto?.randomUUID) return g.crypto.randomUUID();
			return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
		}
		/** 本地时区的 'YYYY-MM-DD'。 */
		function toDateKey(d) {
			return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
		}
		/** 'YYYY-MM'。 */
		function toMonthKey(d) {
			return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
		}
		function todayKey() {
			return toDateKey(/* @__PURE__ */ new Date());
		}
		function currentMonthKey() {
			return toMonthKey(/* @__PURE__ */ new Date());
		}
		/** dateKey -> Date（本地时区）。无效输入返回 Invalid Date。 */
		function dateKeyToDate(dateKey) {
			const [y, m, d] = dateKey.split("-").map((n) => Number.parseInt(n, 10));
			return new Date(y, m - 1, d);
		}
		/** dateKey 加 delta 天。 */
		function addDays(dateKey, delta) {
			const d = dateKeyToDate(dateKey);
			d.setDate(d.getDate() + delta);
			return toDateKey(d);
		}
		/** monthKey 加 delta 月。 */
		function addMonths(monthKey, delta) {
			const [y, m] = monthKey.split("-").map((n) => Number.parseInt(n, 10));
			return toMonthKey(new Date(y, m - 1 + delta, 1));
		}
		/**
		* 月历网格：42 格（6 行 × 7 列），周一开始，前后月日期填满。
		* 每格都是真实 dateKey；是否本月由调用方比较前 7 位判断。
		*/
		function monthGrid(monthKey) {
			const [y, m] = monthKey.split("-").map((n) => Number.parseInt(n, 10));
			const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
			const start = addDays(`${monthKey}-01`, -lead);
			const cells = [];
			for (let i = 0; i < 42; i++) cells.push(addDays(start, i));
			return cells;
		}
		/** 日期是否属于某个月（'YYYY-MM'）。 */
		function inMonth(dateKey, monthKey) {
			return dateKey.slice(0, 7) === monthKey;
		}
		const WEEKDAY_ZH = [
			"日",
			"一",
			"二",
			"三",
			"四",
			"五",
			"六"
		];
		function formatMonthLabel(monthKey) {
			const [y, m] = monthKey.split("-").map((n) => Number.parseInt(n, 10));
			return `${y} 年 ${m} 月`;
		}
		function formatDayLabel(dateKey) {
			const d = dateKeyToDate(dateKey);
			return `${d.getMonth() + 1} 月 ${d.getDate()} 日 周${WEEKDAY_ZH[d.getDay()]}`;
		}
		/** dateKey 所在周的周一日期。 */
		function weekStart(dateKey) {
			const d = dateKeyToDate(dateKey);
			const day = (d.getDay() + 6) % 7;
			d.setDate(d.getDate() - day);
			return toDateKey(d);
		}
		/** 周任务当前周 key（本周一的日期）。 */
		function currentWeekKey() {
			return weekStart(todayKey());
		}
		/** weekKey（周一日期）加 delta 周。 */
		function addWeeks(weekKey, delta) {
			return addDays(weekKey, delta * 7);
		}
		/** 周标签：'8月17日 – 8月23日 · 2026'。 */
		function formatWeekLabel(weekKey) {
			const start = dateKeyToDate(weekKey);
			const end = dateKeyToDate(addDays(weekKey, 6));
			const fmt = (d) => `${d.getMonth() + 1}月${d.getDate()}日`;
			if (start.getFullYear() !== end.getFullYear()) return `${start.getFullYear()}年${fmt(start)} – ${end.getFullYear()}年${fmt(end)}`;
			if (start.getMonth() !== end.getMonth()) return `${fmt(start)} – ${fmt(end)} · ${start.getFullYear()}`;
			return `${fmt(start)} – ${fmt(end)}`;
		}
		function newTask(text) {
			return {
				id: newId(),
				text,
				done: false,
				doneAt: "",
				children: []
			};
		}
		/** 深度查找任务节点，返回父列表与下标，找不到返回 null。 */
		function findTask(list, id) {
			for (let i = 0; i < list.length; i++) {
				if (list[i].id === id) return {
					list,
					index: i
				};
				const found = findTask(list[i].children, id);
				if (found) return found;
			}
			return null;
		}
		function addTask(list, text) {
			const task = newTask(text);
			list.push(task);
			return task;
		}
		function toggleTask(list, id) {
			const found = findTask(list, id);
			if (!found) return false;
			const task = found.list[found.index];
			task.done = !task.done;
			task.doneAt = task.done ? todayKey() : "";
			return true;
		}
		function renameTask(list, id, text) {
			const found = findTask(list, id);
			if (!found) return false;
			found.list[found.index].text = text;
			return true;
		}
		function removeTask(list, id) {
			const found = findTask(list, id);
			if (!found) return false;
			found.list.splice(found.index, 1);
			return true;
		}
		/**
		* 把任务缩进成「前一个同级任务」的子任务（markdown checklist 的 Tab 语义）。
		* 位于列表头或缩进到自身祖先时返回 false。
		*/
		function indentTask(list, id) {
			const found = findTask(list, id);
			if (!found || found.index === 0) return false;
			const target = found.list[found.index - 1];
			if (findTask(target.children, id)) return false;
			const [moved] = found.list.splice(found.index, 1);
			target.children.push(moved);
			return true;
		}
		/**
		* 反向缩进（Shift+Tab 语义）：把任务移到其父级之后（与父级同级），
		* 子任务跟随。没有父级（顶层任务）时返回 false。
		*/
		function outdentTask(list, id) {
			const found = findTask(list, id);
			if (!found) return false;
			const parent = findParent(list, id);
			if (!parent) return false;
			const [moved] = found.list.splice(found.index, 1);
			parent.list.splice(parent.index + 1, 0, moved);
			return true;
		}
		/** 找到包含该任务为直接子节点的父任务（顶层返回 null）。 */
		function findParent(list, id) {
			for (let i = 0; i < list.length; i++) {
				for (const child of list[i].children) if (child.id === id) return {
					list,
					index: i
				};
				const deeper = findParent(list[i].children, id);
				if (deeper) return deeper;
			}
			return null;
		}
		/** 在任务后插入一个新的同级空任务（markdown Enter 语义）。 */
		function insertAfter(list, id, text = "") {
			const found = findTask(list, id);
			if (!found) return null;
			const task = newTask(text);
			found.list.splice(found.index + 1, 0, task);
			return task;
		}
		/**
		* 拖拽排序：把任务移动到目标任务的同级位置（before/after）。
		* 目标在拖拽任务的子树内时拒绝（会成环）。子任务跟随移动。
		*/
		function moveTask(list, id, targetId, placement) {
			if (id === targetId) return false;
			const src = findTask(list, id);
			if (!src) return false;
			const target = findTask(list, targetId);
			if (!target) return false;
			if (findTask(src.list[src.index].children, targetId)) return false;
			let targetIndex = target.index + (placement === "after" ? 1 : 0);
			const [moved] = src.list.splice(src.index, 1);
			if (src.list === target.list && src.index < targetIndex) targetIndex -= 1;
			target.list.splice(targetIndex, 0, moved);
			return true;
		}
		/** 拖拽排序：移动项目到目标项目位置（before/after）。 */
		function moveProject(projects, id, targetId, placement) {
			if (id === targetId) return false;
			const from = projects.findIndex((p) => p.id === id);
			const to = projects.findIndex((p) => p.id === targetId);
			if (from < 0 || to < 0) return false;
			let targetIndex = to + (placement === "after" ? 1 : 0);
			const [moved] = projects.splice(from, 1);
			if (from < targetIndex) targetIndex -= 1;
			projects.splice(targetIndex, 0, moved);
			return true;
		}
		/**
		* 解析 markdown checklist 文本为任务树（粘贴导入）。
		* 支持 "- [ ]" / "- [x]" 与不带勾选框的 "- " 项目；缩进层级决定父子关系
		* （2 空格或 Tab 一级；任意 2 空格倍数）。
		*/
		function parseChecklistMarkdown(source) {
			const roots = [];
			const stack = [];
			for (const raw of source.split(/\r?\n/)) {
				const match = raw.match(/^(\s*)[-*+]\s+(?:\[( |x|X)\]\s+)?(.*)$/);
				if (!match) continue;
				const indent = match[1].replace(/\t/g, "  ").length;
				const text = match[3].trim();
				if (text === "" && match[2] === void 0) continue;
				const task = newTask(text);
				task.done = match[2] === "x" || match[2] === "X";
				while (stack.length > 0 && stack[stack.length - 1].level >= indent) stack.pop();
				if (stack.length === 0) roots.push(task);
				else stack[stack.length - 1].task.children.push(task);
				stack.push({
					level: indent,
					task
				});
			}
			return roots;
		}
		/**
		* 某日完成的项目任务（按项目顺序、树顺序展开，含子任务）。
		* 只读视图：不生成数据，取消勾选后 doneAt 清空即自动消失。
		*/
		function projectDoneOn(projects, dateKey) {
			const entries = [];
			const walk = (projectId, projectName, tasks, depth) => {
				for (const task of tasks) {
					if (task.done && task.doneAt === dateKey) entries.push({
						projectId,
						projectName,
						taskId: task.id,
						text: task.text,
						depth
					});
					walk(projectId, projectName, task.children, depth + 1);
				}
			};
			for (const project of projects) {
				if (project.archived) continue;
				walk(project.id, project.name, project.tasks, 0);
			}
			return entries;
		}
		/** 某日完成的周任务（跨所有周，按周顺序、树顺序展开，含子任务）。 */
		function weeklyDoneOn(weekly, dateKey) {
			const entries = [];
			const walk = (weekKey, tasks, depth) => {
				for (const task of tasks) {
					if (task.done && task.doneAt === dateKey) entries.push({
						weekKey,
						taskId: task.id,
						text: task.text,
						depth
					});
					walk(weekKey, task.children, depth + 1);
				}
			};
			for (const [weekKey, tasks] of Object.entries(weekly)) walk(weekKey, tasks, 0);
			entries.sort((a, b) => a.weekKey === b.weekKey ? 0 : a.weekKey < b.weekKey ? -1 : 1);
			return entries;
		}
		/** 递归统计完成度（含子任务）。 */
		function taskStats(list) {
			let total = 0;
			let done = 0;
			const walk = (tasks) => {
				for (const t of tasks) {
					total += 1;
					if (t.done) done += 1;
					walk(t.children);
				}
			};
			walk(list);
			return {
				total,
				done
			};
		}
		/**
		* 「顺延」：把 source 中所有未完成的任务（连同子任务原样搬走）移动到 target 末尾，
		* source 保留已完成项。返回搬走的任务数。
		*/
		function moveUnfinished(source, target) {
			const unfinished = source.filter((t) => !t.done);
			if (unfinished.length === 0) return 0;
			for (const t of unfinished) target.push(t);
			for (const t of unfinished) {
				const i = source.indexOf(t);
				if (i >= 0) source.splice(i, 1);
			}
			return unfinished.length;
		}
		function looksLikeData(value) {
			if (typeof value !== "object" || value === null) return false;
			const v = value;
			if (v.version !== 1) return false;
			if (!Array.isArray(v.tags) || !Array.isArray(v.projects)) return false;
			if (typeof v.daily !== "object" || v.daily === null || Array.isArray(v.daily)) return false;
			const hasWeekly = typeof v.weekly === "object" && v.weekly !== null && !Array.isArray(v.weekly);
			const hasMonthly = typeof v.monthly === "object" && v.monthly !== null && !Array.isArray(v.monthly);
			return hasWeekly || hasMonthly;
		}
		/**
		* 过滤已完成任务（「隐藏已完成」开关用）：
		* 已完成任务连同子树整体隐藏；未完成任务保留，其子任务递归过滤。
		* 返回浅克隆树（显示用；数据层操作仍作用于完整列表）。
		*/
		function filterUnfinishedTree(tasks) {
			const out = [];
			for (const task of tasks) {
				if (task.done) continue;
				out.push({
					...task,
					children: filterUnfinishedTree(task.children)
				});
			}
			return out;
		}
		/** 深度克隆任务（保留 id，用于复制顺延的去重）。 */
		function cloneTask(task) {
			return {
				id: task.id,
				text: task.text,
				done: task.done,
				doneAt: task.doneAt,
				children: task.children.map(cloneTask)
			};
		}
		/**
		* 「复制顺延」：把 source 中未完成的任务整棵复制到 target 末尾，
		* 源保留；按任务 id 去重（目标已有同 id 则跳过）。返回复制数。
		*/
		function copyUnfinished(source, target) {
			const targetIds = new Set(target.map((t) => t.id));
			let copied = 0;
			for (const task of source) {
				if (task.done || targetIds.has(task.id)) continue;
				target.push(cloneTask(task));
				copied += 1;
			}
			return copied;
		}
		/** 把所有标签按日期分组（月历与侧边栏缩略图共用，含月外日期）。 */
		function groupTagsByDate(tags) {
			const map = /* @__PURE__ */ new Map();
			for (const tag of tags) {
				const list = map.get(tag.date) ?? [];
				list.push(tag);
				map.set(tag.date, list);
			}
			return map;
		}
		/** 序列化任务树为 markdown checklist 行（导出用）。 */
		function serializeTasksMarkdown(list, depth = 0) {
			const lines = [];
			const indent = "  ".repeat(depth);
			for (const task of list) {
				const [first = "", ...rest] = task.text.split("\n");
				lines.push(`${indent}- [${task.done ? "x" : " "}] ${first}`);
				for (const line of rest) lines.push(`${indent}  ${line}`);
				lines.push(...serializeTasksMarkdown(task.children, depth + 1));
			}
			return lines;
		}
		//#endregion
		//#region src/client/api.ts
		/**
		* 浏览器半边与 host 半边之间的 HTTP 通道。
		* host 半边注册了 /api/taskplanner/state（GET/PUT），同源 fetch 即可。
		*/
		async function fetchState() {
			const res = await fetch("/api/taskplanner/state", { headers: { Accept: "application/json" } });
			if (!res.ok) throw new Error(`读取任务数据失败（HTTP ${res.status}）`);
			const payload = await res.json();
			if (!looksLikeData(payload)) throw new Error("任务数据格式异常，无法读取");
			return payload;
		}
		async function saveState(data) {
			const res = await fetch("/api/taskplanner/state", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data)
			});
			if (!res.ok) {
				let message = `保存任务数据失败（HTTP ${res.status}）`;
				try {
					const body = await res.json();
					if (typeof body.error === "string" && body.error !== "") message = body.error;
				} catch {}
				throw new Error(message);
			}
		}
		//#endregion
		//#region src/client/store.ts
		/**
		* 浏览器半边共享状态。
		* - panelStore：面板开关、月历当前月份、日任务当前日期、周任务当前周；
		* - dataStore：整份任务数据 + 同步状态（加载中 / 就绪 / 出错）。
		*
		* 两个 store 都是模块级实例（与 sidechain 的 panel-state 同一模式：浏览器半边
		* 是单 bundle，所有 import 位置共享同一实例）。数据以 host 为唯一权威来源：
		* 变更乐观写入本地 store，防抖 400ms 后整份 PUT 回 host。
		*/
		const panelStore = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
			open: false,
			calendarMonth: currentMonthKey(),
			dailyDate: todayKey(),
			weeklyWeek: currentWeekKey()
		});
		const dataStore = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
			status: "loading",
			data: emptyData(),
			rev: 0,
			dirty: false,
			saveError: null
		});
		let saveTimer;
		let saving = false;
		/** 修改任务数据并调度防抖保存。mutator 运行在 immer draft 上，可直接原地修改。 */
		function mutateData(mutator) {
			dataStore.update((s) => {
				mutator(s.data);
				s.rev += 1;
				s.dirty = true;
				s.saveError = null;
			});
			scheduleSave();
		}
		function scheduleSave() {
			clearTimeout(saveTimer);
			saveTimer = setTimeout(() => {
				flushSave();
			}, 400);
		}
		async function flushSave() {
			if (saving) return;
			const snapshot = dataStore.getSnapshot();
			if (snapshot.status !== "ready" || !snapshot.dirty) return;
			saving = true;
			const rev = snapshot.rev;
			try {
				await saveState(snapshot.data);
				dataStore.update((s) => {
					if (s.rev === rev) {
						s.dirty = false;
						s.saveError = null;
					}
				});
			} catch (error) {
				dataStore.update((s) => {
					s.saveError = error instanceof Error ? error.message : String(error);
				});
			} finally {
				saving = false;
			}
		}
		/** 立即保存（导入 / 重试按钮使用）。 */
		function saveNow() {
			flushSave();
		}
		async function loadData() {
			try {
				const data = await fetchState();
				dataStore.set({
					status: "ready",
					data,
					rev: 0,
					dirty: false,
					saveError: null
				});
				runAutoRoll();
			} catch (error) {
				dataStore.update((s) => {
					s.status = "error";
					s.saveError = error instanceof Error ? error.message : String(error);
				});
			}
		}
		function retryLoad() {
			dataStore.update((s) => {
				s.status = "loading";
				s.saveError = null;
			});
			loadData();
		}
		/** 更新插件设置（落盘走统一防抖）。 */
		function updateSettings(patch) {
			mutateData((d) => {
				Object.assign(d.settings, patch);
			});
		}
		/**
		* 自动顺延：开启时，把「上一天 / 上一周」未完成的任务顺延到今天/本周
		* （复制或移动取决于 rollCopy 设置）。
		* 每天只执行一次（autoRollDate 防抖）；无来源时也记录日期，避免当天重复扫描。
		* 来源严格取上一天/上一周：已完成的副本不会再被更早的源任务重新顺延。
		*/
		function runAutoRoll() {
			const snapshot = dataStore.getSnapshot();
			if (snapshot.status !== "ready") return;
			const settings = snapshot.data.settings;
			if (!settings.autoRoll) return;
			const today = todayKey();
			if (settings.autoRollDate === today) return;
			const week = currentWeekKey();
			const prevDay = addDays(today, -1);
			const prevWeek = addWeeks(week, -1);
			const hasPrevDay = (snapshot.data.daily[prevDay] ?? []).some((t) => !t.done);
			const hasPrevWeek = (snapshot.data.weekly[prevWeek] ?? []).some((t) => !t.done);
			mutateData((d) => {
				if (hasPrevDay) {
					const source = d.daily[prevDay] ?? [];
					const target = d.daily[today] ??= [];
					if (d.settings.rollCopy) copyUnfinished(source, target);
					else moveUnfinished(source, target);
				}
				if (hasPrevWeek) {
					const source = d.weekly[prevWeek] ?? [];
					const target = d.weekly[week] ??= [];
					if (d.settings.rollCopy) copyUnfinished(source, target);
					else moveUnfinished(source, target);
				}
				d.settings.autoRollDate = today;
			});
		}
		/** React 订阅钩子：面板状态快照（引用稳定，仅变更时更新）。 */
		function usePanelState() {
			return (0, react.useSyncExternalStore)(panelStore.subscribe, panelStore.getSnapshot);
		}
		/** React 订阅钩子：数据状态快照。 */
		function useDataState() {
			return (0, react.useSyncExternalStore)(dataStore.subscribe, dataStore.getSnapshot);
		}
		//#endregion
		//#region src/client/styles.ts
		/**
		* 面板样式：单张共享样式表，随 fiber 安装/卸载（热重载不留残片）。
		* 配色全部走平台的 --dsw-* 变量（自动适配明暗主题），附兜底值。
		*/
		const CSS = `
.tp-toggle{display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:4px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,#818b98);cursor:pointer;font-size:13px;line-height:18px}
.tp-toggle:hover,.tp-toggle:focus-visible{color:var(--dsw-alias-label-secondary,#59636e);background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-toggle[data-active]{color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-toggle svg{flex:none}

.tp-overlay{position:absolute;inset:0;display:flex;background:transparent;transition:left .2s ease}
.tp-panel{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;border-left:1px solid var(--dsw-alias-border-l2,#d1d9e0);background:var(--dsw-alias-bg-base,var(--dsw-specific-menu,#ffffff));overflow:hidden;color:var(--dsw-alias-label-primary,#1f2328)}
.tp-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;border-bottom:1px solid var(--dsw-alias-border-l2,#d1d9e0)}
.tp-head-title{font-size:15px;font-weight:600}
.tp-head-actions{display:flex;align-items:center;gap:4px}
.tp-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#59636e);cursor:pointer}
.tp-icon-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#1f2328)}
.tp-body{flex:1;min-height:0;overflow:auto;padding:16px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2,#c8d1da);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2,#a9b5c0)}
.tp-center{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:10px;color:var(--dsw-alias-label-tertiary,#818b98);font-size:14px}
.tp-status{display:flex;align-items:center;gap:8px;padding:8px 16px;border-top:1px solid var(--dsw-alias-state-error-primary,#e5484d);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 10%,transparent);color:var(--dsw-alias-state-error-primary,#e5484d);font-size:13px}
.tp-status button{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border:1px solid currentColor;border-radius:6px;background:transparent;color:inherit;cursor:pointer;font-size:13px}
.tp-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:13px;line-height:18px}
.tp-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-btn[data-primary]{border-color:transparent;background:var(--dsw-alias-brand-primary,#2f81f7);color:#fff}
.tp-btn[data-primary]:hover{filter:brightness(.95)}
.tp-btn:disabled{opacity:.5;cursor:not-allowed}
.tp-btn[data-saved]{border-color:var(--dsw-alias-state-success-primary,#2da44e);color:var(--dsw-alias-state-success-primary,#2da44e)}
.tp-btn[data-danger]{border-color:var(--dsw-alias-state-error-primary,#e5484d);background:var(--dsw-alias-state-error-primary,#e5484d);color:#fff}
.tp-btn[data-danger]:hover{filter:brightness(.95)}
.tp-btn[data-saved] svg{fill:currentColor;stroke:none}

/* 单页布局：上区三列（月历宽 + 日/周任务窄列），下区项目卡 */
.tp-board-top{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:stretch}
.tp-board-cal{min-width:0}
.tp-board-narrow{min-width:0;padding-left:14px;border-left:1px solid var(--dsw-alias-border-l2,#d1d9e0);max-height:var(--tp-top-h,none);overflow-y:auto;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2,#c8d1da);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2,#a9b5c0)}
.tp-board-projects{margin-top:20px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l2,#d1d9e0)}
.tp-section-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.tp-section-title{font-size:14px;font-weight:600;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-archive-wrap{position:relative}
.tp-archive-btn[data-open]{border-color:var(--dsw-alias-brand-primary,#2f81f7);color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-archive-backdrop{position:fixed;inset:0;z-index:30}
.tp-archive-pop{position:absolute;right:0;top:calc(100% + 6px);z-index:31;display:flex;flex-direction:column;gap:2px;min-width:220px;max-height:280px;overflow:auto;padding:6px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,#fff));box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.2))}
.tp-archive-pop-title{font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98);padding:2px 8px 4px}
.tp-archive-pop-empty{padding:10px 8px;font-size:13px;color:var(--dsw-alias-label-tertiary,#818b98);text-align:center}
.tp-archive-item{display:flex;align-items:center;gap:8px;padding:7px 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:13px;text-align:left}
.tp-archive-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-archive-item-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* 项目「更多」菜单 */
.tp-proj-menu-wrap{position:relative}
.tp-proj-more[data-open]{color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-menu-backdrop{position:fixed;inset:0;z-index:31}
.tp-proj-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:32;display:flex;flex-direction:column;gap:2px;min-width:140px;padding:4px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,#fff));box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.2))}
.tp-menu-item{display:flex;align-items:center;gap:7px;padding:6px 8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:13px;text-align:left}
.tp-menu-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-menu-item[data-danger]{color:var(--dsw-alias-state-error-primary,#e5484d)}
.tp-menu-item-mark{display:inline-block;width:14px;flex:none;color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-menu-item[data-active]{color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-menu-color{display:flex;flex-direction:column;align-items:stretch;padding:0;gap:2px}
.tp-menu-color:hover{background:transparent}
.tp-menu-item-btn{display:flex;align-items:center;gap:7px;padding:6px 8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:13px;text-align:left}
.tp-menu-item-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-menu-item-btn[data-open]{color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-color-dot{display:inline-block;width:14px;height:14px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);box-sizing:border-box}
.tp-menu-palette{display:flex;gap:4px;padding:2px 8px 8px;flex-wrap:wrap;max-width:140px}
.tp-archive-color-dot{flex:none;width:10px;height:10px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);box-sizing:border-box}

/* 设置页 */
.tp-settings{display:flex;flex-direction:column;gap:18px;max-width:560px}
.tp-settings-group{display:flex;flex-direction:column;gap:2px}
.tp-settings-group-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-secondary,#59636e);margin-bottom:4px}
.tp-setting-row{display:flex;align-items:center;gap:12px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px;background:var(--dsw-alias-bg-layer-2,transparent);cursor:pointer}
.tp-setting-row:hover{border-color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-setting-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.tp-setting-label{font-size:14px;color:var(--dsw-alias-label-primary,#1f2328)}
.tp-setting-desc{font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-setting-switch{flex:none;width:36px;height:20px;accent-color:var(--dsw-alias-brand-primary,#2f81f7);cursor:pointer}
.tp-settings-note{font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98)}

/* 删除确认弹窗 */
.tp-confirm-backdrop{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-overlay,rgba(0,0,0,.45))}
.tp-confirm-box{display:flex;flex-direction:column;gap:10px;width:min(360px,90vw);padding:16px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:12px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,#fff));box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.2));color:var(--dsw-alias-label-primary,#1f2328)}
.tp-confirm-title{font-size:15px;font-weight:600}
.tp-confirm-message{font-size:13px;line-height:19px;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-confirm-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}

/* 常用标签条 */
.tp-presets{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:8px 10px;margin-bottom:12px;border:1px dashed var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px}
.tp-presets-label{flex:none;font-size:13px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-presets-hint{font-size:13px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-preset-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 5px 2px 9px;border-radius:6px;background:var(--chip,#60a5fa);color:#fff;font-size:13px;line-height:22px;cursor:grab;user-select:none}
.tp-preset-chip:active{cursor:grabbing}
.tp-preset-chip:hover{filter:brightness(.94)}
.tp-preset-del{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border:0;border-radius:50%;background:rgba(0,0,0,.18);color:#fff;font-size:11px;line-height:1;cursor:pointer;padding:0}
.tp-preset-del:hover{background:rgba(0,0,0,.4)}

/* 月历 */
.tp-cal-nav{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.tp-cal-title{font-size:16px;font-weight:600}
.tp-cal-nav-side{display:flex;align-items:center;gap:6px}
.tp-cal-week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:6px}
.tp-cal-weekday{text-align:center;font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98);padding:1px 0}
.tp-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.tp-cal-cell{position:relative;min-height:54px;padding:4px 5px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:8px;background:var(--dsw-alias-bg-base,transparent);display:flex;flex-direction:column;gap:3px;overflow:hidden;transition:box-shadow .12s ease}
.tp-cal-cell:hover{box-shadow:var(--dsw-shadow-lv2,0 2px 8px rgba(0,0,0,.18))}
.tp-cal-cell[data-other]{opacity:.45}
.tp-cal-cell[data-today]{border-color:var(--dsw-alias-brand-primary,#2f81f7);box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary,#2f81f7)}
.tp-cal-cell[data-today]:hover{box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary,#2f81f7),var(--dsw-shadow-lv2,0 2px 8px rgba(0,0,0,.18))}
.tp-cal-cell[data-drop]{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-cal-cell[data-selected]{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2f81f7) 6%,transparent)}
.tp-cal-day{display:flex;align-items:center;justify-content:space-between;font-size:13px;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-cal-day[data-today]{color:var(--dsw-alias-brand-primary,#2f81f7);font-weight:700}
.tp-cal-plus{position:absolute;top:4px;right:4px;display:none;width:18px;height:18px;align-items:center;justify-content:center;border:0;border-radius:5px;background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-tertiary,#818b98);cursor:pointer}
.tp-cal-cell:hover .tp-cal-plus{display:inline-flex}
.tp-cal-plus:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#1f2328)}
.tp-cal-chip{display:block;width:100%;padding:1px 6px;border:0;border-radius:5px;color:#fff;font-size:12px;line-height:17px;text-align:left;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;cursor:pointer;background:var(--chip)}
.tp-cal-chip:hover{filter:brightness(.92)}
.tp-cal-dot{align-self:flex-start;display:inline-flex;align-items:center;gap:3px;font-size:11px;color:var(--dsw-alias-state-warn-primary,#b8860b)}
.tp-cal-dot::before{content:'';width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-warn-primary,#b8860b)}
.tp-tagedit{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px;margin-bottom:12px;background:var(--dsw-alias-bg-base,transparent)}
.tp-tagedit-title{font-size:13px;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-tagedit-input{width:100%;padding:7px 9px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:8px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.04));color:var(--dsw-alias-label-primary,#1f2328);font-size:14px;outline:none;box-sizing:border-box}
.tp-tagedit-input:focus{border-color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-tagedit-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.tp-tagedit-colors{display:flex;gap:4px}
.tp-tagedit-swatch{width:18px;height:18px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0}
.tp-tagedit-swatch[data-active]{border-color:var(--dsw-alias-label-primary,#1f2328);box-shadow:0 0 0 2px var(--dsw-alias-bg-base,#fff) inset}
.tp-tagedit-actions{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}

/* checklist */
.tp-check-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.tp-check-title{font-size:14px;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tp-check-nav{display:flex;align-items:center;gap:4px;margin-bottom:10px}
.tp-check-progress{display:flex;align-items:center;gap:6px;margin-left:auto;flex:1;min-width:40px}
.tp-check-bar{flex:1;height:6px;border-radius:3px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.08));overflow:hidden}
.tp-check-bar-fill{height:100%;border-radius:3px;background:var(--dsw-alias-state-success-primary,#2da44e);transition:width .2s}
.tp-check-count{font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98);white-space:nowrap}
.tp-check-add{display:flex;gap:8px;margin-bottom:12px}
.tp-check-input{flex:1;min-width:0;padding:7px 10px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:8px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.04));color:var(--dsw-alias-label-primary,#1f2328);font-size:14px;outline:none}
.tp-check-input:focus{border-color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-check-list{display:flex;flex-direction:column;gap:2px}
.tp-check-item{display:flex;flex-direction:column;gap:2px;border-radius:8px;padding:2px 4px}
.tp-check-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.04))}
.tp-check-row[data-drop=before]{box-shadow:inset 0 2px 0 var(--dsw-alias-brand-primary,#2f81f7)}
.tp-check-row[data-drop=after]{box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary,#2f81f7)}
.tp-drag-handle{display:inline-flex;flex:none;align-items:center;justify-content:center;width:18px;height:20px;color:var(--dsw-alias-label-tertiary,#818b98);cursor:grab}
.tp-proj-card:hover .tp-drag-handle{display:inline-flex}.tp-proj-card .tp-drag-handle{display:none}
.tp-drag-handle:hover{color:var(--dsw-alias-label-primary,#1f2328)}
.tp-drag-handle:active{cursor:grabbing}
.tp-check-row{display:flex;align-items:flex-start;gap:8px;min-height:30px}
.tp-check-box{margin-top:4px;flex:none;width:18px;height:18px;border:1.5px solid var(--dsw-alias-label-tertiary,#818b98);border-radius:5px;background:transparent;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;color:#fff;padding:0}
.tp-check-box[data-done]{border-color:var(--dsw-alias-state-success-primary,#2da44e);background:var(--dsw-alias-state-success-primary,#2da44e)}
.tp-check-box svg{width:12px;height:12px}
.tp-check-text-input{flex:1;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);font-family:inherit;font-size:14px;line-height:20px;padding:3px 4px;border-radius:4px;outline:none;resize:none;overflow:hidden;white-space:pre-wrap;word-break:break-word;box-sizing:border-box;min-height:26px}
.tp-check-text-input:focus{background:var(--dsw-alias-fill-l2,rgba(0,0,0,.05))}
.tp-check-text-input::placeholder{color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-check-item[data-done] .tp-check-text-input{color:var(--dsw-alias-label-tertiary,#818b98);text-decoration:line-through}
.tp-check-edit{flex:1;min-width:0;padding:5px 8px;border:1px solid var(--dsw-alias-brand-primary,#2f81f7);border-radius:8px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:14px;outline:none}
.tp-check-actions{display:none;align-items:center;gap:2px;flex:none;margin-top:2px}
.tp-check-item:hover .tp-check-actions{display:inline-flex}
.tp-check-btn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-tertiary,#818b98);cursor:pointer;padding:0}
.tp-check-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#1f2328)}
.tp-check-btn[data-danger]:hover{color:var(--dsw-alias-state-error-primary,#e5484d)}
.tp-check-children{margin-left:22px;padding-left:10px;border-left:1px solid var(--dsw-alias-border-l2,#d1d9e0);display:flex;flex-direction:column;gap:2px}
.tp-projdone{margin-top:14px;padding-top:10px;border-top:1px dashed var(--dsw-alias-border-l2,#d1d9e0)}
.tp-projdone-head{display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-projdone-row{display:flex;align-items:flex-start;gap:6px;padding:2px 0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-projdone-check{flex:none;width:14px;height:14px;margin-top:2px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2da44e) 16%,transparent);color:var(--dsw-alias-state-success-primary,#2da44e);font-size:10px;line-height:14px;text-align:center}
.tp-projdone-text{flex:1;min-width:0;word-break:break-word}
.tp-projdone-project{flex:none;font-size:11px;padding:0 6px;border-radius:999px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.06))}
.tp-check-empty{padding:24px 0;text-align:center;color:var(--dsw-alias-label-tertiary,#818b98);font-size:14px}

/* 项目卡片 */
.tp-proj-grid{display:flex;gap:16px;align-items:flex-start}
.tp-proj-col{flex:0 0 var(--tp-narrow,280px);min-width:0;display:flex;flex-direction:column;gap:16px}
.tp-proj-card{min-width:0;display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:12px;background:var(--dsw-alias-bg-layer-2,transparent)}
.tp-proj-new{border-style:dashed;background:transparent}
.tp-proj-card[data-drop=before]{box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary,#2f81f7)}
.tp-proj-card[data-drop=after]{box-shadow:inset -2px 0 0 var(--dsw-alias-brand-primary,#2f81f7)}
.tp-proj-head{display:flex;align-items:flex-start;gap:8px;min-height:26px}
.tp-proj-actions{display:flex;align-items:center;gap:2px;flex:none}
.tp-proj-title{flex:1;min-width:0;font-size:15px;font-weight:600;line-height:20px;white-space:normal;overflow-wrap:anywhere}
.tp-proj-count{flex:none;font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98);margin-top:3px}

/* 侧边栏月历缩略图 */
.tp-mini-cal{display:flex;flex-direction:column;gap:3px;align-items:stretch;width:100%;max-width:100%;box-sizing:border-box;padding:5px 2px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;text-align:left}
.tp-mini-cal:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-mini-cal[data-active]{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2f81f7) 10%,transparent)}
.tp-mini-head{display:flex;justify-content:center;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-mini-week{display:grid;grid-template-columns:repeat(7,1fr);font-size:8px;color:var(--dsw-alias-label-tertiary,#818b98);text-align:center}
.tp-mini-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
.tp-mini-cell{display:flex;flex-direction:column;align-items:center;gap:2px;min-height:20px;padding:2px 0;border-radius:4px}
.tp-mini-cell:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.08))}
.tp-mini-cell[data-other]{visibility:hidden}
.tp-mini-num{font-size:11px;line-height:13px;color:var(--dsw-alias-label-primary,#1f2328)}
.tp-mini-cell[data-other]{opacity:.55}
.tp-mini-cell[data-today] .tp-mini-num{color:var(--dsw-alias-brand-primary,#2f81f7);font-weight:700}
.tp-mini-cell[data-selected]{outline:1px solid var(--dsw-alias-brand-primary,#2f81f7);outline-offset:-1px}
.tp-mini-dots{display:flex;gap:2px;min-height:4px}
.tp-mini-dot{width:10px;height:4px;border-radius:2px}
.tp-mini-more{font-size:7px;line-height:3px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-mini-cal:not([data-wide]){align-items:center;gap:4px;padding:1px}
.tp-mini-rail-grid{display:grid;grid-template-columns:repeat(7,6px);gap:2px}
.tp-mini-rail-cell{width:6px;height:6px;border-radius:1px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.12));cursor:pointer}
.tp-mini-rail-cell[data-other]{opacity:.5}
.tp-mini-rail-cell[data-today]{outline:1px solid var(--dsw-alias-brand-primary,#2f81f7);outline-offset:1px}
.tp-mini-rail-cell[data-selected]{outline:1px solid var(--dsw-alias-label-primary,#1f2328);outline-offset:1px}
`;
		/** 安装共享样式表；返回 disposer（随 fiber 卸载删除）。 */
		function installStyles() {
			if (typeof document === "undefined") return () => {};
			const tagId = "@dsh-external/dsh-task-planner/styles";
			if (document.querySelector(`style[data-plugin-css="${tagId}"]`) !== null) return () => {
				document.querySelector(`style[data-plugin-css="${tagId}"]`)?.remove();
			};
			const tag = document.createElement("style");
			tag.dataset.plugin = "@dsh-external/dsh-task-planner";
			tag.dataset.pluginCss = tagId;
			tag.textContent = CSS;
			document.head.appendChild(tag);
			return () => {
				tag.remove();
			};
		}
		//#endregion
		//#region src/client/layout.ts
		/**
		* 布局小工具：定位 shell 的侧边栏列并读取其宽度。
		*
		* 新版 DSH 的框架结构变化：
		* - 宽视口：框架首个子元素是侧边栏列（class 含 "sidebarCol"）；
		* - 窄视口（<768）：进入「抽屉模式」，框架首个子元素变成遮罩层
		*   （data-sidebar-mask），侧边栏是覆盖层——此时面板应占满主区域。
		* 因此用 class 特征定位侧边栏列，抽屉模式返回 null（宽度回退 0）。
		*/
		function frameOf() {
			const frame = document.querySelector("[data-shell-overlay]")?.parentElement;
			return frame instanceof HTMLElement ? frame : null;
		}
		/** 抽屉模式（窄视口）：侧边栏是覆盖层，不占主区域宽度。 */
		function isDrawerMode() {
			const frame = frameOf();
			return frame !== null && frame.querySelector("[data-sidebar-mask]") !== null;
		}
		/** 侧边栏列元素；抽屉模式下返回 null。 */
		function sidebarColumn() {
			const frame = frameOf();
			if (frame === null || isDrawerMode()) return null;
			return frame.querySelector("[class*=\"sidebarCol\"]");
		}
		/** 侧边栏列的当前宽度；取不到或抽屉模式返回 0（面板占满主区域）。 */
		function sidebarWidth() {
			const col = sidebarColumn();
			if (col === null) return 0;
			const width = Math.round(col.getBoundingClientRect().width);
			return width > 0 ? width : 0;
		}
		//#endregion
		//#region src/client/icons.tsx
		function base(props, children, fill = false) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: 16,
				height: 16,
				viewBox: "0 0 16 16",
				"aria-hidden": true,
				fill: fill ? "currentColor" : "none",
				stroke: fill ? "none" : "currentColor",
				strokeWidth: 1.5,
				strokeLinecap: "round",
				strokeLinejoin: "round",
				...props,
				children
			});
		}
		function PlusIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 3v10M3 8h10" }));
		}
		function CheckIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3.5 8.5l3 3 6-6.5" }));
		}
		function ArchiveIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.5 4.5h11l-1.1 8a1.25 1.25 0 0 1-1.24 1.1H4.84a1.25 1.25 0 0 1-1.24-1.1l-1.1-8z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M1.75 4.5h12.5M6 4.5V2.75h4V4.5M8 8v3.5" })] }));
		}
		function MoreIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "4",
					cy: "8",
					r: "1",
					fill: "currentColor",
					stroke: "none"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "8",
					cy: "8",
					r: "1",
					fill: "currentColor",
					stroke: "none"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "12",
					cy: "8",
					r: "1",
					fill: "currentColor",
					stroke: "none"
				})
			] }));
		}
		function GripIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "5",
					cy: "4",
					r: "0.9",
					fill: "currentColor",
					stroke: "none"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "11",
					cy: "4",
					r: "0.9",
					fill: "currentColor",
					stroke: "none"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "5",
					cy: "8",
					r: "0.9",
					fill: "currentColor",
					stroke: "none"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "11",
					cy: "8",
					r: "0.9",
					fill: "currentColor",
					stroke: "none"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "5",
					cy: "12",
					r: "0.9",
					fill: "currentColor",
					stroke: "none"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "11",
					cy: "12",
					r: "0.9",
					fill: "currentColor",
					stroke: "none"
				})
			] }));
		}
		function StarIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 1.75l1.9 3.85 4.25.62-3.07 3 0.73 4.23L8 11.4l-3.81 2.05 0.73-4.23-3.07-3 4.25-.62L8 1.75z" }));
		}
		function CloseIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 4l8 8M12 4l-8 8" }));
		}
		function TrashIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.75 4.25h10.5M6.5 4.25V3a.75.75 0 0 1 .75-.75h1.5a.75.75 0 0 1 .75.75v1.25" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 4.25l.6 8a1.25 1.25 0 0 0 1.24 1.14h4.32a1.25 1.25 0 0 0 1.24-1.14l.6-8" })] }));
		}
		function ChevronLeftIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M10 3.5L5.5 8l4.5 4.5" }));
		}
		function ChevronRightIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M6 3.5L10.5 8 6 12.5" }));
		}
		function DownloadIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 2.5v7M5 7l3 3 3-3M2.75 12.75h10.5" }));
		}
		function UploadIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 10.5v-7M5 6l3-3 3 3M2.75 12.75h10.5" }));
		}
		function DocIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 1.75h5.25L13 5.5v8.75H4V1.75z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9 1.75v4h4M6.5 8h5M6.5 10.5h5" })] }));
		}
		function RefreshIcon(props) {
			return base(props, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M13.5 8a5.5 5.5 0 1 1-1.61-3.89" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M13.5 1.75v3h-3" })] }));
		}
		//#endregion
		//#region src/client/ui/CalendarBoard.tsx
		/**
		* 板块 1：月日历。点「+」给日期打彩色标签；点标签编辑/删除；标签可拖到
		* 其他日期；有未完成日任务的日期显示圆点；双击日期跳转到该日日任务板块。
		* 常用标签条：标签编辑器可把标签「存为常用」，之后从常用条拖到任意日期复用。
		*/
		const WEEKDAYS = [
			"一",
			"二",
			"三",
			"四",
			"五",
			"六",
			"日"
		];
		function pendingOf(data, dateKey) {
			if (data.settings.pendingTodayOnly && dateKey !== todayKey()) return 0;
			const stats = taskStats(data.daily[dateKey] ?? []);
			return stats.total - stats.done;
		}
		function CalendarBoard() {
			const panel = usePanelState();
			const data = dataStore.getSnapshot().data;
			const month = panel.calendarMonth;
			const [editor, setEditor] = (0, react.useState)(null);
			const [dragOverDate, setDragOverDate] = (0, react.useState)(null);
			const [presetSaved, setPresetSaved] = (0, react.useState)(false);
			const presetTimer = (0, react.useRef)(null);
			const tagsByDate = (0, react.useMemo)(() => groupTagsByDate(data.tags), [data.tags]);
			const grid = (0, react.useMemo)(() => monthGrid(month), [month]);
			const today = todayKey();
			const openNewTag = (date) => {
				setEditor({
					date,
					tagId: null,
					text: "",
					color: TAG_COLORS[3]
				});
			};
			/** 点击日期格：右侧日任务跳到该日期、周任务跳到该周。 */
			const jumpToDate = (date) => {
				panelStore.update((s) => {
					s.dailyDate = date;
					s.weeklyWeek = weekStart(date);
				});
			};
			const saveEditor = () => {
				if (!editor) return;
				const text = editor.text.trim();
				if (text === "") {
					setEditor(null);
					return;
				}
				const { date, tagId, color } = editor;
				mutateData((d) => {
					if (tagId === null) d.tags.push({
						id: newId(),
						date,
						text,
						color
					});
					else {
						const tag = d.tags.find((t) => t.id === tagId);
						if (tag) {
							tag.text = text;
							tag.color = color;
						}
					}
				});
				setEditor(null);
			};
			const deleteEditorTag = () => {
				if (!editor?.tagId) return;
				const { tagId } = editor;
				mutateData((d) => {
					d.tags = d.tags.filter((t) => t.id !== tagId);
				});
				setEditor(null);
			};
			/** 把编辑器当前内容存为常用标签（按文本+颜色去重）。 */
			const saveAsPreset = () => {
				if (!editor) return;
				const text = editor.text.trim();
				if (text === "") return;
				mutateData((d) => {
					if (!d.tagPresets.some((p) => p.text === text && p.color === editor.color)) d.tagPresets.push({
						id: newId(),
						text,
						color: editor.color
					});
				});
				setPresetSaved(true);
				if (presetTimer.current) clearTimeout(presetTimer.current);
				presetTimer.current = setTimeout(() => setPresetSaved(false), 1600);
			};
			/** 常用标签：点击添加到今天。 */
			const addPresetToToday = (presetId) => {
				const preset = dataStore.getSnapshot().data.tagPresets.find((p) => p.id === presetId);
				if (!preset) return;
				const date = todayKey();
				mutateData((d) => {
					d.tags.push({
						id: newId(),
						date,
						text: preset.text,
						color: preset.color
					});
				});
			};
			const removePreset = (presetId) => {
				mutateData((d) => {
					d.tagPresets = d.tagPresets.filter((p) => p.id !== presetId);
				});
			};
			const onCellDrop = (e, date) => {
				e.preventDefault();
				setDragOverDate(null);
				const payload = e.dataTransfer.getData("text/plain");
				if (!payload) return;
				if (payload.startsWith("preset:")) {
					const presetId = payload.slice(7);
					const preset = dataStore.getSnapshot().data.tagPresets.find((p) => p.id === presetId);
					if (!preset) return;
					mutateData((d) => {
						d.tags.push({
							id: newId(),
							date,
							text: preset.text,
							color: preset.color
						});
					});
					return;
				}
				mutateData((d) => {
					const tag = d.tags.find((t) => t.id === payload);
					if (tag) tag.date = date;
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-cal-nav",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "tp-cal-nav-side",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "tp-icon-btn",
								title: "上一月",
								onClick: () => panelStore.update((s) => {
									s.calendarMonth = addMonths(s.calendarMonth, -1);
								}),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronLeftIcon, {})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "tp-cal-title",
								children: formatMonthLabel(month)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "tp-icon-btn",
								title: "下一月",
								onClick: () => panelStore.update((s) => {
									s.calendarMonth = addMonths(s.calendarMonth, 1);
								}),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronRightIcon, {})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "tp-btn",
								title: "回到本月",
								onClick: () => panelStore.update((s) => {
									s.calendarMonth = currentMonthKey();
								}),
								children: "本月"
							})
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: "tp-cal-nav-side" })]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-presets",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "tp-presets-label",
						children: "常用"
					}), data.tagPresets.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "tp-presets-hint",
						children: "在标签编辑器里点「存为常用」，之后拖到日期格即可复用"
					}) : data.tagPresets.map((preset) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "tp-preset-chip",
						"data-preset-id": preset.id,
						style: { "--chip": preset.color },
						draggable: true,
						title: "拖到日期格添加；点击添加到今天",
						onDragStart: (e) => {
							e.dataTransfer.setData("text/plain", `preset:${preset.id}`);
							e.dataTransfer.effectAllowed = "copy";
						},
						onClick: () => addPresetToToday(preset.id),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "tp-preset-text",
							children: preset.text
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "tp-preset-del",
							title: "删除常用标签",
							onClick: (e) => {
								e.stopPropagation();
								removePreset(preset.id);
							},
							children: "×"
						})]
					}, preset.id))]
				}),
				editor ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-tagedit",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "tp-tagedit-title",
							children: [
								formatMonthLabel(month),
								" · 为 ",
								editor.date.slice(8),
								" 日",
								editor.tagId ? "编辑标签" : "添加标签"
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							className: "tp-tagedit-input",
							value: editor.text,
							autoFocus: true,
							placeholder: "标签文本，例如：出差 / 生日 / 截止",
							onChange: (e) => setEditor({
								...editor,
								text: e.target.value
							}),
							onKeyDown: (e) => {
								if (e.key === "Enter" && !e.nativeEvent.isComposing) saveEditor();
								if (e.key === "Escape") setEditor(null);
							}
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "tp-tagedit-row",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "tp-tagedit-colors",
								children: TAG_COLORS.map((color) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "tp-tagedit-swatch",
									"data-active": editor.color === color || void 0,
									style: { background: color },
									title: `颜色 ${color}`,
									onClick: () => setEditor({
										...editor,
										color
									})
								}, color))
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "tp-tagedit-actions",
								children: [
									editor.tagId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-icon-btn",
										title: "删除标签",
										onClick: deleteEditorTag,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TrashIcon, {})
									}) : null,
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "tp-btn",
										"data-saved": presetSaved || void 0,
										title: "把此标签保存为常用，之后可直接拖拽复用",
										disabled: editor.text.trim() === "",
										onClick: saveAsPreset,
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)(StarIcon, {}),
											" ",
											presetSaved ? "已存为常用" : "存为常用"
										]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-btn",
										onClick: () => setEditor(null),
										children: "取消"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-btn",
										"data-primary": true,
										onClick: saveEditor,
										children: "保存"
									})
								]
							})]
						})
					]
				}) : null,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "tp-cal-week",
					children: WEEKDAYS.map((w) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "tp-cal-weekday",
						children: w
					}, w))
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "tp-cal-grid",
					children: grid.map((dateKey) => {
						const outOfMonth = !inMonth(dateKey, month);
						const tags = tagsByDate.get(dateKey) ?? [];
						const pending = pendingOf(data, dateKey);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "tp-cal-cell",
							"data-date": dateKey,
							"data-other": outOfMonth || void 0,
							"data-today": dateKey === today || void 0,
							"data-selected": dateKey === panel.dailyDate || void 0,
							"data-drop": dragOverDate === dateKey || void 0,
							onDragOver: (e) => {
								e.preventDefault();
								setDragOverDate(dateKey);
							},
							onDragLeave: () => {
								setDragOverDate((current) => current === dateKey ? null : current);
							},
							onDrop: (e) => onCellDrop(e, dateKey),
							onClick: () => jumpToDate(dateKey),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "tp-cal-day",
									"data-today": dateKey === today || void 0,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: Number.parseInt(dateKey.slice(8), 10) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-cal-plus",
										title: "添加标签",
										onClick: (e) => {
											e.stopPropagation();
											openNewTag(dateKey);
										},
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PlusIcon, {})
									})]
								}),
								tags.map((tag) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "tp-cal-chip",
									"data-tag-id": tag.id,
									style: { "--chip": tag.color },
									draggable: true,
									title: `${tag.text}（拖拽可移动，点击可编辑）`,
									onDragStart: (e) => {
										e.dataTransfer.setData("text/plain", tag.id);
										e.dataTransfer.effectAllowed = "move";
									},
									onClick: (e) => {
										e.stopPropagation();
										setEditor({
											date: tag.date,
											tagId: tag.id,
											text: tag.text,
											color: tag.color
										});
									},
									children: tag.text
								}, tag.id)),
								pending > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "tp-cal-dot",
									title: `${pending} 个未完成任务`,
									children: [pending, " 待办"]
								}) : null
							]
						}, dateKey);
					})
				})
			] });
		}
		//#endregion
		//#region src/client/ui/ConfirmDialog.tsx
		/**
		* 删除确认弹窗：Portal 到 body，覆盖主区域（左侧让出侧边栏），
		* Esc 在捕获阶段拦截（先于面板的 Esc 关闭监听，只取消弹窗）。
		*/
		function ConfirmDialog({ title, message, confirmLabel = "删除", onConfirm, onCancel }) {
			const [left, setLeft] = (0, react.useState)(sidebarWidth());
			(0, react.useEffect)(() => {
				const update = () => setLeft(sidebarWidth());
				update();
				const sidebarCol = sidebarColumn();
				const observer = sidebarCol !== null ? new ResizeObserver(update) : null;
				if (observer !== null && sidebarCol !== null) observer.observe(sidebarCol);
				window.addEventListener("resize", update);
				const onKey = (e) => {
					if (e.key === "Escape") {
						e.preventDefault();
						e.stopPropagation();
						onCancel();
					}
				};
				document.addEventListener("keydown", onKey, true);
				return () => {
					observer?.disconnect();
					window.removeEventListener("resize", update);
					document.removeEventListener("keydown", onKey, true);
				};
			}, [onCancel]);
			return (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "tp-confirm-backdrop",
				style: { left },
				onMouseDown: (e) => {
					if (e.target === e.currentTarget) onCancel();
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-confirm-box",
					role: "alertdialog",
					"aria-label": title,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "tp-confirm-title",
							children: title
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "tp-confirm-message",
							children: message
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "tp-confirm-actions",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "tp-btn",
								onClick: onCancel,
								children: "取消"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "tp-btn",
								"data-danger": true,
								onClick: onConfirm,
								children: confirmLabel
							})]
						})
					]
				})
			}), document.body);
		}
		//#endregion
		//#region src/client/ui/Checklist.tsx
		/**
		* 通用 checklist 编辑器（markdown 式块编辑）：
		* - 每行是常驻无边框输入框（实时提交，IME 安全）；
		* - Enter：提交并新建下一个同级空行（连续录入）；
		* - Tab / Shift+Tab：整行缩进 / 反向缩进（光标保持）；
		* - 空行 Backspace：删除并聚焦上一行；空行失焦自动删除；
		* - 顶部输入框支持粘贴 markdown checklist 文本批量导入；
		* - 拖拽手柄可对任务排序（落点上半=插前、下半=插后，支持跨层级移动）。
		*/
		/** 任务行移动/新建后按 id 聚焦其输入框（双 rAF 等待 React 重渲染）。 */
		function focusTaskInput(id) {
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					const el = document.querySelector(`[data-task-input="${id}"]`);
					if (!el) return;
					el.focus();
					const len = el.value.length;
					el.setSelectionRange(len, len);
				});
			});
		}
		function TaskRow(props) {
			const { task, prevId, parentId, mutate, onFocusTop } = props;
			const inputRef = (0, react.useRef)(null);
			(0, react.useLayoutEffect)(() => {
				const el = inputRef.current;
				if (!el) return;
				el.style.height = "auto";
				el.style.height = `${el.scrollHeight}px`;
			}, [task.text]);
			const handleKeyDown = (e) => {
				if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
					e.preventDefault();
					if (task.text.trim() === "") {
						inputRef.current?.blur();
						return;
					}
					const box = { value: null };
					mutate((root) => {
						box.value = insertAfter(root, task.id);
					});
					if (box.value) focusTaskInput(box.value.id);
					return;
				}
				if (e.key === "Tab") {
					e.preventDefault();
					if (e.shiftKey) mutate((root) => outdentTask(root, task.id));
					else mutate((root) => indentTask(root, task.id));
					focusTaskInput(task.id);
					return;
				}
				if (e.key === "Backspace" && task.text === "") {
					e.preventDefault();
					mutate((root) => removeTask(root, task.id));
					if (prevId) focusTaskInput(prevId);
					else if (parentId) focusTaskInput(parentId);
					else onFocusTop();
					return;
				}
				if (e.key === "Escape") {
					e.stopPropagation();
					inputRef.current?.blur();
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "tp-check-item",
				"data-done": task.done || void 0,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-check-row",
					"data-drop": props.dropPlacementOf(task.id) ?? void 0,
					onDragOver: (e) => props.onDragOverRow(e, task.id),
					onDrop: (e) => props.onDropRow(e, task.id),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "tp-check-box",
							"data-done": task.done || void 0,
							"aria-label": task.done ? "标记未完成" : "标记完成",
							onClick: () => mutate((root) => toggleTask(root, task.id)),
							children: task.done ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CheckIcon, {}) : null
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							ref: inputRef,
							className: "tp-check-text-input",
							"data-task-input": task.id,
							rows: 1,
							defaultValue: task.text,
							placeholder: "输入任务…",
							spellCheck: false,
							onChange: (e) => mutate((root) => renameTask(root, task.id, e.target.value)),
							onKeyDown: handleKeyDown,
							onBlur: () => {
								if (task.text.trim() === "") mutate((root) => removeTask(root, task.id));
							}
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "tp-check-actions",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "tp-drag-handle",
								draggable: true,
								title: "拖拽排序",
								onDragStart: (e) => {
									e.dataTransfer.setData("text/plain", task.id);
									e.dataTransfer.effectAllowed = "move";
									props.onDragStartTask(task.id);
								},
								onDragEnd: () => props.onDragEndTask(),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GripIcon, {})
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "tp-check-btn",
								"data-danger": true,
								title: "删除（空行可直接按 Backspace）",
								onClick: () => props.onRequestDelete(task),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TrashIcon, {})
							})]
						})
					]
				}), task.children.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "tp-check-children",
					children: task.children.map((child, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskRow, {
						...props,
						task: child,
						prevId: index > 0 ? task.children[index - 1].id : null,
						parentId: task.id
					}, child.id))
				}) : null]
			});
		}
		function Checklist({ list, mutate, placeholder }) {
			const [draft, setDraft] = (0, react.useState)("");
			const [dragId, setDragId] = (0, react.useState)(null);
			const [drop, setDrop] = (0, react.useState)(null);
			const [confirm, setConfirm] = (0, react.useState)(null);
			const topRef = (0, react.useRef)(null);
			/** 删除：无子任务直接删；有子任务弹确认。 */
			const requestDelete = (task) => {
				if (task.children.length === 0) {
					mutate((root) => removeTask(root, task.id));
					return;
				}
				setConfirm(task);
			};
			const addFromTop = () => {
				const text = draft.trim();
				if (text === "") return;
				const box = { value: null };
				mutate((root) => {
					box.value = addTask(root, text);
				});
				setDraft("");
				if (box.value) focusTaskInput(box.value.id);
			};
			/** 粘贴 markdown checklist 文本时批量导入为任务。 */
			const onPaste = (e) => {
				const text = e.clipboardData.getData("text/plain");
				if (!/^\s*[-*+]\s/.test(text)) return;
				const tasks = parseChecklistMarkdown(text);
				if (tasks.length === 0) return;
				e.preventDefault();
				const box = { value: null };
				mutate((root) => {
					for (const task of tasks) {
						root.push(task);
						box.value ??= task.id;
					}
				});
				if (box.value) focusTaskInput(box.value);
			};
			const handleDragOver = (e, id) => {
				if (!dragId) return;
				e.preventDefault();
				e.stopPropagation();
				e.dataTransfer.dropEffect = "move";
				const rect = e.currentTarget.getBoundingClientRect();
				const placement = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
				setDrop((current) => current?.id === id && current.placement === placement ? current : {
					id,
					placement
				});
			};
			const handleDrop = (e, id) => {
				if (!dragId) return;
				e.preventDefault();
				e.stopPropagation();
				const rect = e.currentTarget.getBoundingClientRect();
				const placement = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
				mutate((root) => moveTask(root, dragId, id, placement));
				setDragId(null);
				setDrop(null);
			};
			const rowProps = {
				mutate,
				onFocusTop: () => topRef.current?.focus(),
				dragId,
				dropPlacementOf: (id) => drop?.id === id ? drop.placement : null,
				onDragStartTask: (id) => setDragId(id),
				onDragEndTask: () => {
					setDragId(null);
					setDrop(null);
				},
				onDragOverRow: handleDragOver,
				onDropRow: handleDrop,
				onRequestDelete: requestDelete
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "tp-check-add",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						ref: topRef,
						className: "tp-check-input",
						value: draft,
						placeholder: placeholder ?? "输入任务，回车添加…",
						onChange: (e) => setDraft(e.target.value),
						onKeyDown: (e) => {
							if (e.key === "Enter" && !e.nativeEvent.isComposing) {
								e.preventDefault();
								addFromTop();
							}
							if (e.key === "Escape") {
								e.stopPropagation();
								topRef.current?.blur();
							}
						},
						onPaste
					})
				}),
				list.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "tp-check-empty",
					children: "还没有任务，从上方输入框添加（支持粘贴 markdown 清单）"
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "tp-check-list",
					children: list.map((task, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskRow, {
						...rowProps,
						task,
						prevId: index > 0 ? list[index - 1].id : null,
						parentId: null
					}, task.id))
				}),
				confirm ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ConfirmDialog, {
					title: "删除任务",
					message: `将删除「${confirm.text.trim() || "（空任务）"}」及其 ${taskStats(confirm.children).total} 个子任务。`,
					onCancel: () => setConfirm(null),
					onConfirm: () => {
						mutate((root) => removeTask(root, confirm.id));
						setConfirm(null);
					}
				}) : null
			] });
		}
		//#endregion
		//#region src/client/ui/ChecklistBoard.tsx
		/**
		* 日任务与周任务 checklist 板块。
		* 日任务按日期独立存储、周任务按周（周一日期）独立存储，均可前后翻看；
		* 翻到非当前日期/周时提供「顺延」按钮，把未完成任务搬到今天/本周。
		*/
		function boardInfo(data, kind) {
			if (kind === "daily") {
				const key = panelStore.getSnapshot().dailyDate;
				return {
					key,
					list: data.daily[key] ?? [],
					isCurrent: key === todayKey(),
					title: formatDayLabel(key),
					currentLabel: "今天"
				};
			}
			const key = panelStore.getSnapshot().weeklyWeek;
			return {
				key,
				list: data.weekly[key] ?? [],
				isCurrent: key === currentWeekKey(),
				title: formatWeekLabel(key),
				currentLabel: "本周"
			};
		}
		function shift(state, kind, delta) {
			if (kind === "daily") state.dailyDate = addDays(state.dailyDate, delta);
			else state.weeklyWeek = addWeeks(state.weeklyWeek, delta);
		}
		function resetToCurrent(state, kind) {
			if (kind === "daily") state.dailyDate = todayKey();
			else state.weeklyWeek = currentWeekKey();
		}
		/** 「完成记录」只读列表：嵌在日任务板块内，不新增板块、不写数据。 */
		function DoneGroup({ title, entries }) {
			if (entries.length === 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "tp-projdone",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-projdone-head",
					children: [
						title,
						" ",
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "tp-check-count",
							children: entries.length
						})
					]
				}), entries.map((entry) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-projdone-row",
					style: { paddingLeft: entry.depth * 14 },
					title: `${entry.badge} · ${entry.text}`,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "tp-projdone-check",
							children: "✓"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "tp-projdone-text",
							children: entry.text
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "tp-projdone-project",
							children: entry.badge
						})
					]
				}, entry.taskId))]
			});
		}
		/** 某日完成的周任务 + 项目任务（只读，按日任务板当前浏览日期筛选）。 */
		function DoneOnDate({ data, dateKey }) {
			const weekly = weeklyDoneOn(data.weekly, dateKey).map((e) => ({
				taskId: e.taskId,
				text: e.text,
				depth: e.depth,
				badge: "周任务"
			}));
			const projects = projectDoneOn(data.projects, dateKey).map((e) => ({
				taskId: e.taskId,
				text: e.text,
				depth: e.depth,
				badge: e.projectName
			}));
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DoneGroup, {
				title: "周任务完成",
				entries: weekly
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DoneGroup, {
				title: "项目完成",
				entries: projects
			})] });
		}
		function ChecklistBoard({ kind }) {
			usePanelState();
			const data = dataStore.getSnapshot().data;
			const { key, list, isCurrent, title, currentLabel } = boardInfo(data, kind);
			const stats = (0, react.useMemo)(() => taskStats(list), [list]);
			const mutate = (fn) => {
				mutateData((d) => {
					fn(kind === "daily" ? d.daily[key] ??= [] : d.weekly[key] ??= []);
				});
			};
			const roll = () => {
				mutateData((d) => {
					const source = kind === "daily" ? d.daily[key] ??= [] : d.weekly[key] ??= [];
					const target = kind === "daily" ? d.daily[todayKey()] ??= [] : d.weekly[currentWeekKey()] ??= [];
					if (d.settings.rollCopy) copyUnfinished(source, target);
					else moveUnfinished(source, target);
				});
			};
			const progress = stats.total === 0 ? 0 : Math.round(stats.done / stats.total * 100);
			const unfinished = stats.total - stats.done;
			const isFuture = kind === "daily" ? key > todayKey() : key > currentWeekKey();
			const showRoll = !isCurrent && unfinished > 0 && (!isFuture || data.settings.rollFuture);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-check-head",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "tp-check-title",
						children: title
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "tp-check-count",
						children: [
							stats.done,
							"/",
							stats.total
						]
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-check-nav",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "tp-icon-btn",
							title: kind === "daily" ? "前一天" : "上一周",
							onClick: () => panelStore.update((s) => shift(s, kind, -1)),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronLeftIcon, {})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "tp-icon-btn",
							title: kind === "daily" ? "后一天" : "下一周",
							onClick: () => panelStore.update((s) => shift(s, kind, 1)),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronRightIcon, {})
						}),
						!isCurrent ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "tp-btn",
							title: `回到${currentLabel}`,
							onClick: () => panelStore.update((s) => resetToCurrent(s, kind)),
							children: currentLabel
						}) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "tp-check-progress",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "tp-check-bar",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "tp-check-bar-fill",
									style: { width: `${progress}%` }
								})
							})
						})
					]
				}),
				showRoll ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: { marginBottom: 10 },
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: "tp-btn",
						"data-primary": true,
						onClick: roll,
						children: [
							data.settings.rollCopy ? "复制" : "顺延",
							" ",
							unfinished,
							" 个未完成任务到",
							currentLabel
						]
					})
				}) : null,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Checklist, {
					list,
					mutate,
					placeholder: kind === "daily" ? "添加当天任务…" : "添加本周任务…"
				}),
				kind === "daily" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DoneOnDate, {
					data,
					dateKey: key
				}) : null
			] });
		}
		//#endregion
		//#region src/client/ui/ProjectsBoard.tsx
		/**
		* 项目板块：每个项目一张独立卡片，卡片宽度与日/周任务板块一致
		* （由父级通过 --tp-narrow 提供），自动换行排布；末尾是新建项目卡。
		* 卡片头部手柄支持拖拽排序；「更多」⋮ 菜单收纳归档/颜色/删除；
		* 颜色选择后卡片背景淡染（color-mix 12%）。归档项目从标题栏
		* 「已归档」按钮弹出浮窗一键恢复。
		*/
		function ProjectCard(props) {
			const { project } = props;
			const [renaming, setRenaming] = (0, react.useState)(false);
			const [draft, setDraft] = (0, react.useState)(project.name);
			const [confirmDelete, setConfirmDelete] = (0, react.useState)(false);
			const [menuOpen, setMenuOpen] = (0, react.useState)(false);
			const [paletteOpen, setPaletteOpen] = (0, react.useState)(false);
			const mutate = (fn) => {
				mutateData((d) => {
					const current = d.projects.find((p) => p.id === project.id);
					if (current) fn(current.tasks);
				});
			};
			const commitRename = () => {
				const name = draft.trim();
				setRenaming(false);
				if (name === "") return;
				mutateData((d) => {
					const p = d.projects.find((x) => x.id === project.id);
					if (p) p.name = name;
				});
			};
			const onRenameKey = (e) => {
				if (e.key === "Enter") commitRename();
				if (e.key === "Escape") {
					e.stopPropagation();
					setDraft(project.name);
					setRenaming(false);
				}
			};
			const deleteProject = () => {
				mutateData((d) => {
					d.projects = d.projects.filter((p) => p.id !== project.id);
				});
				setConfirmDelete(false);
				setMenuOpen(false);
			};
			const archiveProject = () => {
				mutateData((d) => {
					const p = d.projects.find((x) => x.id === project.id);
					if (p) p.archived = true;
				});
				setMenuOpen(false);
			};
			const setColor = (color) => {
				mutateData((d) => {
					const p = d.projects.find((x) => x.id === project.id);
					if (p) p.color = p.color === color ? "" : color;
				});
				setMenuOpen(false);
				setPaletteOpen(false);
			};
			const stats = taskStats(project.tasks);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "tp-proj-card",
				"data-project-id": project.id,
				"data-proj-card": project.id,
				"data-drop": props.dropPlacement ?? void 0,
				style: project.color ? { background: `color-mix(in srgb, ${project.color} 12%, transparent)` } : void 0,
				onDragOver: (e) => props.onDragOverCard(e, project.id),
				onDrop: (e) => props.onDropCard(e, project.id),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "tp-proj-head",
						children: [
							renaming ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: "tp-check-edit",
								value: draft,
								autoFocus: true,
								onChange: (e) => setDraft(e.target.value),
								onKeyDown: onRenameKey,
								onBlur: commitRename
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "tp-proj-title",
								title: "双击重命名",
								onDoubleClick: () => {
									setDraft(project.name);
									setRenaming(true);
								},
								children: project.name
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "tp-proj-count",
								children: [
									stats.done,
									"/",
									stats.total
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "tp-proj-actions",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "tp-drag-handle",
									draggable: true,
									title: "拖拽排序",
									onDragStart: (e) => {
										e.dataTransfer.setData("text/plain", project.id);
										e.dataTransfer.effectAllowed = "move";
										props.onDragStartProject(project.id);
									},
									onDragEnd: () => props.onDragEndProject(),
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GripIcon, {})
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "tp-proj-menu-wrap",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-check-btn tp-proj-more",
										"data-open": menuOpen || void 0,
										title: "更多",
										onClick: (e) => {
											e.stopPropagation();
											setMenuOpen((open) => !open);
											setPaletteOpen(false);
										},
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MoreIcon, {})
									}), menuOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "tp-menu-backdrop",
										onClick: () => setMenuOpen(false)
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "tp-proj-menu",
										role: "menu",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												className: "tp-menu-item",
												onClick: archiveProject,
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArchiveIcon, {}), " 归档"]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: "tp-menu-item tp-menu-color",
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
													type: "button",
													className: "tp-menu-item-btn",
													"data-open": paletteOpen || void 0,
													onClick: () => setPaletteOpen((open) => !open),
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: "tp-color-dot",
														style: { background: project.color || "transparent" }
													}), "颜色"]
												}), paletteOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: "tp-menu-palette",
													children: TAG_COLORS.map((color) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
														type: "button",
														className: "tp-tagedit-swatch",
														"data-active": project.color === color || void 0,
														style: { background: color },
														title: color,
														onClick: () => setColor(color)
													}, color))
												}) : null]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												className: "tp-menu-item",
												"data-active": project.hideDone || void 0,
												onClick: () => {
													mutateData((d) => {
														const p = d.projects.find((x) => x.id === project.id);
														if (p) p.hideDone = !p.hideDone;
													});
													setMenuOpen(false);
												},
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "tp-menu-item-mark",
													children: project.hideDone ? "✓" : ""
												}), " 隐藏已完成任务"]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												className: "tp-menu-item",
												"data-danger": true,
												onClick: () => setConfirmDelete(true),
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(TrashIcon, {}), " 删除"]
											})
										]
									})] }) : null]
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Checklist, {
						list: project.hideDone ? filterUnfinishedTree(project.tasks) : project.tasks,
						mutate,
						placeholder: `添加「${project.name}」的任务…`
					}),
					confirmDelete ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ConfirmDialog, {
						title: "删除项目",
						message: `将删除项目「${project.name}」及其全部 ${stats.total} 个任务。`,
						onCancel: () => setConfirmDelete(false),
						onConfirm: deleteProject
					}) : null
				]
			});
		}
		/** 瀑布流列间距。 */
		const GAP = 16;
		/** 「新建项目」卡片在分配流里的伪 id。 */
		const NEW_CARD = "__new__";
		function ProjectsBoard() {
			const data = dataStore.getSnapshot().data;
			const [newName, setNewName] = (0, react.useState)("");
			const [dragId, setDragId] = (0, react.useState)(null);
			const [drop, setDrop] = (0, react.useState)(null);
			const [archiveOpen, setArchiveOpen] = (0, react.useState)(false);
			const activeProjects = data.projects.filter((p) => !p.archived);
			const archivedProjects = data.projects.filter((p) => p.archived);
			const [cols, setCols] = (0, react.useState)([]);
			const addProject = () => {
				const name = newName.trim();
				if (name === "") return;
				mutateData((d) => {
					d.projects.push({
						id: newId(),
						name,
						tasks: [],
						archived: false,
						color: "",
						hideDone: false
					});
				});
				setNewName("");
			};
			const handleDragOver = (e, id) => {
				if (!dragId) return;
				e.preventDefault();
				e.dataTransfer.dropEffect = "move";
				const rect = e.currentTarget.getBoundingClientRect();
				const placement = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
				setDrop((current) => current?.id === id && current.placement === placement ? current : {
					id,
					placement
				});
			};
			const handleDrop = (e, id) => {
				if (!dragId) return;
				e.preventDefault();
				const rect = e.currentTarget.getBoundingClientRect();
				const placement = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
				mutateData((d) => {
					moveProject(d.projects, dragId, id, placement);
				});
				setDragId(null);
				setDrop(null);
			};
			const restoreProject = (id) => {
				mutateData((d) => {
					const p = d.projects.find((x) => x.id === id);
					if (p) p.archived = false;
				});
			};
			const rootRef = (0, react.useRef)(null);
			const heightsRef = (0, react.useRef)(/* @__PURE__ */ new Map());
			const settledRef = (0, react.useRef)("");
			const [colCount, setColCount] = (0, react.useState)(1);
			const [settle, setSettle] = (0, react.useState)(0);
			const orderedIds = [...activeProjects.map((p) => p.id), NEW_CARD];
			const layoutKey = `${orderedIds.join("|")}#${colCount}`;
			(0, react.useLayoutEffect)(() => {
				const el = rootRef.current;
				if (!el) return void 0;
				const update = () => {
					const width = el.clientWidth;
					const raw = getComputedStyle(el).getPropertyValue("--tp-narrow").trim();
					const cardWidth = Number.parseFloat(raw) || 280;
					setColCount(Math.max(1, Math.floor((width + GAP) / (cardWidth + GAP))));
				};
				update();
				const observer = new ResizeObserver(update);
				observer.observe(el);
				return () => observer.disconnect();
			}, []);
			(0, react.useLayoutEffect)(() => {
				const heights = new Array(colCount).fill(0);
				const cols = Array.from({ length: colCount }, () => []);
				for (const id of orderedIds) {
					let best = 0;
					for (let i = 1; i < colCount; i++) if (heights[i] < heights[best] - .5) best = i;
					cols[best].push(id);
					heights[best] += (heightsRef.current.get(id) ?? 160) + GAP;
				}
				setCols(cols);
			}, [layoutKey, settle]);
			(0, react.useLayoutEffect)(() => {
				const el = rootRef.current;
				if (!el) return;
				for (const node of el.querySelectorAll("[data-proj-card]")) {
					const id = node.dataset.projCard;
					if (id) heightsRef.current.set(id, node.getBoundingClientRect().height);
				}
				if (settledRef.current !== layoutKey) {
					settledRef.current = layoutKey;
					setSettle((n) => n + 1);
				}
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-section-row",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "tp-section-title",
						children: "项目"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "tp-archive-wrap",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "tp-btn tp-archive-btn",
							"data-open": archiveOpen || void 0,
							title: "查看已归档项目",
							onClick: () => setArchiveOpen((open) => !open),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArchiveIcon, {}),
								" 已归档",
								archivedProjects.length > 0 ? ` (${archivedProjects.length})` : ""
							]
						}), archiveOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "tp-archive-backdrop",
							onClick: () => setArchiveOpen(false)
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "tp-archive-pop",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "tp-archive-pop-title",
								children: "已归档项目（点击标题恢复）"
							}), archivedProjects.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "tp-archive-pop-empty",
								children: "暂无归档项目"
							}) : archivedProjects.map((p) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "tp-archive-item",
								"data-archived-id": p.id,
								title: `恢复「${p.name}」`,
								onClick: () => restoreProject(p.id),
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "tp-archive-color-dot",
										style: p.color ? { background: p.color } : void 0
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "tp-archive-item-name",
										children: p.name
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "tp-proj-count",
										children: [taskStats(p.tasks).total, " 任务"]
									})
								]
							}, p.id))]
						})] }) : null]
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "tp-proj-grid",
					ref: rootRef,
					children: cols.map((colIds, columnIndex) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "tp-proj-col",
						children: colIds.map((id) => {
							if (id === NEW_CARD) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "tp-proj-card tp-proj-new",
								"data-proj-card": NEW_CARD,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "tp-proj-head",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "tp-proj-title",
										children: "新建项目"
									})
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "tp-check-add",
									style: { marginBottom: 0 },
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: "tp-check-input tp-proj-new-input",
										value: newName,
										placeholder: "项目名称…",
										onChange: (e) => setNewName(e.target.value),
										onKeyDown: (e) => {
											if (e.key === "Enter" && !e.nativeEvent.isComposing) addProject();
										}
									})
								})]
							}, NEW_CARD);
							const project = activeProjects.find((p) => p.id === id);
							if (!project) return null;
							return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectCard, {
								project,
								dragId,
								dropPlacement: drop?.id === project.id ? drop.placement : null,
								onDragStartProject: (pid) => setDragId(pid),
								onDragEndProject: () => {
									setDragId(null);
									setDrop(null);
								},
								onDragOverCard: handleDragOver,
								onDropCard: handleDrop
							}, id);
						})
					}, columnIndex))
				}),
				activeProjects.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "tp-check-empty",
					children: "还没有项目，从上方新建一个吧"
				}) : null
			] });
		}
		//#endregion
		//#region src/client/ui/Panel.tsx
		/**
		* 面板主体：单页布局，所有板块同时显示；挂载在 shell.overlay 槽位，
		* 未打开时渲染 null。
		*
		* 布局：
		* - 面板从侧边栏右缘开始铺满主区域（侧边栏保持可见可点）。侧边栏列是
		*   shell 框架的第一个子元素，宽度动态（264–420px，折叠 56px），用
		*   ResizeObserver 跟随；测量失败时回退全屏（left=0）。
		* - 上半区三列网格：月历（2fr）+ 日任务（1fr）+ 周任务（1fr）。
		* - 下半区项目：每项目一张卡，宽度 = 日任务板的实测宽度（ResizeObserver
		*   测量后通过 --tp-narrow 传给项目网格），自动换行。
		*/
		function exportData() {
			const data = dataStore.getSnapshot().data;
			const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
			const url = URL.createObjectURL(blob);
			const anchor = document.createElement("a");
			anchor.href = url;
			anchor.download = `task-planner-${todayKey()}.json`;
			anchor.click();
			URL.revokeObjectURL(url);
		}
		/** 导出为 markdown 文件（各板块 checklist 用 - [ ] 语法）。 */
		function exportMarkdown() {
			const data = dataStore.getSnapshot().data;
			const lines = ["# 日程与任务", ""];
			if (data.tags.length > 0) {
				lines.push("## 日历标签", "");
				for (const tag of [...data.tags].sort((a, b) => a.date.localeCompare(b.date))) lines.push(`- ${tag.date} ${tag.text}`);
				lines.push("");
			}
			const daily = Object.entries(data.daily).filter(([, list]) => list.length > 0).sort((a, b) => a[0].localeCompare(b[0]));
			for (const [date, list] of daily) lines.push(`## 日任务 ${date}`, "", ...serializeTasksMarkdown(list), "");
			const weekly = Object.entries(data.weekly).filter(([, list]) => list.length > 0).sort((a, b) => a[0].localeCompare(b[0]));
			for (const [week, list] of weekly) lines.push(`## 周任务（周一起） ${week}`, "", ...serializeTasksMarkdown(list), "");
			for (const project of data.projects) lines.push(`## 项目：${project.name}${project.archived ? "（已归档）" : ""}`, "", ...serializeTasksMarkdown(project.tasks), "");
			const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
			const url = URL.createObjectURL(blob);
			const anchor = document.createElement("a");
			anchor.href = url;
			anchor.download = `task-planner-${todayKey()}.md`;
			anchor.click();
			URL.revokeObjectURL(url);
		}
		async function importData(file, onError) {
			try {
				const data = normalizeData(JSON.parse(await file.text()));
				if (data === null) throw new Error("文件不是有效的任务数据备份");
				dataStore.set({
					status: "ready",
					data,
					rev: 0,
					dirty: true,
					saveError: null
				});
				saveNow();
			} catch (error) {
				onError(error instanceof Error ? error.message : String(error));
			}
		}
		function TaskPlannerPanel() {
			const panel = usePanelState();
			const dataState = useDataState();
			const fileInput = (0, react.useRef)(null);
			const dailyRef = (0, react.useRef)(null);
			const calRef = (0, react.useRef)(null);
			const [calHeight, setCalHeight] = (0, react.useState)(0);
			const [left, setLeft] = (0, react.useState)(() => {
				if (isDrawerMode()) return 0;
				const width = sidebarWidth();
				return width > 0 ? width : 264;
			});
			const [narrowPx, setNarrowPx] = (0, react.useState)(280);
			(0, react.useEffect)(() => {
				if (!panel.open) return void 0;
				const input = fileInput.current;
				if (input === null) return void 0;
				const onFileChange = () => {
					const file = input.files?.[0];
					input.value = "";
					if (file) importData(file, (message) => {
						dataStore.update((s) => {
							s.saveError = `导入失败：${message}`;
						});
					});
				};
				input.addEventListener("change", onFileChange);
				return () => input.removeEventListener("change", onFileChange);
			}, [panel.open]);
			(0, react.useEffect)(() => {
				if (!panel.open) return;
				runAutoRoll();
				const onKey = (e) => {
					if (e.key === "Escape") panelStore.update((s) => {
						s.open = false;
					});
				};
				document.addEventListener("keydown", onKey);
				return () => document.removeEventListener("keydown", onKey);
			}, [panel.open]);
			(0, react.useEffect)(() => {
				if (!panel.open) return;
				const update = () => {
					if (isDrawerMode()) {
						setLeft(0);
						return;
					}
					const width = sidebarWidth();
					if (width > 0) setLeft(width);
					else setLeft(264);
				};
				update();
				const sidebarCol = sidebarColumn();
				const observer = sidebarCol !== null ? new ResizeObserver(update) : null;
				if (observer !== null && sidebarCol !== null) observer.observe(sidebarCol);
				window.addEventListener("resize", update);
				return () => {
					observer?.disconnect();
					window.removeEventListener("resize", update);
				};
			}, [panel.open]);
			(0, react.useEffect)(() => {
				if (!panel.open) return;
				const cal = calRef.current;
				if (!cal) return;
				const target = cal.firstElementChild ?? cal;
				const update = () => setCalHeight(Math.round(target.getBoundingClientRect().height));
				update();
				const observer = new ResizeObserver(update);
				observer.observe(target);
				return () => observer.disconnect();
			}, [panel.open]);
			(0, react.useEffect)(() => {
				if (!panel.open) return;
				const board = dailyRef.current;
				if (!board) return;
				const update = () => {
					const width = Math.round(board.getBoundingClientRect().width);
					if (width > 40) setNarrowPx(width);
				};
				update();
				const observer = new ResizeObserver(update);
				observer.observe(board);
				return () => observer.disconnect();
			}, [panel.open]);
			if (!panel.open) return null;
			const close = () => {
				panelStore.update((s) => {
					s.open = false;
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "tp-overlay",
				style: { left },
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "tp-panel",
					role: "dialog",
					"aria-label": "日程与任务",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
							className: "tp-head",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "tp-head-title",
								children: "日程与任务"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "tp-head-actions",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-icon-btn",
										title: "导出 Markdown",
										onClick: exportMarkdown,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DocIcon, {})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-icon-btn",
										title: "导出 JSON 备份",
										onClick: exportData,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DownloadIcon, {})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-icon-btn",
										title: "导入 JSON 备份",
										onClick: () => fileInput.current?.click(),
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UploadIcon, {})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "tp-icon-btn",
										title: "关闭",
										onClick: close,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseIcon, {})
									})
								]
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "tp-body",
							children: dataState.status === "loading" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "tp-center",
								children: "正在读取任务数据…"
							}) : dataState.status === "error" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "tp-center",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: dataState.saveError ?? "任务数据加载失败" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "tp-btn",
									onClick: retryLoad,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RefreshIcon, {}), " 重试"]
								})]
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "tp-board-top",
								style: calHeight > 0 ? { "--tp-top-h": `${calHeight}px` } : void 0,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
										ref: calRef,
										className: "tp-board-cal",
										"aria-label": "月历",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CalendarBoard, {})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
										ref: dailyRef,
										className: "tp-board-narrow",
										"data-board": "daily",
										"aria-label": "日任务",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChecklistBoard, { kind: "daily" })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
										className: "tp-board-narrow",
										"data-board": "weekly",
										"aria-label": "周任务",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChecklistBoard, { kind: "weekly" })
									})
								]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
								className: "tp-board-projects",
								style: { "--tp-narrow": `${narrowPx}px` },
								"aria-label": "项目",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectsBoard, {})
							})] })
						}),
						dataState.status === "ready" && dataState.saveError ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("footer", {
							className: "tp-status",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: dataState.saveError }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: saveNow,
								children: "重试保存"
							})]
						}) : null
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					ref: fileInput,
					type: "file",
					accept: "application/json,.json",
					"data-tp-import": "",
					style: { display: "none" }
				})]
			});
		}
		//#endregion
		//#region src/client/ui/PlannerSettings.tsx
		function ToggleRow({ label, description, checked, onChange }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				className: "tp-setting-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "tp-setting-text",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "tp-setting-label",
						children: label
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "tp-setting-desc",
						children: description
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					type: "checkbox",
					className: "tp-setting-switch",
					checked,
					onChange: (e) => onChange(e.target.checked)
				})]
			});
		}
		function PlannerSettingsSection() {
			const settings = useDataState().data.settings;
			const set = (patch) => updateSettings(patch);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "tp-settings",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "tp-settings-group",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "tp-settings-group-title",
								children: "顺延"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ToggleRow, {
								label: "顺延时复制",
								description: "顺延任务时保留原日期/原周的任务（默认是移走）。",
								checked: settings.rollCopy,
								onChange: (v) => set({ rollCopy: v })
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ToggleRow, {
								label: "自动顺延",
								description: "每天首次打开时，把上一日/上一周未完成的任务自动顺延到今天/本周。",
								checked: settings.autoRoll,
								onChange: (v) => set({ autoRoll: v })
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ToggleRow, {
								label: "未来顺延",
								description: "允许把未来日期（如明天）的任务顺延到今天/本周。",
								checked: settings.rollFuture,
								onChange: (v) => set({ rollFuture: v })
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "tp-settings-group",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "tp-settings-group-title",
							children: "月历"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ToggleRow, {
							label: "仅显示当日待办",
							description: "开启后，非当日的日期即使有未完成任务，也不在月历上显示待办圆点。",
							checked: settings.pendingTodayOnly,
							onChange: (v) => set({ pendingTodayOnly: v })
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "tp-settings-note",
						children: "设置随任务数据一起保存在本插件的存储文件中，修改即时生效。"
					})
				]
			});
		}
		//#endregion
		//#region src/client/ui/SidebarCalendar.tsx
		/**
		* 侧边栏月历缩略图（方案 A）：
		* - 展开（wide）：带月份标题与日期数字的迷你月历，日期格显示标签色点；
		* - 折叠窄轨：纯色点日历（不显示数字）。
		* 42 格全部为真实日期（前后月填满），月外格与月内格同样显示日期与颜色；
		* 点击日期格 = 打开面板并跳转到该日期所在月/日/周；点击标题/空白 = 开关面板。
		*/
		function SidebarCalendar({ wide }) {
			const panel = (0, react.useSyncExternalStore)(panelStore.subscribe, panelStore.getSnapshot);
			const data = (0, react.useSyncExternalStore)(dataStore.subscribe, dataStore.getSnapshot).data;
			const month = panel.calendarMonth;
			const grid = (0, react.useMemo)(() => monthGrid(month), [month]);
			const tagsByDate = (0, react.useMemo)(() => groupTagsByDate(data.tags), [data.tags]);
			const today = todayKey();
			const toggle = () => {
				panelStore.update((s) => {
					s.open = !s.open;
				});
			};
			const jump = (date) => {
				panelStore.update((s) => {
					s.open = true;
					s.calendarMonth = date.slice(0, 7);
					s.dailyDate = date;
					s.weeklyWeek = weekStart(date);
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "tp-mini-cal",
				"data-wide": wide || void 0,
				"data-active": panel.open || void 0,
				role: "button",
				tabIndex: 0,
				title: panel.open ? "关闭日程与任务面板" : "日程与任务",
				"aria-pressed": panel.open,
				onClick: toggle,
				onKeyDown: (e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault();
						toggle();
					}
				},
				children: wide ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "tp-mini-head",
						children: formatMonthLabel(month)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "tp-mini-week",
						children: [
							"一",
							"二",
							"三",
							"四",
							"五",
							"六",
							"日"
						].map((w) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: w }, w))
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "tp-mini-grid",
						children: grid.map((dateKey) => {
							const tags = tagsByDate.get(dateKey) ?? [];
							return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "tp-mini-cell",
								"data-date": dateKey,
								"data-other": !inMonth(dateKey, month) || void 0,
								"data-today": dateKey === today || void 0,
								"data-selected": dateKey === panel.dailyDate || void 0,
								title: tags.length > 0 ? `${dateKey}：${tags.map((t) => t.text).join("、")}` : dateKey,
								onClick: (e) => {
									e.stopPropagation();
									jump(dateKey);
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "tp-mini-num",
									children: Number.parseInt(dateKey.slice(8), 10)
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "tp-mini-dots",
									children: [tags.slice(0, 2).map((tag) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "tp-mini-dot",
										style: { background: tag.color }
									}, tag.id)), tags.length > 2 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "tp-mini-more",
										children: ["+", tags.length - 2]
									}) : null]
								})]
							}, dateKey);
						})
					})
				] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "tp-mini-rail-grid",
					"aria-label": "月历缩略图",
					children: grid.map((dateKey) => {
						const tags = tagsByDate.get(dateKey) ?? [];
						return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "tp-mini-rail-cell",
							"data-date": dateKey,
							"data-other": !inMonth(dateKey, month) || void 0,
							"data-today": dateKey === today || void 0,
							"data-selected": dateKey === panel.dailyDate || void 0,
							style: tags[0] ? { background: tags[0].color } : void 0,
							title: tags.length > 0 ? `${dateKey}：${tags.map((t) => t.text).join("、")}` : dateKey,
							onClick: (e) => {
								e.stopPropagation();
								jump(dateKey);
							}
						}, dateKey);
					})
				})
			});
		}
		//#endregion
		//#region src/client/index.tsx
		const name = "dsh-task-planner";
		const inject = ["slots"];
		function apply(ctx) {
			const slots = ctx.get("slots");
			ctx.effect(() => installStyles(), "dsh-task-planner: stylesheet");
			ctx.effect(() => {
				const onBeforeUnload = () => {
					const snapshot = dataStore.getSnapshot();
					if (snapshot.status === "ready" && snapshot.dirty) fetch("/api/taskplanner/state", {
						method: "PUT",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(snapshot.data),
						keepalive: true
					});
				};
				window.addEventListener("beforeunload", onBeforeUnload);
				return () => window.removeEventListener("beforeunload", onBeforeUnload);
			}, "dsh-task-planner: unload flush");
			slots.inject("sidebar.footer.action", () => slots.register({
				name: "sidebar.footer.action",
				id: "task-planner-toggle",
				order: 60
			}, SidebarCalendar));
			slots.inject("shell.overlay", () => slots.register({
				name: "shell.overlay",
				id: "task-planner-panel",
				order: 60
			}, TaskPlannerPanel));
			slots.inject("settings.section", () => slots.register({
				name: "settings.section",
				id: "task-planner",
				order: 10,
				label: "日程与任务"
			}, PlannerSettingsSection));
			ctx.effect(() => {
				const timer = setInterval(() => {
					runAutoRoll();
				}, 6e4);
				return () => clearInterval(timer);
			}, "dsh-task-planner: auto-roll ticker");
			loadData();
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});
