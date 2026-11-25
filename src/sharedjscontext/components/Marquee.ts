import { CSSProperties, FC, createElement, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Export, findModuleExport } from '../webpack';

export interface MarqueeProps {
	play?: boolean;
	direction?: 'left' | 'right';
	speed?: number;
	delay?: number;
	fadeLength?: number;
	center?: boolean;
	resetOnPause?: boolean;
	style?: CSSProperties;
	className?: string;
	children: React.ReactNode;
}

/**
 * Redline fallback when Steam's marquee is internal to its chunk (Vite client): when the text doesn't fit,
 * it scrolls back and forth (speed in px per second, delay in seconds at each end), with faded edges.
 */
const FallbackMarquee: FC<MarqueeProps> = ({ play = true, direction = 'left', speed = 40, delay = 1, fadeLength = 10, center, resetOnPause, style, className, children }) => {
	const outer = useRef<HTMLDivElement>(null);
	const inner = useRef<HTMLDivElement>(null);
	const [overflow, setOverflow] = useState(0);

	useLayoutEffect(() => {
		const measure = () => setOverflow(Math.max(0, (inner.current?.scrollWidth ?? 0) - (outer.current?.clientWidth ?? 0)));
		measure();
		const observer = new ResizeObserver(measure);
		outer.current && observer.observe(outer.current);
		inner.current && observer.observe(inner.current);
		return () => observer.disconnect();
	}, [children]);

	const [offset, setOffset] = useState(0);
	useEffect(() => {
		if (!overflow || !play) {
			if (resetOnPause || !overflow) setOffset(0);
			return;
		}
		let forward = direction === 'left';
		let timer = 0;
		const step = () => {
			setOffset(forward ? overflow : 0);
			timer = window.setTimeout(() => {
				forward = !forward;
				step();
			}, (overflow / Math.max(1, speed) + delay) * 1000);
		};
		timer = window.setTimeout(step, delay * 1000);
		return () => window.clearTimeout(timer);
	}, [overflow, play, direction, speed, delay, resetOnPause]);

	const fade = overflow ? `linear-gradient(to right, transparent, black ${fadeLength}px, black calc(100% - ${fadeLength}px), transparent)` : undefined;
	return createElement(
		'div',
		{ ref: outer, className, style: { overflow: 'hidden', whiteSpace: 'nowrap', textAlign: center && !overflow ? 'center' : undefined, maskImage: fade, WebkitMaskImage: fade, ...style } },
		createElement(
			'div',
			{
				ref: inner,
				style: {
					display: 'inline-block',
					paddingInline: overflow ? `${fadeLength}px` : undefined,
					transform: `translateX(${-offset}px)`,
					transition: overflow ? `transform ${overflow / Math.max(1, speed)}s linear` : undefined,
				},
			},
			children,
		),
	);
};

/** @component React Components */
export const Marquee: FC<MarqueeProps> =
	findModuleExport((e: Export) => e?.toString && e.toString().includes('.Marquee') && e.toString().includes('--fade-length')) ?? FallbackMarquee;
