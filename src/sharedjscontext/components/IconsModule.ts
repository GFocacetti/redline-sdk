import { FC, SVGAttributes } from 'react';
import { findModule, findModuleDetailsByExport } from '../webpack';

const byCode = findModuleDetailsByExport((e) =>
	((s) => /Spinner\)}\)?,.\.createElement\("path",\{d:"M18 /.test(s) || /Spinner\)[\s\S]*\.jsxs?\)\("path",\{d:"M18 /.test(s))(e?.toString?.()),
);
// Vite client: the minified jsx call no longer matches; the icons are one module exporting them by name
const byName = (): typeof byCode => {
	const mod = findModule((m: any) => typeof m?.Spinner === 'function' && typeof m?.Settings === 'function' && typeof m?.ABXYButton === 'function');
	return mod ? [mod, mod.Spinner, 'Spinner', undefined] : byCode;
};
const iconsModuleExport = byCode[0] ? byCode : byName();

export const IconsModule = iconsModuleExport[0];

/** @component React Components */
export const Spinner = iconsModuleExport[1] as FC<SVGAttributes<SVGElement>>;
