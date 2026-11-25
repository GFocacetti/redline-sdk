import { FC, ReactNode, createElement } from 'react';

import { Export, findModuleExport } from '../webpack';

export interface ControlsListProps {
	alignItems?: 'left' | 'right' | 'center';
	spacing?: 'standard' | 'extra';
	children?: ReactNode;
}

// Redline fallback when Steam's controls list is internal to its chunk (Vite client): its children in a row
const justify = { left: 'flex-start', right: 'flex-end', center: 'center' } as const;
const FallbackControlsList: FC<ControlsListProps> = ({ alignItems = 'right', spacing = 'standard', children }) =>
	createElement(
		'div',
		{
			className: 'RedlineControlsList',
			style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: justify[alignItems] ?? 'flex-end', gap: spacing === 'extra' ? '16px' : '8px' },
		},
		children,
	);

/** @component React Components */
export const ControlsList: FC<ControlsListProps> =
	findModuleExport((e: Export) => e?.toString && e.toString().includes('().ControlsListChild') && e.toString().includes('().ControlsListOuterPanel')) ?? FallbackControlsList;
