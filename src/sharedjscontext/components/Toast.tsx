import { FC, memo, ReactNode } from 'react';
import { findClassModule } from '../class-mapper';
import { Logger } from '../logger';
import { Navigation } from '../modules/Router';
import { joinClassNames } from '../utils';
import { Focusable } from './Focusable';

const logger = new Logger('ToastRenderer');

// TODO there are more of these
export enum ToastLocation {
	/** Big Picture popup toasts */
	GAMEPADUI_POPUP = 1,
	/** Desktop popup toasts (Vite client) */
	DESKTOP_POPUP = 2,
	/** QAM Notifications tab */
	GAMEPADUI_QAM = 3,
}

export interface ToastData {
	title: ReactNode;
	body: ReactNode;
	subtext?: ReactNode;
	logo?: ReactNode;
	icon?: ReactNode;
	timestamp?: Date;
	onClick?: () => void;
	className?: string;
	contentClassName?: string;
	/** ms before toast popup is hidden. defaults to 5 seconds */
	duration?: number;
	/** ms before toast is removed from the tray. Valve's logic will always remove all toasts 48h after they are first viewed regardless of this value */
	expiration?: number;
	critical?: boolean;
	eType?: number;
	sound?: number;
	/** Hidden 10min after first viewed */
	showNewIndicator?: boolean;
	playSound?: boolean;
	showToast?: boolean;
}

interface ToastProps {
	toast: ToastData;
	newIndicator?: boolean;
}

interface ToastRendererProps extends ToastProps {
	location: ToastLocation;
}

const templateClasses = findClassModule((m) => m.ShortTemplate) || {};

/**
 * Vite client: Steam's toast template classes are plain constants inside its chunks, not a class map, so
 * popup toasts get their own look, close to Steam's. A desktop toast has a popup window of its own, sized
 * by Steam (283 px wide), so it fills it; a Big Picture toast may be drawn inside the main window, so it
 * keeps a size of its own there.
 */
const desktopStyles = `
.RedlineDesktopToast { box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 60px;
	padding: 10px 12px; overflow: hidden; cursor: default; color: #dcdedf; font-family: "Motiva Sans", Arial, sans-serif;
	background: linear-gradient(135deg, #2a3646 0%, #1b2330 100%); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06); }
.RedlineDesktopToast.FillWindow { width: 100vw; height: 100vh; }
.RedlineDesktopToast.Clickable { cursor: pointer; }
.RedlineDesktopToast.Clickable:hover { background: linear-gradient(135deg, #33425a 0%, #212b3a 100%); }
.RedlineDesktopToast_Logo { flex: none; width: 46px; height: 46px; display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 2px; }
.RedlineDesktopToast_Logo > * { max-width: 100%; max-height: 100%; }
.RedlineDesktopToast_Content { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.RedlineDesktopToast_Header { display: flex; align-items: center; gap: 6px; min-width: 0; }
.RedlineDesktopToast_Icon { flex: none; display: flex; width: 16px; height: 16px; }
.RedlineDesktopToast_Icon > * { width: 100%; height: 100%; }
.RedlineDesktopToast_Title { color: #ffffff; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.RedlineDesktopToast_Body { color: #8f98a0; font-size: 12px; line-height: 15px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
`;

const RedlinePopupToast: FC<Omit<ToastProps, 'newIndicator'> & { fillWindow?: boolean }> = memo(({ toast, fillWindow }) => {
	return (
		<>
			<style>{desktopStyles}</style>
			<div
				style={{ '--toast-duration': `${toast.duration}ms` } as React.CSSProperties}
				onClick={toast.onClick}
				className={joinClassNames('RedlineDesktopToast', fillWindow ? 'FillWindow' : '', toast.onClick ? 'Clickable' : '', toast.className || '', 'MillenniumDesktopPopupToast')}
			>
				{toast.logo && <div className="RedlineDesktopToast_Logo">{toast.logo}</div>}
				<div className={joinClassNames('RedlineDesktopToast_Content', toast.contentClassName || '')}>
					<div className="RedlineDesktopToast_Header">
						{toast.icon && <div className="RedlineDesktopToast_Icon">{toast.icon}</div>}
						{toast.title && <div className="RedlineDesktopToast_Title">{toast.title}</div>}
					</div>
					{toast.body && <div className="RedlineDesktopToast_Body">{toast.body}</div>}
				</div>
			</div>
		</>
	);
});

// These are memoized as they like to randomly rerender

const GamepadUIPopupToast: FC<Omit<ToastProps, 'newIndicator'>> = memo(({ toast }) => {
	return (
		<div
			style={{ '--toast-duration': `${toast.duration}ms` } as React.CSSProperties}
			onClick={toast.onClick}
			className={joinClassNames(templateClasses.ShortTemplate, toast.className || '', 'MillenniumGamepadUIPopupToast')}
		>
			{toast.logo && <div className={templateClasses.StandardLogoDimensions}>{toast.logo}</div>}
			<div className={joinClassNames(templateClasses.Content, toast.contentClassName || '')}>
				<div className={templateClasses.Header}>
					{toast.icon && <div className={templateClasses.Icon}>{toast.icon}</div>}
					<div className={templateClasses.Title}>{toast.title}</div>
				</div>
				<div className={templateClasses.Body}>{toast.body}</div>
			</div>
		</div>
	);
});

