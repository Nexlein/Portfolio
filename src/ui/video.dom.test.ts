// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pauseMotion } from './motion';
import { playVideosWhenVisible } from './video';

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void;

let callback: Callback;
const observed: Element[] = [];

class FakeIntersectionObserver {
    constructor(cb: Callback) {
        callback = cb;
    }
    observe(el: Element) {
        observed.push(el);
    }
}

function renderVideos(count: number): HTMLVideoElement[] {
    document.body.innerHTML = '<video></video>'.repeat(count);
    const videos = [...document.querySelectorAll('video')];
    for (const video of videos) {
        video.play = vi.fn(() => Promise.resolve());
        video.pause = vi.fn();
    }
    return videos;
}

/** The only video on the page. */
const renderVideo = () => renderVideos(1)[0]!;

function mockReducedMotion(reduce: boolean) {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
        matches: reduce,
        addEventListener() {}
    } as unknown as MediaQueryList);
}

describe('playVideosWhenVisible', () => {
    beforeEach(() => {
        vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
        mockReducedMotion(false);
    });

    afterEach(() => {
        pauseMotion(false);
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        observed.length = 0;
    });

    it('observes every video without playing any up front', () => {
        const videos = renderVideos(3);
        playVideosWhenVisible(document.body);
        expect(observed).toEqual(videos);
        for (const v of videos) expect(v.play).not.toHaveBeenCalled();
    });

    it('plays videos entering the viewport and pauses those leaving it', () => {
        const videos = renderVideos(2);
        const a = videos[0]!,
            b = videos[1]!;
        playVideosWhenVisible(document.body);

        callback([
            { target: a, isIntersecting: true },
            { target: b, isIntersecting: false }
        ]);
        expect(a.play).toHaveBeenCalledOnce();
        expect(b.pause).toHaveBeenCalledOnce();
        expect(b.play).not.toHaveBeenCalled();
    });

    it('never autoplays with reduced motion', () => {
        mockReducedMotion(true);
        renderVideos(2);
        playVideosWhenVisible(document.body);
        expect(observed).toHaveLength(0);
    });

    it('stops autoplaying once reduced motion is asked for during the visit', () => {
        const a = renderVideo();
        playVideosWhenVisible(document.body);
        mockReducedMotion(true);
        callback([{ target: a, isIntersecting: true }]);
        expect(a.play).not.toHaveBeenCalled();
        expect(a.pause).toHaveBeenCalledOnce();
    });

    it('stops the videos on screen while animations are paused, and plays them again once the pause is lifted', () => {
        const a = renderVideo();
        playVideosWhenVisible(document.body);
        callback([{ target: a, isIntersecting: true }]);
        expect(a.play).toHaveBeenCalledOnce();
        pauseMotion(true);
        expect(a.pause).toHaveBeenCalledOnce();
        callback([{ target: a, isIntersecting: true }]); // back on screen during the pause: it stays stopped
        expect(a.play).toHaveBeenCalledOnce();
        pauseMotion(false);
        expect(a.play).toHaveBeenCalledTimes(2);
    });

    it('leaves a video the visitor paused alone when it comes back on screen', () => {
        const a = renderVideo();
        a.pause = vi.fn(() => a.dispatchEvent(new Event('pause')));
        playVideosWhenVisible(document.body);
        a.dispatchEvent(new Event('pause')); // the visitor pressed pause
        callback([{ target: a, isIntersecting: true }]);
        expect(a.play).not.toHaveBeenCalled();
        a.dispatchEvent(new Event('play')); // and play again
        callback([{ target: a, isIntersecting: true }]);
        expect(a.play).toHaveBeenCalledOnce();
    });

    it('starts again a video it paused itself', () => {
        const a = renderVideo();
        a.pause = vi.fn(() => a.dispatchEvent(new Event('pause')));
        playVideosWhenVisible(document.body);
        callback([{ target: a, isIntersecting: false }]);
        callback([{ target: a, isIntersecting: true }]);
        expect(a.play).toHaveBeenCalledOnce();
    });

    it('ignores a refused play() (the poster stays)', async () => {
        const a = renderVideo();
        a.play = vi.fn(() => Promise.reject(new DOMException('NotAllowedError')));
        playVideosWhenVisible(document.body);
        callback([{ target: a, isIntersecting: true }]);
        expect(a.play).toHaveBeenCalledOnce();
        await new Promise((resolve) => setTimeout(resolve)); // a rejection nobody caught would fail the run from here
    });
});
