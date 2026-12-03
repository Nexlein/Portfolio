/**
 * Legal page: the text is rendered at build time (legal.html, src/pages/legal/blocks.ts); this adds the nav and the
 * switch that stops the audience measurement in this browser (src/core/analytics.ts).
 */
import { analyticsOff, initAnalytics, setAnalyticsOff } from '@/core/analytics';
import { initNav } from '@/components/Nav/Nav';
import { boot } from '@/ui/boot';

/** Words the build wrote into the page, in its language (the hidden #opt-out-* spans). */
const words = (id: 'stop' | 'resume' | 'stopped') => document.getElementById(`opt-out-${id}`)?.textContent ?? '';

/**
 * The switch shows the stored choice, and a click flips it. The status line (role="status") says when visits are no
 * longer counted. It stays hidden without JavaScript: no script, no measurement, nothing to refuse.
 */
function initOptOut(): void {
    const box = document.getElementById('opt-out');
    const button = document.getElementById('opt-out-toggle');
    const status = document.getElementById('opt-out-status');
    if (!box || !button || !status) return;

    const show = () => {
        const off = analyticsOff(); // read back, not assumed: blocked storage keeps it off
        button.textContent = words(off ? 'resume' : 'stop');
        status.textContent = off ? words('stopped') : '';
    };
    button.addEventListener('click', () => {
        setAnalyticsOff(!analyticsOff());
        show();
    });
    show();
    box.hidden = false;
}

boot(initAnalytics, initNav, initOptOut);
