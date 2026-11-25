import { FC, ReactNode, createElement } from 'react';

import { Export, findModuleDetailsByExport } from '../webpack';

// TODO where did this go?
// export const Panel: FC<{ children?: ReactNode; }> = findModuleExport((e: Export) => {
//   if (typeof mod !== 'object' || !mod.__esModule) return undefined;
//   return mod.Panel;
// });

export interface PanelSectionProps {
	title?: string;
	spinner?: boolean;
	children?: ReactNode;
}

const [mod, panelSection] = findModuleDetailsByExport((e: Export) => e.toString()?.includes('.PanelSection'));

// Redline fallbacks when Steam's panel sections are internal to their chunk (Vite client)
const FallbackPanelSection: FC<PanelSectionProps> = ({ title, children }) =>
	createElement(
		'div',
		{ style: { padding: '8px 0' } },
		title ? createElement('div', { style: { fontSize: '12px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.7, padding: '4px 16px' } }, title) : null,
		children,
	);
const FallbackPanelSectionRow: FC<{ children?: ReactNode }> = ({ children }) => createElement('div', { style: { padding: '2px 16px' } }, children);

/** @component React Components */
export const PanelSection = (panelSection ?? FallbackPanelSection) as FC<PanelSectionProps>;

export interface PanelSectionRowProps {
	children?: ReactNode;
}
/** @component React Components */
export const PanelSectionRow = (Object.values(mod ?? {}).filter((exp: any) => !exp?.toString()?.includes('.PanelSection'))[0] ??
	FallbackPanelSectionRow) as FC<PanelSectionRowProps>;
