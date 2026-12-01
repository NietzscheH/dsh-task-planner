import z from "@deepseek-ai/schemastery";
import "@deepseek-ai/cordis";
import { ZodError, z as z$1 } from "zod";
//#region node_modules/.pnpm/@deepseek-ai+dsh-storage@0.2.2-rc.3_@deepseek-ai+cordis@4.0.2/node_modules/@deepseek-ai/dsh-storage/lib/index.js
/**
* Backend-facing vocabulary of the storage hub: a backend owns one medium
* (a file-tree root, a database file) and exposes operation groups over it.
* This module defines the normative contract text for backend implementers; the shared
* conformance suite in `tests/contract.ts` checks every rule.
* @module @deepseek-ai/dsh-storage/src/backend
*/
/** Allowed format for unit and table names: safe as a file name and as a SQL identifier segment without escaping. */
const UNIT_NAME_RE = /^[a-z][a-z0-9_]*$/;
//#endregion
//#region node_modules/.pnpm/@deepseek-ai+dsh-storage-domain@0.2.2-rc.3_@deepseek-ai+cordis@4.0.2_@deepseek-ai+dsh-s_5962f90f062864733ce8cc67f54cf780/node_modules/@deepseek-ai/dsh-storage-domain/lib/index.js
/**
* Domain declaration vocabulary. A spec object is the single source of a
* domain's identity, layout, and record schemas: the owning package defines
* it once with {@link defineDomain} and both the type surface and the runtime
* (validation, descriptor projection) derive from it. Record schemas are zod
* (`z.infer` keeps types un-duplicated and the same schemas later project to
* RPC wire schemas); plugin `Config` stays schemastery.
* @module @deepseek-ai/dsh-storage-domain/src/spec
*/
/**
* Declare one table.
* @param schema - zod schema validating every stored record of this table.
* @returns the table declaration, key-typed by `K`.
*/
function domainTable(schema) {
	return { valueSchema: schema };
}
/**
* Identity helper that pins a spec's literal types and validates its fields.
* Misconfiguration fails loud at the owning package's module load, before any
* medium is touched: a domain or table name outside `UNIT_NAME_RE`, a version
* that is not a non-negative integer, or a global schema that accepts `null`
* all throw. The `null` rejection guards round-tripping: backends store the
* global as opaque JSON with `null` as the "never written" sentinel, so a
* nullable global would be indistinguishable from an absent one on reopen
* (a stored `null` silently reverts to `initial`).
* @param spec - The domain declaration.
* @returns the same spec, narrowed to its literal type.
*/
function defineDomain(spec) {
	if (!UNIT_NAME_RE.test(spec.name)) throw new Error(`domain name '${spec.name}' must match ${UNIT_NAME_RE}`);
	if (!Number.isInteger(spec.version) || spec.version < 0) throw new Error(`domain '${spec.name}' version must be a non-negative integer, got ${spec.version}`);
	for (const compat of spec.compatibleVersions ?? []) if (!Number.isInteger(compat) || compat < 0 || compat >= spec.version) throw new Error(`domain '${spec.name}' compatibleVersions entries must be non-negative integers below version ${spec.version}, got ${compat}`);
	if (spec.layout !== void 0) {
		const layout = spec.layout;
		if (layout !== "single" && layout !== "per-record") throw new Error(`domain '${spec.name}' layout must be 'single' or 'per-record', got ${layout}`);
	}
	if (spec.invalidRecords !== void 0) {
		const policy = spec.invalidRecords;
		if (policy !== "backup-and-skip") throw new Error(`domain '${spec.name}' invalidRecords must be 'backup-and-skip' when present, got ${policy}`);
	}
	for (const table of Object.keys(spec.tables)) if (!UNIT_NAME_RE.test(table)) throw new Error(`domain '${spec.name}' table name '${table}' must match ${UNIT_NAME_RE}`);
	if (spec.global !== void 0 && spec.global.schema.safeParse(null).success) throw new Error(`domain '${spec.name}' global schema must not accept null: null is the medium's "never written" sentinel, so a stored null could not round-trip`);
	return spec;
}
z.object({
	backend: z.string().required(),
	routes: z.dict(z.string()).default({})
});
//#endregion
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
//#endregion
//#region src/schema.ts
/**
* host 侧持久化 schema（zod）。
* 与 dsh-storage-domain 约定一致：record schema 是 zod；
* node 半边构建时 zod 保持 external，与 profile 内实例共享。
*/
const dateKeySchema = z$1.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const monthKeySchema = z$1.string().regex(/^\d{4}-\d{2}$/);
const taskSchema = z$1.lazy(() => z$1.object({
	id: z$1.string(),
	text: z$1.string(),
	done: z$1.boolean(),
	doneAt: z$1.string().default(""),
	children: z$1.array(taskSchema)
}));
const tagSchema = z$1.object({
	id: z$1.string(),
	date: dateKeySchema,
	text: z$1.string(),
	color: z$1.string()
});
const tagPresetSchema = z$1.object({
	id: z$1.string(),
	text: z$1.string(),
	color: z$1.string()
});
const projectSchema = z$1.object({
	id: z$1.string(),
	name: z$1.string(),
	tasks: z$1.array(taskSchema),
	archived: z$1.boolean().default(false),
	color: z$1.string().default(""),
	hideDone: z$1.boolean().default(false)
});
const settingsSchema = z$1.object({
	rollCopy: z$1.boolean().default(false),
	autoRoll: z$1.boolean().default(false),
	rollFuture: z$1.boolean().default(true),
	pendingTodayOnly: z$1.boolean().default(false),
	autoRollDate: z$1.string().default("")
});
const taskPlannerDataSchema = z$1.object({
	version: z$1.literal(1),
	tags: z$1.array(tagSchema),
	daily: z$1.record(dateKeySchema, z$1.array(taskSchema)),
	weekly: z$1.record(dateKeySchema, z$1.array(taskSchema)).default({}),
	monthly: z$1.record(monthKeySchema, z$1.array(taskSchema)).default({}),
	projects: z$1.array(projectSchema),
	tagPresets: z$1.array(tagPresetSchema).default([]),
	settings: settingsSchema.default(() => ({ ...DEFAULT_SETTINGS }))
});
//#endregion
//#region src/index.ts
const name = "dsh-task-planner";
const inject = ["storageDomain", "webServer"];
const STATE_KEY = "main";
const DOMAIN_SPEC = defineDomain({
	name: "task_planner",
	version: 1,
	tables: { state: domainTable(taskPlannerDataSchema) }
});
const MAX_BODY_BYTES = 2097152;
function sendJson(res, status, body) {
	res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
	res.end(JSON.stringify(body));
}
async function readJsonBody(req) {
	const chunks = [];
	let size = 0;
	for await (const chunk of req) {
		const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		size += buf.length;
		if (size > MAX_BODY_BYTES) throw new Error("request body too large");
		chunks.push(buf);
	}
	if (chunks.length === 0) throw new Error("empty request body");
	return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function apply(ctx) {
	const facility = ctx.get("storageDomain");
	const webServer = ctx.get("webServer");
	let ready;
	ctx.effect(() => {
		let disposed = false;
		ready = facility.open(DOMAIN_SPEC).then((domain) => {
			if (disposed) domain.close();
			return domain;
		});
		ready.catch(() => {});
		return async () => {
			disposed = true;
			const domain = await ready.catch(() => void 0);
			if (domain) await domain.close();
		};
	}, "dsh-task-planner: storage domain");
	ctx.effect(() => {
		return webServer.register({
			kind: "exact",
			path: "/api/taskplanner/state",
			handler: async (req, res) => {
				try {
					if (req.method === "GET") {
						sendJson(res, 200, (await ready).table("state").get(STATE_KEY) ?? emptyData());
						return;
					}
					if (req.method === "PUT") {
						const body = await readJsonBody(req);
						const data = taskPlannerDataSchema.parse(body);
						await (await ready).table("state").put(STATE_KEY, data);
						res.writeHead(204);
						res.end();
						return;
					}
					res.writeHead(405, { Allow: "GET, PUT" });
					res.end();
				} catch (error) {
					const message = error instanceof Error ? error.message : String(error);
					sendJson(res, error instanceof ZodError ? 400 : 500, { error: message });
				}
			}
		});
	}, "dsh-task-planner: http route");
}
//#endregion
export { apply, inject, name };
