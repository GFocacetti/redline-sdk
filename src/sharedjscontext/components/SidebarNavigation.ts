import { ReactNode, FC, createElement, useState } from 'react';

import { Export, findModuleExport } from '../webpack';
import { createPropListRegex } from '../utils';
import { findClassModule } from '../class-mapper';
import { Navigation } from '../modules/Router';
import { Focusable } from './Focusable';

export interface SidebarNavigationPage {
	title: ReactNode;
	content: ReactNode;
	icon?: ReactNode;
	visible?: boolean;
	hideTitle?: boolean;
	identifier?: string;
	route?: string;
	link?: string;
	padding?: 'none' | 'compact';
}

export interface SidebarNavigationProps {
	className?: string;
	/** Text, or an element (Redline shows its logo) */
	title?: ReactNode;
	pages: (SidebarNavigationPage | 'separator')[];
	showTitle?: boolean;
	disableRouteReporting?: boolean;
	page?: string;
	onPageRequested?: (page: string) => void;
}

const sidebarNavigationRegex = createPropListRegex(['pages', 'fnSetNavigateToPage', 'disableRouteReporting']);

const pageKey = (page: SidebarNavigationPage, index: number) => page.identifier ?? page.route ?? String(index);

/**
 * Redline's own sidebar navigation, used when Steam's isn't reachable (on the Vite client it is internal
 * to its chunk). Same props and behaviour, drawn with Steam's own paged settings classes.
 */
const FallbackSidebarNavigation: FC<SidebarNavigationProps> = (props) => {
	const classes: any = findClassModule((m) => m.PagedSettingsDialog_PageList && m.PageListItem_Title) ?? {};
	const visible = props.pages.map((page, index) => [page, index] as const).filter(([page]) => page === 'separator' || page.visible !== false);
	const first = visible.find(([page]) => page !== 'separator') as readonly [SidebarNavigationPage, number] | undefined;
	// Opened at a page's route (e.g. /millennium/settings/plugins, also after a reload): start on that page
	const [selected, setSelected] = useState<string | undefined>(() => {
		const w = window as any;
		const path: string | undefined =
			w.SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance?.m_history?.location?.pathname ?? w.MainWindowBrowserManager?.m_lastLocation?.pathname;
		const match = visible.find(([page]) => page !== 'separator' && !!page.route && path === page.route) as readonly [SidebarNavigationPage, number] | undefined;
		return match ? pageKey(match[0], match[1]) : undefined;
	});
	const current = props.page ?? selected ?? (first ? pageKey(first[0], first[1]) : undefined);
	const active = visible.find(([page, index]) => page !== 'separator' && pageKey(page, index) === current) as readonly [SidebarNavigationPage, number] | undefined;

	const choose = (page: SidebarNavigationPage, index: number) => {
		const key = pageKey(page, index);
		if (page.link) return void window.open(page.link, '_blank');
		setSelected(key);
		props.onPageRequested?.(key);
		if (page.route && !props.disableRouteReporting) Navigation.Navigate(page.route);
	};

	/**
	 * Big Picture moves through Focusable elements only: the page list is a Focusable column and each page a
	 * Focusable item (A opens it), so the controller can reach the pages; without Focusable plain divs are used.
	 */
	const box = (focusable: boolean, attrs: Record<string, any>, ...children: ReactNode[]) =>
		focusable && Focusable ? createElement(Focusable as any, attrs, ...children) : createElement('div', attrs, ...children);
	const list = createElement(
		'div',
		{ className: classes.PagedSettingsDialog_PageListColumn },
		props.showTitle !== false && props.title ? createElement('div', { className: classes.PagedSettingsDialog_Title }, props.title) : null,
		box(
			true,
			{ className: classes.PagedSettingsDialog_PageList, 'flow-children': 'column' },
			...visible.map(([page, index]) =>
				page === 'separator'
					? createElement('div', { key: `separator-${index}`, className: classes.PageListSeparator })
					: box(
							true,
							{
								key: pageKey(page, index),
								className: [classes.PagedSettingsDialog_PageListItem, pageKey(page, index) === current && classes.Active].filter(Boolean).join(' '),
								onClick: () => choose(page, index),
								onActivate: () => choose(page, index),
							},
							page.icon ? createElement('div', { className: classes.PageListItem_Icon }, page.icon) : null,
							createElement('div', { className: classes.PageListItem_Title }, page.title),
						),
			),
		),
	);

	/**
	 * The pages scroll inside their own DialogBody (flex: 1, overflow auto), which only works when the columns
	 * above it are flex columns that can shrink. Steam's CSS for these classes doesn't say so on the Vite
	 * client, so the layout is set here: without it a long page grows past the window and its end is cut off.
	 */
	const column = { display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 } as const;
	/**
	 * The page's title is inside the page's panel, on its background and lined up with the page (the panel's
	 * 24px left padding). Its middle is level with the title over the page list (36px from the top, 40px tall: Redline's logo): outside the panel it
	 * stood on an empty strip, stuck to the window's top edge.
	 */
	const title =
		active && !active[0].hideTitle
			? createElement('div', { className: classes.PagedSettingsDialog_Title, style: { padding: 0, margin: '20px 0 20px', flex: 'none' } }, active[0].title)
			: null;
	/**
	 * The same classes and wrapper as Steam's own settings (DialogContentTransition on the column, DialogContent
	 * _DialogLayout on the page's panel, DialogContent_InnerWidth around the page): themes that restyle Steam's
	 * settings then restyle these pages the same way.
	 */
	const content = createElement(
		'div',
		{ className: [classes.PagedSettingDialog_ContentColumn, 'DialogContentTransition'].join(' '), style: { ...column, flex: '1 1 0%' } },
		// A column of its own: a page made of several parts (tabs, then a list) is walked top to bottom
		box(
			true,
			{ className: [classes.PagedSettingsDialog_PageContent, 'DialogContent', '_DialogLayout'].join(' '), style: { ...column, flex: '1 1 0%' }, 'flow-children': 'column' },
			createElement('div', { className: 'DialogContent_InnerWidth', style: { ...column, flex: '1 1 0%', maxWidth: 'none' } }, title, active?.[0].content),
		),
	);

	// A row: left and right move between the page list and the page
	return box(true, { className: [classes.PagedSettingsDialog, props.className].filter(Boolean).join(' '), 'flow-children': 'row' }, list, content);
};

/** @component React Components */
export const SidebarNavigation = (findModuleExport((e: Export) => e?.toString && sidebarNavigationRegex.test(e.toString())) ??
	FallbackSidebarNavigation) as FC<SidebarNavigationProps>;
