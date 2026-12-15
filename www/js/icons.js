/* SVG icon set (24x24, stroke based, currentColor). */
(function () {
  'use strict';
  const S = (body, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;
  const I = {
    hull: S('<path d="M12 2.5l7.5 3v6c0 4.6-3.2 8.3-7.5 10-4.3-1.7-7.5-5.4-7.5-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
    credits: S('<path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/><path d="M14.6 9.2a3.2 3.2 0 1 0 0 5.6"/>'),
    wave: S('<path d="M3 17l4-4 3 3 5-6 6 6"/><path d="M3 7h4M10 5h4M17 7h4"/>'),
    pause: S('<rect x="6.5" y="5" width="3.6" height="14" rx="1"/><rect x="13.9" y="5" width="3.6" height="14" rx="1"/>'),
    play: S('<path d="M7 4.5v15l12-7.5z"/>'),
    ff1: S('<path d="M8 5v14l10-7z"/>'),
    ff2: S('<path d="M3.5 5v14l8.5-7zM12 5v14l8.5-7z"/>'),
    ff3: S('<path d="M2 6v12l6-6zM9 6v12l6-6zM16 6v12l6-6z"/>'),
    settings: S('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
    star: S('<path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="currentColor"/>'),
    starO: S('<path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/>'),
    lock: S('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    sell: S('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>'),
    up: S('<path d="M12 20V6M6 12l6-6 6 6"/><path d="M5 3.5h14"/>'),
    target: S('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>'),
    orbital: S('<path d="M12 2v9"/><path d="M8.5 7.5L12 11l3.5-3.5"/><circle cx="12" cy="17" r="4.5"/><path d="M5 17h-2.5M21.5 17H19"/>'),
    stasis: S('<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="M9.5 3.8L12 6.3l2.5-2.5M9.5 20.2L12 17.7l2.5 2.5"/>'),
    overdrive: S('<path d="M13.5 2.5L5 13.5h6.5L10 21.5l8.5-11H12z" fill="currentColor" fill-opacity=".2"/>'),
    tech: S('<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8 7.5l3 8M16 7.5l-3 8M8.5 6h7"/>'),
    databank: S('<ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v13c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-13"/><path d="M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3"/>'),
    back: S('<path d="M15 5l-7 7 7 7"/>'),
    close: S('<path d="M6 6l12 12M18 6L6 18"/>'),
    retry: S('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/>'),
    home: S('<path d="M3.5 11L12 3.5l8.5 7.5"/><path d="M6 9.5V20h12V9.5"/>'),
    music: S('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
    sfx: S('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    skull: S('<path d="M12 3a7.5 7.5 0 0 0-7.5 7.5c0 2.6 1.3 4.3 3 5.4V19h9v-3.1c1.7-1.1 3-2.8 3-5.4A7.5 7.5 0 0 0 12 3z"/><circle cx="9" cy="11" r="1.7" fill="currentColor"/><circle cx="15" cy="11" r="1.7" fill="currentColor"/><path d="M10 19v2M14 19v2"/>'),
    incoming: S('<path d="M4 12h12M11 6l6 6-6 6"/><path d="M20 4v16"/>'),
    endless: S('<path d="M6.5 8.5c-2 0-3.5 1.6-3.5 3.5s1.5 3.5 3.5 3.5c3.5 0 7.5-7 11-7 2 0 3.5 1.6 3.5 3.5s-1.5 3.5-3.5 3.5c-3.5 0-7.5-7-11-7z"/>'),
    shield: S('<path d="M12 2.5l7.5 3v6c0 4.6-3.2 8.3-7.5 10-4.3-1.7-7.5-5.4-7.5-10v-6z"/>'),
    armor: S('<path d="M4 6l8-3 8 3-1 9-7 6-7-6z"/><path d="M8 9h8M8 13h8"/>'),
    eye: S('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    speed: S('<path d="M4 14a8 8 0 0 1 16 0"/><path d="M12 14l4-5"/><path d="M3 18h18"/>'),
    range: S('<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="2"/>'),
    damage: S('<path d="M14.5 3l-8 10h5l-2 8 8-10h-5z"/>'),
    rate: S('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2.5h6"/>'),
    check: S('<path d="M5 12.5l4.5 4.5L19 7"/>'),
    info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    trophy: S('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6"/>'),
    hero: S('<path d="M2.5 12L10 8.5l11.5 3.5L10 15.5z"/><path d="M7 9.8L5.5 5h3l3 4.5M7 14.2L5.5 19h3l3-4.5"/>'),
  };
  window.ICONS = I;
  window.icon = (name, cls = '') => `<span class="ic ${cls}">${I[name] || ''}</span>`;
})();
