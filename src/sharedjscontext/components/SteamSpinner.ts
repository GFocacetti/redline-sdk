import { FC, ReactNode, SVGAttributes, createElement } from 'react';
import { Spinner } from './IconsModule';

import { Export, findModuleExport } from '../webpack';

interface SteamSpinnerProps {
	children?: ReactNode;
	background?: 'transparent'; // defaults to black seemingly, but only "transparent" is checked against
}

/** @component React Components */
// Redline fallback when Steam's spinner is internal to its chunk (Vite client): Steam's Spinner icon, centred
const FallbackSteamSpinner: FC<SteamSpinnerProps> = (props) =>
	createElement('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', gap: '12px', width: '100%' } }, Spinner ? createElement(Spinner, { style: { width: '48px', height: '48px' } }) : null, props.children);

export const SteamSpinner = (findModuleExport((e: Export) => e?.toString?.()?.includes('Steam Spinner') && e?.toString?.()?.includes('src')) ?? FallbackSteamSpinner) as FC<
	SVGAttributes<SVGElement> & SteamSpinnerProps
>;
