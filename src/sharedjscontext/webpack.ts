import { Logger } from './logger';

declare global {
	interface Window {
		webpackChunksteamui: any;
	}
}

const logger = new Logger('Webpack');

// In most case an object with getters for each property. Look for the first call to r.d in the module, usually near or at the top.
export type ModuleID = string; // number string
export type Module = any;
export type Export = any;
type FilterFn = (module: any) => boolean;
type ExportFilterFn = (moduleExport: any, exportName?: any) => boolean;
type FindFn = (module: any) => any;

export let modules = new Map<ModuleID, Module>();

export function isCssHash(hash: string): boolean {
	const len = hash.length;
	// Since the 2026-11-18 beta: 12 characters ending with "-", e.g. "tDi3vkWVNT8-", "_75X6HzwBhoc-"
	if (len >= 11 && len <= 14 && hash.endsWith('-') && /^[A-Za-z0-9_-]+$/.test(hash) && /[A-Z0-9]/.test(hash)) return true;
	if (len < 18 || len > 30) return false;
	if (!/^[A-Za-z0-9_-]+$/.test(hash)) return false;

	const hasDigit = /[0-9]/.test(hash);
	const hasConsecUpper = /[A-Z]{2}/.test(hash);
	const hasUpper = /[A-Z]/.test(hash);
	const hasHyphenMixed = hash.includes('-') && (hasDigit || hasUpper);

	return hasDigit || hasConsecUpper || hasHyphenMixed;
}

export function firstClass(value: string): string {
	const parts = value.split(' ');
	return parts.length === 2 ? parts[0] : value;
}

export function isClassModule(m: Module): boolean {
	if (typeof m !== 'object' || m == null || m.__esModule) return false;
	const keys = Object.keys(m);
	if (keys.length === 0) return false;

	let hasHash = false;
	for (const k of keys) {
		if (Object.getOwnPropertyDescriptor(m, k)?.get || typeof m[k] !== 'string') return false;
		if (isCssHash(firstClass(m[k]))) hasHash = true;
	}
	return hasHash;
}

const resolvedModuleCache = new WeakMap<object, Module>();

function resolveModule(m: Module): Module {
	if (typeof m !== 'object' || m == null) return m;

	const cached = resolvedModuleCache.get(m);
	if (cached !== undefined) return cached;

	const resolved = isClassModule(m) ? Object.fromEntries((Object.entries(m) as [string, string][]).map(([key, value]) => [key, firstClass(value)])) : m;
	resolvedModuleCache.set(m, resolved);
	return resolved;
}

/**
 * Since the 2026-11-18 Steam beta the client is bundled with Rolldown (Vite) as ES modules.
 * Millennium's document-start script records every module Rolldown creates in
 * __millennium_vite_modules, and the SDK loader puts the exports of Steam's chunks in
 * __millennium_vite_chunks before this file runs. Both are read like webpack's module cache.
 */
const viteModules: Set<Module> | undefined = (globalThis as any).__millennium_vite_modules;
let viteSeen = 0;

export const isViteClient = (): boolean => !window.webpackChunksteamui && !!viteModules;

/**
 * Webpack's modules exported Steam's stores (settingsStore, appStore…) and its UI config, and plugins find
 * them with findModuleExport (e.g. `e => e.m_Settings`). The Vite client keeps them only as globals on the
 * window and inside its chunks, so a module of Redline's exports them again: every global object whose
 * own fields follow Steam's `m_` naming, plus the UI config (GetSteamUIConfig). Rebuilt at most every 2 s,
 * since Steam creates some stores after login.
 */
let globalsBuiltAt = 0;
let getSteamUIConfig: Function | undefined;
function syncViteGlobals() {
	const now = Date.now();
	if (now - globalsBuiltAt < 2000) return;
	globalsBuiltAt = now;
	const exported: Record<string, unknown> = {};
	for (const key of Object.keys(window)) {
		try {
			const value = (window as any)[key];
			if (value && typeof value === 'object' && !Array.isArray(value) && value.constructor && value.constructor !== Object && Object.keys(value).some((k) => k.startsWith('m_')))
				exported[key] = value;
		} catch {}
	}
	if (!getSteamUIConfig) {
		for (const m of modules.values()) {
			if (!m || typeof m !== 'object') continue;
			for (const key in m) {
				try {
					const value = m[key];
					if (typeof value === 'function' && value.name === 'GetSteamUIConfig') getSteamUIConfig = value;
				} catch {}
			}
			if (getSteamUIConfig) break;
		}
	}
	try {
		const config = getSteamUIConfig?.();
		if (config) exported.SteamUIConfig = config;
	} catch {}
	// Last in the search order: Steam's own modules come first wherever they still match
	modules.delete('redline:globals');
	modules.set('redline:globals', exported);
}

