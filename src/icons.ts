/**
 * Toolbar icons: 24×24 SVG content drawn with `currentColor`. Register more with `Yahe.defineIcon()`.
 * Values are either SVG child markup (paths, text, ...) or a complete `<svg>` element.
 */
const S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const T = 'fill="currentColor" font-family="Georgia,\'Times New Roman\',serif" text-anchor="middle"';

export const ICONS: Record<string, string> = {
  bold: `<path ${S} stroke-width="2.4" d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>`,
  italic: `<path ${S} d="M10 5h8M6 19h8M14 5l-4 14"/>`,
  underline: `<path ${S} d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14"/>`,
  strikeThrough: `<path ${S} d="M4 12h16M16.5 7.5C16 5.8 14.3 5 12 5c-2.8 0-4.5 1.3-4.5 3.2 0 1.4.9 2.3 2.4 2.8M8 16.3c.6 1.8 2.3 2.7 4.3 2.7 2.8 0 4.7-1.3 4.7-3.4 0-.6-.1-1.1-.4-1.6"/>`,
  subscript: `<path ${S} d="M4 6l8 10M12 6l-8 10"/><path ${S} stroke-width="1.6" d="M15.5 15.5c.3-.9 1.1-1.5 2-1.5 1.1 0 2 .8 2 1.8 0 1.6-4 2.4-4 4.7h4"/>`,
  superscript: `<path ${S} d="M4 8l8 10M12 8l-8 10"/><path ${S} stroke-width="1.6" d="M15.5 5.5c.3-.9 1.1-1.5 2-1.5 1.1 0 2 .8 2 1.8 0 1.6-4 2.4-4 4.7h4"/>`,
  textColor: `<path ${S} d="M7 16L12 4l5 12M8.7 12h6.6"/><rect x="4" y="18.5" width="16" height="3" rx="1" fill="currentColor" class="yahe-icon-swatch"/>`,
  backgroundColor: `<path ${S} d="M14.5 4.5l5 5-7.5 7.5H7v-5z M5 17l-1.5 1.5"/><rect x="4" y="19" width="16" height="2.5" rx="1" fill="currentColor" class="yahe-icon-swatch"/>`,
  paragraphFormat: `<path ${S} d="M13 4v16M17 4v16M19 4H10.5a4.5 4.5 0 0 0 0 9H13"/>`,
  fontSize: `<path ${S} d="M3 19l5-13 5 13M4.8 14.5h6.4M14 19l3.5-9 3.5 9M15.2 16h4.6"/>`,
  fontFamily: `<text ${T} x="12" y="18" font-size="17" font-style="italic">F</text>`,
  align: `<path ${S} d="M4 6h16M4 10h10M4 14h16M4 18h10"/>`,
  alignLeft: `<path ${S} d="M4 6h16M4 10h10M4 14h16M4 18h10"/>`,
  alignCenter: `<path ${S} d="M4 6h16M7 10h10M4 14h16M7 18h10"/>`,
  alignRight: `<path ${S} d="M4 6h16M10 10h10M4 14h16M10 18h10"/>`,
  alignJustify: `<path ${S} d="M4 6h16M4 10h16M4 14h16M4 18h16"/>`,
  formatOL: `<path ${S} d="M10 6h10M10 12h10M10 18h10"/><path ${S} stroke-width="1.5" d="M4 4.5l1.5-1v5M3.8 13.5c.2-.7.8-1 1.4-1 .8 0 1.3.5 1.3 1.1 0 1-2.7 1.6-2.7 3.4h2.8"/>`,
  formatUL: `<path ${S} d="M10 6h10M10 12h10M10 18h10"/><circle cx="5" cy="6" r="1.5" fill="currentColor"/><circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="5" cy="18" r="1.5" fill="currentColor"/>`,
  indent: `<path ${S} d="M4 5h16M11 10h9M11 14h9M4 19h16M4 9l3 3-3 3"/>`,
  outdent: `<path ${S} d="M4 5h16M11 10h9M11 14h9M4 19h16M7 9l-3 3 3 3"/>`,
  quote: `<path fill="currentColor" d="M5 18c-.6 0-1-.4-1-1v-4.5C4 8.4 6 5.8 9.5 5l.5 1.5C8 7.3 7 8.8 7 10.5h2c.6 0 1 .4 1 1V17c0 .6-.4 1-1 1zm9 0c-.6 0-1-.4-1-1v-4.5c0-4.1 2-6.7 5.5-7.5l.5 1.5c-2 .8-3 2.3-3 4h2c.6 0 1 .4 1 1V17c0 .6-.4 1-1 1z"/>`,
  insertLink: `<path ${S} d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>`,
  linkOpen: `<path ${S} d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>`,
  linkEdit: `<path ${S} d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4"/>`,
  linkRemove: `<path ${S} d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M3 3l18 18"/>`,
  insertImage: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><circle ${S} cx="9" cy="9.5" r="1.8"/><path ${S} d="M21 16l-5-5-9 9"/>`,
  imageRemove: `<path ${S} d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>`,
  imageAlt: `<path ${S} d="M4 19l4.5-12h1L14 19M5.8 15h6.4M16 7h4M16 11h4M16 15h4M16 19h4"/>`,
  insertVideo: `<rect ${S} x="3" y="5" width="18" height="14" rx="2"/><path ${S} d="M10 9.5v5l4.5-2.5z"/>`,
  imageCaption: `<rect ${S} x="4" y="3" width="16" height="11" rx="1"/><path ${S} d="M4 18h16M7 21h10"/>`,
  imageAlignLeft: `<rect ${S} x="3" y="5" width="9" height="8" rx="1"/><path ${S} d="M15 6h6M15 10h6M3 17h18M3 20h12"/>`,
  imageAlignCenter: `<rect ${S} x="7.5" y="4" width="9" height="8" rx="1"/><path ${S} d="M3 16h18M6 20h12"/>`,
  imageAlignRight: `<rect ${S} x="12" y="5" width="9" height="8" rx="1"/><path ${S} d="M3 6h6M3 10h6M3 17h18M9 20h12"/>`,
  insertTable: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><path ${S} d="M3 10h18M3 15h18M9 4v16M15 4v16"/>`,
  tableHeader: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><path fill="currentColor" d="M4 5h16v5H4z"/><path ${S} d="M3 15h18M9 10v10M15 10v10"/>`,
  tableRemove: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><path ${S} d="M9 9l6 6M15 9l-6 6"/>`,
  tableRows: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><path ${S} d="M3 9.5h18M3 14.5h18"/>`,
  tableColumns: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><path ${S} d="M9 4v16M15 4v16"/>`,
  tableStyle: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><path fill="currentColor" opacity=".35" d="M4 10h16v5H4z"/><path ${S} d="M3 10h18M3 15h18"/>`,
  tableCells: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><path fill="currentColor" opacity=".35" d="M9 10h6v5H9z"/><path ${S} d="M3 10h18M3 15h18M9 4v16M15 4v16"/>`,
  tableCellVerticalAlign: `<path ${S} d="M12 3v6M9 6l3 3 3-3M12 21v-6M9 18l3-3 3 3M4 12h16"/>`,
  tableCellHorizontalAlign: `<path ${S} d="M3 12h6M6 9l3 3-3 3M21 12h-6M18 9l-3 3 3 3M12 4v16"/>`,
  tableCellStyle: `<rect ${S} x="5" y="5" width="14" height="14" rx="1.5"/><path fill="currentColor" opacity=".35" d="M6 6h12v12H6z"/>`,
  specialCharacters: `<path ${S} d="M5 19h4v-2.2A6.5 6.5 0 0 1 12 5a6.5 6.5 0 0 1 3 11.8V19h4"/>`,
  insertHR: `<path ${S} d="M3 12h18"/><path ${S} opacity=".45" d="M6 6h12M6 18h12"/>`,
  clearFormatting: `<path ${S} d="M6 5h12M12 5l-3.5 14M15 14l6 6M21 14l-6 6"/>`,
  selectAll: `<path ${S} stroke-dasharray="2.5 2.5" d="M4 4h16v16H4z"/><path ${S} d="M8 9h8M8 12h8M8 15h5"/>`,
  html: `<path ${S} d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>`,
  fullscreen: `<path ${S} d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>`,
  fullscreenExit: `<path ${S} d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>`,
  undo: `<path ${S} d="M9 14L4 9l5-5"/><path ${S} d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>`,
  redo: `<path ${S} d="M15 14l5-5-5-5"/><path ${S} d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>`,
  print: `<path ${S} d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/>`,
  remove: `<path ${S} d="M6 6l12 12M18 6L6 18"/>`,
  check: `<path ${S} d="M5 12.5l4.5 4.5L19 7"/>`,
  insertFile: `<path ${S} d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>`,
  upload: `<path ${S} d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>`,
  more: `<circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/>`,
  caret: `<path ${S} d="M7 10l5 5 5-5"/>`,
};

/** Returns a complete <svg> element string for an icon name (or the markup itself if it is already an svg). */
export function iconSvg(markup: string | undefined, className = 'yahe-icon'): string {
  if (!markup) {
    return '';
  }
  if (/^\s*<svg[\s>]/i.test(markup)) {
    return markup;
  }
  return `<svg class="${className}" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">${markup}</svg>`;
}
