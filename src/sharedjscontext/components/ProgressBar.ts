import { ReactNode, FC, createElement } from 'react';

import { Export, findModuleExport } from '../webpack';
import { ItemProps } from './Item';
import { Field } from './Field';
import { createPropListRegex } from '../utils';

export interface ProgressBarItemProps extends ItemProps {
	indeterminate?: boolean;
	nTransitionSec?: number;
	nProgress?: number;
	focusable?: boolean;
}

export interface ProgressBarProps {
	indeterminate?: boolean;
	nTransitionSec?: number;
	nProgress?: number;
	focusable?: boolean;
}

export interface ProgressBarWithInfoProps extends ProgressBarItemProps {
	sTimeRemaining?: ReactNode;
	sOperationText?: ReactNode;
}

// Redline fallback when Steam's progress bar is internal to its chunk (Vite client)
const FallbackProgressBar: FC<ProgressBarProps> = ({ nProgress = 0, indeterminate, nTransitionSec = 1 }) =>
	createElement(
		'div',
		{ style: { width: '100%', height: '6px', borderRadius: '3px', background: 'rgba(255,255,255,0.1)', overflow: 'hidden' } },
		createElement('div', {
			style: {
				height: '100%',
				width: indeterminate ? '30%' : `${Math.max(0, Math.min(100, nProgress))}%`,
				background: '#1a9fff',
				transition: `width ${nTransitionSec}s`,
			},
		}),
	);

/** @component React Components */
export const ProgressBar = (findModuleExport((e: Export) => /\.ProgressBar,[\w$]+=="standard/.test(e?.toString() ?? '')) ??
	FallbackProgressBar) as FC<ProgressBarProps>;
/**
 * Redline fallbacks for the progress bar items (Vite client): a Field with the bar below its label, and for
 * ProgressBarWithInfo a line under the bar with the operation on the left and the time remaining on the right.
 */
const FallbackProgressBarItem: FC<ProgressBarWithInfoProps> = (props) => {
	const { label, description, icon, bottomSeparator, indentLevel, highlightOnFocus, focusable, indeterminate, nTransitionSec, nProgress, sOperationText, sTimeRemaining, children } = props;
	const info =
		sOperationText !== undefined || sTimeRemaining !== undefined
			? createElement(
					'div',
					{ style: { display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: '6px', fontSize: '12px', color: '#8b929a' } },
					createElement('span', null, sOperationText),
					createElement('span', null, sTimeRemaining),
				)
			: null;
	const content = createElement('div', { style: { width: '100%' } }, createElement(ProgressBar, { indeterminate, nTransitionSec, nProgress }), info, children);
	if (!Field) return createElement('div', { style: { padding: '8px 0' } }, label && createElement('div', { style: { marginBottom: '6px' } }, label), content);
	return createElement(Field, { label, description, icon, bottomSeparator, indentLevel, highlightOnFocus, focusable, childrenLayout: 'below' }, content);
};

/** @component React Components */
export const ProgressBarWithInfo = (findModuleExport((e: Export) => e?.toString()?.includes('.ProgressBarFieldStatus') && e?.toString()?.includes('.OperationText')) ??
	FallbackProgressBarItem) as FC<ProgressBarWithInfoProps>;

const progressBarItemRegex = createPropListRegex(['indeterminate', 'nTransitionSec', 'nProgress']);
/** @component React Components */
export const ProgressBarItem = (findModuleExport((e: Export) => e?.toString && progressBarItemRegex.test(e.toString())) ?? FallbackProgressBarItem) as FC<ProgressBarItemProps>;
