import { HTMLAttributes, ReactNode, RefAttributes, FC, createElement, forwardRef } from 'react';

import { Export, findModuleExport } from '../webpack';
import { Focusable } from './Focusable';

export interface CarouselProps extends HTMLAttributes<HTMLDivElement> {
	autoFocus?: boolean;
	enableBumperPaging?: boolean;
	fnDoesItemTakeFocus?: (...unknown: any[]) => boolean;
	fnGetColumnWidth?: (...unknown: any[]) => number;
	fnGetId?: (id: number) => number;
	fnItemRenderer?: (id: number, ...unknown: any[]) => ReactNode;
	fnUpdateArrows?: (...unknown: any[]) => any;
	initialColumn?: number;
	nHeight?: number;
	nIndexLeftmost?: number;
	nItemHeight?: number;
	nItemMarginX?: number;
	nNumItems?: number;
	name?: string;
	scrollToAlignment?: 'center';
}

/**
 * Redline fallback when Steam's carousel is internal to its chunk (Vite client): the items in one scrolling
 * row, each with the width fnGetColumnWidth gives it; gamepad focus moves along the row and scrolls the
 * focused item into view.
 */
const FallbackCarousel = forwardRef<HTMLDivElement, CarouselProps>((props, ref) => {
	const {
		autoFocus, enableBumperPaging, fnDoesItemTakeFocus, fnGetColumnWidth, fnGetId, fnItemRenderer, fnUpdateArrows,
		initialColumn, nHeight, nIndexLeftmost, nItemHeight, nItemMarginX = 0, nNumItems = 0, name, scrollToAlignment, style, ...rest
	} = props;
	const items: ReactNode[] = [];
	for (let i = 0; i < nNumItems; i++) {
		const width = fnGetColumnWidth?.(i);
		items.push(
			createElement(
				'div',
				{
					key: fnGetId?.(i) ?? i,
					style: { flex: 'none', width: width ? `${width}px` : undefined, height: nItemHeight ? `${nItemHeight}px` : undefined, marginRight: i < nNumItems - 1 ? `${nItemMarginX}px` : undefined },
					onFocus: (e: React.FocusEvent<HTMLDivElement>) =>
						e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: scrollToAlignment === 'center' ? 'center' : 'nearest' }),
				},
				fnItemRenderer?.(i),
			),
		);
	}
	const rowStyle = { display: 'flex', overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', height: nHeight ? `${nHeight}px` : undefined, ...style } as React.CSSProperties;
	const row = { ...rest, ref, className: ['RedlineCarousel', rest.className].filter(Boolean).join(' '), style: rowStyle };
	if (!Focusable) return createElement('div', row, items);
	return createElement(Focusable as any, { ...row, 'flow-children': 'horizontal', autoFocus }, items);
});

/** @component React Components */
export const Carousel = (findModuleExport((e: Export) => e.render?.toString().includes('setFocusedColumn:')) ?? FallbackCarousel) as FC<
	CarouselProps & RefAttributes<HTMLDivElement>
>;