const listStyles = `
.RedlineListToast { box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px;
	margin-bottom: 4px; border-radius: 4px; color: #dcdedf; background: rgba(255, 255, 255, 0.06); font-family: "Motiva Sans", Arial, sans-serif; }
.RedlineListToast.gpfocus, .RedlineListToast:focus-visible { background: rgba(255, 255, 255, 0.16); outline: none; }
.RedlineListToast_Logo { flex: none; width: 46px; height: 46px; display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 2px; }
.RedlineListToast_Logo > * { max-width: 100%; max-height: 100%; }
.RedlineListToast_Content { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.RedlineListToast_Header { display: flex; align-items: center; gap: 6px; min-width: 0; }
.RedlineListToast_Icon { flex: none; display: flex; width: 16px; height: 16px; }
.RedlineListToast_Icon > * { width: 100%; height: 100%; }
.RedlineListToast_Title { flex: 1; min-width: 0; color: #ffffff; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.RedlineListToast_Time { flex: none; color: #8f98a0; font-size: 12px; }
.RedlineListToast_Body { color: #b8bcbf; font-size: 13px; line-height: 16px; }
.RedlineListToast_SubText { color: #8f98a0; font-size: 12px; }
.RedlineListToast_New { flex: none; width: 8px; height: 8px; border-radius: 50%; background: #1a9fff; }
`;

/** Big Picture notifications tab, Vite client: same idea as RedlinePopupToast */
const RedlineListToast: FC<ToastProps> = memo(({ toast, newIndicator }) => {
	return (
		<>
			<style>{listStyles}</style>
			<Focusable
				onActivate={() => {
					toast.onClick?.();
					Navigation.CloseSideMenus();
				}}
				className={joinClassNames('RedlineListToast', toast.className || '', 'MillenniumGamepadUIQAMToast')}
			>
				{toast.logo && <div className="RedlineListToast_Logo">{toast.logo}</div>}
				<div className={joinClassNames('RedlineListToast_Content', toast.contentClassName || '')}>
					<div className="RedlineListToast_Header">
						{toast.icon && <div className="RedlineListToast_Icon">{toast.icon}</div>}
						<div className="RedlineListToast_Title">{toast.title}</div>
						{toast.timestamp && <div className="RedlineListToast_Time">{toast.timestamp.toLocaleTimeString(undefined, { timeStyle: 'short' })}</div>}
					</div>
					{toast.body && <div className="RedlineListToast_Body">{toast.body}</div>}
					{toast.subtext && <div className="RedlineListToast_SubText">{toast.subtext}</div>}
				</div>
				{newIndicator && <div className="RedlineListToast_New" />}
			</Focusable>
		</>
	);
});

const GamepadUIQAMToast: FC<ToastProps> = memo(({ toast, newIndicator }) => {
	if (!templateClasses.StandardTemplate) return <RedlineListToast toast={toast} newIndicator={newIndicator} />;
	// The fields aren't mismatched, the logic for these is just a bit weird.
	return (
		<Focusable
			onActivate={() => {
				toast.onClick?.();
				Navigation.CloseSideMenus();
			}}
			className={joinClassNames(templateClasses.StandardTemplateContainer, toast.className || '', 'MillenniumGamepadUIQAMToast')}
		>
			<div className={templateClasses.StandardTemplate}>
				{toast.logo && <div className={templateClasses.StandardLogoDimensions}>{toast.logo}</div>}
				<div className={joinClassNames(templateClasses.Content, toast.contentClassName || '')}>
					<div className={templateClasses.Header}>
						{toast.icon && <div className={templateClasses.Icon}>{toast.icon}</div>}
						{toast.title && <div className={templateClasses.Title}>{toast.title}</div>}
						{/* timestamp should always be defined by toaster */}
						{/* TODO check how valve does this */}
						{toast.timestamp && <div className={templateClasses.Timestamp}>{toast.timestamp.toLocaleTimeString(undefined, { timeStyle: 'short' })}</div>}
					</div>
					{toast.body && <div className={templateClasses.StandardNotificationDescription}>{toast.body}</div>}
					{toast.subtext && <div className={templateClasses.StandardNotificationSubText}>{toast.subtext}</div>}
				</div>
				{newIndicator && (
					<div className={templateClasses.NewIndicator}>
						<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50" viewBox="0 0 50 50" fill="none">
							<circle fill="currentColor" cx="25" cy="25" r="25"></circle>
						</svg>
					</div>
				)}
			</div>
		</Focusable>
	);
});

/** @hide @internal This is not meant for external use */
export const ToastRenderer: FC<ToastRendererProps> = memo(({ toast, location, newIndicator }) => {
	switch (location) {
		default:
			logger.warn(`Toast UI not implemented for location ${location}! Falling back to GamepadUIQAMToast.`);
			return <GamepadUIQAMToast toast={toast} newIndicator={false} />;
		case ToastLocation.DESKTOP_POPUP:
			return <RedlinePopupToast toast={toast} fillWindow />;
		case ToastLocation.GAMEPADUI_POPUP:
			return templateClasses.ShortTemplate ? <GamepadUIPopupToast toast={toast} /> : <RedlinePopupToast toast={toast} />;
		case ToastLocation.GAMEPADUI_QAM:
			return <GamepadUIQAMToast toast={toast} newIndicator={newIndicator} />;
	}
});

export default ToastRenderer;
