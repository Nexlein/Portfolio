// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { placeHash } from './Nav';

/** A page of sections, each `[top, bottom]` on a screen 800px tall (its middle at 400). */
function page(sections: Record<string, [number, number]>, hash = '') {
    document.body.innerHTML = `<main>${Object.keys(sections)
        .map((id) => `<section id="${id}"></section>`)
        .join('')}</main>`;
    for (const [id, [top, bottom]] of Object.entries(sections))
        vi.spyOn(document.getElementById(id)!, 'getBoundingClientRect').mockReturnValue({ top, bottom } as DOMRect);
    history.replaceState(null, '', `/${hash}`);
}

describe('placeHash: where the other language should open', () => {
    beforeEach(() => vi.stubGlobal('innerHeight', 800));
    afterEach(() => vi.unstubAllGlobals());

    it('is the section across the middle of the screen', () => {
        page({ top: [-2000, -1200], work: [-1200, 300], path: [300, 1400] });
        expect(placeHash()).toBe('#path');
    });

    it('beats an older #target the visitor has scrolled away from', () => {
        page({ top: [-2000, -1200], work: [-1200, 500], path: [500, 1400] }, '#path');
        expect(placeHash()).toBe('#work');
    });

    it('is nothing on the first section, the top of the page, even with a #target in the address', () => {
        page({ top: [0, 800], work: [800, 2000] }, '#work');
        expect(placeHash()).toBe('');
    });

    it("is the address's own #target on a page without sections, or between them", () => {
        page({}, '#main');
        expect(placeHash()).toBe('#main');
        page({ top: [-3000, -2000], contact: [-2000, 0] }, '#contact');
        expect(placeHash()).toBe('#contact');
        page({});
        expect(placeHash()).toBe('');
    });
});
