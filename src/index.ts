declare global {
	interface Window {
		MILLENNIUM_API: any;
		SP_REACTDOM: any;
		MILLENNIUM_IPC_PORT: number;
		MILLENNIUM_FRONTEND_LIB_VERSION: string;
		MILLENNIUM_BROWSER_LIB_VERSION: string;
		MILLENNIUM_LOADER_BUILD_DATE: string;
		__millennium_sdk_ready__?: (payload: string) => void;
	}
}

import { Logger } from './sharedjscontext/logger';

class Bootstrap {
	logger!: Logger;
	millenniumVersionToken: string | undefined = undefined;

	init(versionToken: string) {
		this.millenniumVersionToken = versionToken;

		window.MILLENNIUM_FRONTEND_LIB_VERSION = process.env.MILLENNIUM_FRONTEND_LIB_VERSION || 'unknown';
		window.MILLENNIUM_BROWSER_LIB_VERSION = process.env.MILLENNIUM_FRONTEND_LIB_VERSION || 'unknown';
		window.MILLENNIUM_LOADER_BUILD_DATE = process.env.MILLENNIUM_LOADER_BUILD_DATE || 'unknown';

		this.logger = new Logger('SDK');
		this.logger.log('Loading Millennium Software Development Kit...');
	}

	async loadMillennium() {
		const steambrewClientModule = await import('./sharedjscontext/index');
		const millenniumApiModule = await import('./millennium-api');

		/** Set Auth Token */
		Object.assign((window.MILLENNIUM_API ??= {}), steambrewClientModule, millenniumApiModule);

		/** send some diagnostics about the state of the frontend. it gets forwards to the MEP */
		const apiEntries = Object.entries(window.MILLENNIUM_API);
		const apiMissing = apiEntries.filter(([key, value]) => key !== 'pluginSelf' && (value === '' || value == null)).map(([key]) => key);

		const params = {
			sdk_version: window.MILLENNIUM_FRONTEND_LIB_VERSION ?? 'unknown',
			millennium_version: this.millenniumVersionToken,
			api_total: apiEntries.length,
			api_missing: apiMissing,
		};

		/** send the data through the native CDP binding. */
		window.__millennium_sdk_ready__?.(JSON.stringify(params));
	}

	async injectLegacyReactGlobals() {
		if (window.SP_REACT) return; /** we're already setup */

		const webpack = await import('./sharedjscontext/webpack');

		window.SP_REACT = webpack.findModule((m) => m.Component && m.PureComponent && m.useLayoutEffect);
		window.SP_REACTDOM =
			/** react 18 react dom */
			webpack.findModule((m) => m.createPortal && m.createRoot) /** react 19 react dom */ || {
				...webpack.findModule((m) => m.createPortal && m.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE),
				...webpack.findModule((m) => m.createRoot),
			};

		/* < mar 19 2026 */
		const oldJsx = webpack.findModule((m) => m.jsx && Object.keys(m).length == 1)?.jsx;
		/* >= mar 19 2026*/
		const newJsx = webpack.findModule((m) => m?.jsx && m?.Fragment && m?.jsxs);

		if (oldJsx) {
			window.SP_JSX_FACTORY = {
				Fragment: window.SP_REACT.Fragment,
				jsx: oldJsx,
				jsxs: oldJsx,
			};
		} else if (newJsx) {
			window.SP_JSX_FACTORY = newJsx;
		} else if (window.SP_REACT) {
			// Vite client: Steam's jsx runtime is bundled inside its chunks, not a module of its own.
			// jsx(type, props, key) is createElement with the children already inside props.
			const React: any = window.SP_REACT;
			const jsx = (type: any, props: any, key?: any) => React.createElement(type, key === undefined ? props : { ...props, key });
			window.SP_JSX_FACTORY = { Fragment: React.Fragment, jsx, jsxs: jsx };
		} else {
			this.logger.error('Failed to find JSX Factory!');
		}
	}