/** Adds the modules Steam created since the last call (lazy chunks load later, e.g. settings) */
function syncViteModules() {
	if (viteModules) syncViteGlobals();
	if (!viteModules || viteModules.size === viteSeen) return;
	let index = 0;
	for (const m of viteModules) {
		if (index++ < viteSeen) continue;
		modules.set(`vite:${index - 1}`, m);
	}
	viteSeen = viteModules.size;
}

/**
 * Rolldown's minifier writes plain strings as template literals (`DialogButton`), where webpack's wrote
 * them with double quotes ("DialogButton"). Lookups everywhere (SDK and plugins) match pieces of Steam's
 * code containing quotes, so Steam's reachable functions get a toString that shows simple template
 * literals (no ${}) as double-quoted strings. Steam's code itself is untouched.
 */
const nativeToString = Function.prototype.toString;
const templateString = /`((?:[^`\\$]|\\.|\$(?!\{))*)`/g;

function quotedSource(fn: Function): string {
	const source = nativeToString.call(fn);
	return source.includes('`') ? source.replace(templateString, (_, body: string) => JSON.stringify(body.replace(/\\`/g, '`'))) : source;
}

const normalized = new WeakSet<Function>();
function normalizeToString(fn: unknown) {
	if (typeof fn !== 'function' || normalized.has(fn)) return;
	normalized.add(fn);
	let cached: string | undefined;
	try {
		Object.defineProperty(fn, 'toString', { value: () => (cached ??= quotedSource(fn)), configurable: true, writable: true });
	} catch {}
}

function normalizeExports(m: Module) {
	let keys: string[];
	try {
		keys = Object.keys(m);
	} catch {
		return;
	}
	for (const key of keys) {
		let value;
		try {
			value = m[key];
		} catch {
			continue;
		}
		if (!value) continue;
		normalizeToString(value);
		normalizeToString(value.render);
		normalizeToString(value.type);
		normalizeToString(value.type?.render);
		normalizeToString(value.prototype?.render);
	}
}

function initViteModuleCache() {
	const chunks: [string, Module][] = (globalThis as any).__millennium_vite_chunks ?? [];
	for (const [url, namespace] of chunks) {
		modules.set(`chunk:${url}`, namespace);
		normalizeExports(namespace);
	}
	syncViteModules();
	for (const m of viteModules ?? []) {
		normalizeExports(m);
		try {
			if (m?.default && typeof m.default === 'object') normalizeExports(m.default);
		} catch {}
	}
	logger.debug(`Vite client: ${chunks.length} chunks, ${viteSeen} modules`);
}

function initModuleCache() {
	if (isViteClient()) return initViteModuleCache();

	// Webpack 5, currently on beta
	// Generate a fake module ID
	const id = Symbol('@steambrew/client');
	let webpackRequire: (((id: any) => Module) & { m: object }) | undefined;
	// Insert our module in a new chunk.
	// The module will then be called with webpack's internal require function as its first argument
	window.webpackChunksteamui?.push([
		[id],
		{},
		(r: any) => {
			webpackRequire = r;
		},
	]);

	if (!webpackRequire) {
		logger.error('webpack runtime not found: webpackChunksteamui is missing or not handled by webpack yet');
		return;
	}

	// Loop over every module ID
	for (let id of Object.keys(webpackRequire.m)) {
		try {
			const module = webpackRequire(id);
			if (module) {
				modules.set(id, module);
			}
		} catch (e) {
			logger.debug('Ignoring require error for module', id, e);
		}
	}
}

initModuleCache();

/** Runs a filter on a module, treating a binding that can't be read yet (Vite TDZ) as a miss */
const safe = (filter: FilterFn, m: Module): boolean => {
	try {
		return !!filter(m);
	} catch {
		return false;
	}
};
const defaultOf = (m: Module): Module => {
	try {
		return m?.default;
	} catch {
		return undefined;
	}
};

/** Adds modules Redline builds itself (the Vite client's class map) to the ones the lookups search */
export function addSyntheticModules(prefix: string, list: Module[]) {
	list.forEach((m, index) => modules.set(`${prefix}:${index}`, m));
}

export const findModule = (filter: FilterFn) => {
	syncViteModules();
	for (const m of modules.values()) {
		const d = defaultOf(m);
		if (d && safe(filter, d)) return resolveModule(d);
		if (safe(filter, m)) return resolveModule(m);
	}
};

export const findModuleDetailsByExport = (
	filter: ExportFilterFn,
	minExports?: number,
): [module: Module | undefined, moduleExport: any, exportName: any, moduleID: string | undefined] => {
	syncViteModules();
	for (const [id, m] of modules) {
		if (!m) continue;
		for (const mod of [defaultOf(m), m]) {
			if (typeof mod !== 'object' || mod === null) continue;
			if (minExports && Object.keys(mod).length < minExports) continue;
			for (let exportName in mod) {
				let value;
				try {
					value = mod[exportName];
				} catch {
					continue;
				}
				if (value) {
					try {
						const filterRes = filter(value, exportName);
						if (filterRes) {
							return [mod, value, exportName, id];
						} else {
							continue;
						}
					} catch {}
				}
			}
		}
	}
	return [undefined, undefined, undefined, undefined];
};

export const findModuleByExport = (filter: ExportFilterFn, minExports?: number) => {
	return findModuleDetailsByExport(filter, minExports)?.[0];
};

export const findModuleExport = (filter: ExportFilterFn, minExports?: number) => {
	return findModuleDetailsByExport(filter, minExports)?.[1];
};

/**
 * @deprecated use findModuleExport instead
 */
export const findModuleChild = (filter: FindFn) => {
	syncViteModules();
	for (const m of modules.values()) {
		for (const mod of [defaultOf(m), m]) {
			let filterRes;
			try {
				filterRes = filter(mod);
			} catch {
				continue;
			}
			if (filterRes) {
				return filterRes;
			} else {
				continue;
			}
		}
	}
};

/**
 * @deprecated use createModuleMapping instead
 */
export const findAllModules = (filter: FilterFn) => {
	const out = [];
	syncViteModules();

	for (const m of modules.values()) {
		const d = defaultOf(m);
		if (d && safe(filter, d)) out.push(resolveModule(d));
		if (safe(filter, m)) out.push(resolveModule(m));
	}

	return out;
};

export const createModuleMapping = (filter: FilterFn) => {
	const mapping = new Map<ModuleID, Module>();
	syncViteModules();

	for (const [id, m] of modules) {
		const d = defaultOf(m);
		if (d && safe(filter, d)) mapping.set(id, resolveModule(d));
		if (safe(filter, m)) mapping.set(id, resolveModule(m));
	}

	return mapping;
};

/**
 * Vite client: there is no single module holding all of Steam's UI components; they are spread over
 * the exports of many chunks. This object pools every export of every chunk, so lookups written for
 * webpack's one big module (Object.values(CommonUIModule).find(...)) still find them.
 */
function viteExportPool(): Module | undefined {
	if (!isViteClient()) return undefined;
	const pool: Record<string, unknown> = {};
	const seen = new Set<unknown>();
	let i = 0;
	for (const [id, m] of modules) {
		if (!id.startsWith('chunk:')) continue;
		for (const key of Object.keys(m)) {
			let value;
			try {
				value = m[key];
			} catch {
				continue;
			}
			if (value == null || seen.has(value)) continue;
			seen.add(value);
			pool[String(i++)] = value;
		}
	}
	return pool;
}

const ViteExportPool = viteExportPool();

export const CommonUIModule = ViteExportPool ?? findModule((m: Module) => {
	if (typeof m !== 'object') return false;
	for (let prop in m) {
		if (m[prop]?.contextType?._currentValue && Object.keys(m).length > 60) return true;
	}
	return false;
});

export const ReactRouter = findModuleByExport((e) => e.computeRootMatch) ?? ViteExportPool;
