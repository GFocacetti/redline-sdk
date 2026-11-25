import { Module, addSyntheticModules, findAllModules, isClassModule } from './webpack';
import { viteClassMap } from './vite-classmap';
import { Logger } from './logger';

export interface ClassModule {
	[name: string]: string;
}

export const classMapList: ClassModule[] = findAllModules((m: Module) => {
	if (typeof m !== 'object' || m == null) return false;

	const keys = Object.keys(m);
	// special case some libraries
	if (keys.length == 1 && m.version) return false;
	// special case localization
	if (keys.length > 1000 && m.AboutSettings) return false;

	return isClassModule(m);
});

/**
 * Vite client (2026-11-18 beta on): Steam's CSS modules are compiled to separate hash constants, so no
 * module maps class names to hashes any more. Redline ships a map rebuilt by matching the CSS of the last
 * webpack client with the Vite one (tools/classmap), grouped like the old modules. It is used only when
 * enough of its hashes exist in the CSS loaded now, so a client the map doesn't fit gets no wrong classes.
 */
function addViteClassMap() {
	if (!(globalThis as any).__millennium_vite_modules) return;
	const logger = new Logger('ClassMapper');
	const loaded = new Set<string>();
	const walk = (rules: CSSRuleList) => {
		for (const rule of Array.from(rules)) {
			const selector = (rule as CSSStyleRule).selectorText;
			if (selector) for (const match of selector.matchAll(/\.([\w-]+)/g)) loaded.add(match[1]);
			if ((rule as CSSGroupingRule).cssRules) walk((rule as CSSGroupingRule).cssRules);
		}
	};
	for (const sheet of Array.from(document.styleSheets)) {
		try {
			walk(sheet.cssRules);
		} catch {}
	}
	const found = viteClassMap.check.filter((hash) => loaded.has(hash)).length;
	const share = found / viteClassMap.check.length;
	if (share < 0.6) {
		logger.warn(`Class map for the ${viteClassMap.build} client doesn't fit this client (${found}/${viteClassMap.check.length} hashes found), not used`);
		return;
	}
	const groups = viteClassMap.groups.map((group) => ({ ...group }));
	classMapList.push(...groups);
	// Plugins also look classes up with findModule((m) => m.SomeClass), like any module
	addSyntheticModules('redline-classmap', groups);
	logger.log(`Class map for the ${viteClassMap.build} client: ${viteClassMap.groups.length} groups (${found}/${viteClassMap.check.length} hashes checked)`);
}
try {
	addViteClassMap();
} catch (e) {
	console.error('[Redline] class map', e);
}

export const classMap: ClassModule = Object.assign({}, ...classMapList.map((obj) => Object.fromEntries(Object.entries(obj).map(([key, value]) => [key, value]))));

export function findClass(name: string): string | void {
	return classMapList.find((m) => m?.[name])?.[name];
}

const findClassHandler = {
	get: (target: any, prop: string) => {
		if (typeof prop === 'string') {
			return target(prop);
		}
	},
};

export const Classes = new Proxy(findClass, findClassHandler);

export function findClassModule(filter: (module: any) => boolean): ClassModule | void {
	return classMapList.find((m) => filter(m));
}

export function unminifyClass(minifiedClass: string): string | void {
	for (let m of classMapList) {
		for (let className of Object.keys(m)) {
			if (m[className] == minifiedClass) return className;
		}
	}
}