	/**
	 * Vite client: the exports Steam's chunks share with each other (components, router, hooks) are
	 * only reachable through the chunks' module namespaces. Importing a chunk that is already loaded
	 * returns the same instance, so this reads them without running anything twice.
	 */
	async loadViteChunkExports() {
		const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
		const urls = new Set(loaded.filter((url) => /^https:\/\/steamloopback\.host\/[^?]*chunk~[0-9a-f]+\.js/.test(url)));
		for (const script of Array.from(document.scripts)) {
			if (script.type === 'module' && script.src.startsWith('https://steamloopback.host/')) urls.add(script.src);
		}

		/**
		 * Webpack's cache held every module of the client; Vite only loads a chunk when the UI first needs
		 * it (dialogs, settings, app pages). Follow every chunk reference from what is loaded and import
		 * all of them, so the capture script records every module (class maps included) up front.
		 */
		const chunkRef = /["'](\.\/chunk~[0-9a-f]+\.js\?contenthash=[\w-]+)["']/g;
		// Steam's JSX runtime (jsx/jsxs/Fragment) lives in a chunk of its own, behind a CommonJS wrapper
		let jsxRuntimeUrl: string | undefined;
		const queue = [...urls];
		while (queue.length) {
			const batch = queue.splice(0, 32);
			await Promise.all(
				batch.map(async (url) => {
					try {
						const source = await (await fetch(url)).text();
						if (source.length < 4096 && source.includes('react.transitional.element') && source.includes('.jsxs=')) jsxRuntimeUrl = url;
						for (const [, rel] of source.matchAll(chunkRef)) {
							const abs = new URL(rel, url).href;
							if (!urls.has(abs)) {
								urls.add(abs);
								queue.push(abs);
							}
						}
					} catch {}
				}),
			);
		}

		const chunks: [string, unknown][] = [];
		await Promise.all(
			[...urls].map(async (url) => {
				try {
					chunks.push([url, await import(/* @vite-ignore */ url)]);
				} catch (e) {
					this.logger.warn('Failed to read Steam chunk', url, e);
				}
			}),
		);
		(globalThis as any).__millennium_vite_chunks = chunks;
		const runtimeChunk: any = chunks.find(([url]) => url === jsxRuntimeUrl)?.[1];
		const getRuntime = runtimeChunk && Object.values(runtimeChunk).length === 1 ? (Object.values(runtimeChunk)[0] as any) : undefined;
		try {
			const runtime = typeof getRuntime === 'function' ? getRuntime() : undefined;
			if (runtime?.jsx && runtime?.jsxs && runtime?.Fragment) (globalThis as any).__millennium_vite_jsx_runtime = runtime;
			else this.logger.warn('Steam JSX runtime not found');
		} catch (e) {
			this.logger.warn('Failed to read Steam JSX runtime', e);
		}
		this.logger.log(`Vite client: read ${chunks.length} chunks, ${(globalThis as any).__millennium_vite_modules?.size ?? 0} modules`);
	}

	waitForClientReady(): Promise<void> {
		const checkReady = async (resolve: () => void, interval: ReturnType<typeof setInterval>) => {
			// TODO: Remove the second variant, removed in the 2026-07-24 beta
			// @ts-expect-error Part of the builtin Steam Client API.
			if (!(window.App?.BFinishedInitBeforeLogin?.() ?? window.App?.BFinishedInitStageOne?.())) return;
			// Webpack client: wait until its runtime handles the chunk list (it replaces the array's own push).
			// Vite client (2026-11-18 beta on): no chunk list; its modules are recorded by Millennium's capture script.
			const chunks = (window as any).webpackChunksteamui;
			const vite = !chunks && !!(globalThis as any).__millennium_vite_modules?.size;
			if (!vite && (!chunks || chunks.push === Array.prototype.push)) return;
			clearInterval(interval);
			if (vite) await this.loadViteChunkExports();
			await this.injectLegacyReactGlobals();
			resolve();
		};

		return new Promise((resolve) => {
			const interval = setInterval(() => checkReady(resolve, interval), 0);
		});
	}

	private appendScriptTag(src: string): HTMLScriptElement | null {
		if (document.querySelector(`script[src="${src}"][type="module"]`)) return null;
		const script = Object.assign(document.createElement('script'), {
			src,
			type: 'module',
			id: 'millennium-injected',
		});
		document.head.appendChild(script);
		return script;
	}

	async appendShimsToDOM(shimList: string[]) {
		/** Inject the JavaScript shims into the DOM */
		shimList?.forEach((shim) => this.appendScriptTag(shim));
	}

	async importShimsInContext(shimList: string[]) {
		/** Import the JavaScript shims in the current context */
		await Promise.all(shimList?.map((shim) => import(shim)) ?? []);
	}

	async startBrowser(enabledPlugins?: string[], legacyShimList?: string[], ctxShimList?: string[], _ftpBasePath?: string) {
		this.init('');
		const millenniumApiModule = await import('./millennium-api');

		window.MILLENNIUM_API = millenniumApiModule;

		const browserUtils = await import('./browser-init');
		await browserUtils.appendAccentColor();
		await browserUtils.appendQuickCss();
		await browserUtils.addPluginDOMBreadCrumbs(enabledPlugins);

		/** Inject the JavaScript shims into the DOM */
		await this.appendShimsToDOM(legacyShimList ?? []);

		/** Import the JavaScript shims in the current context */
		await this.importShimsInContext(ctxShimList ?? []);
	}

	async startClient(version: string, plugins?: string[]) {
		this.init(version);

		await this.waitForClientReady();
		await this.loadMillennium();

		if (plugins?.length) this.appendShimsToDOM(plugins);
	}
}

export default Bootstrap;
