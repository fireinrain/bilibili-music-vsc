import { html } from '../i18nHtml';

export type IconName =
  | 'play'
  | 'pause'
  | 'next'
  | 'prev'
  | 'shuffle'
  | 'repeat'
  | 'repeatOne'
  | 'volume'
  | 'mute'
  | 'search'
  | 'heart'
  | 'comment'
  | 'list'
  | 'settings'
  | 'trash'
  | 'edit'
  | 'download'
  | 'plus'
  | 'close'
  | 'chevronUp'
  | 'chevronDown'
  | 'chevronLeft'
  | 'chevronRight'
  | 'qr'
  | 'logout'
  | 'music'
  | 'refresh'
  | 'sleep'
  | 'check';

type IconShape =
  | { kind: 'path'; d: string }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; rx?: number };

const ICONS: Record<IconName, IconShape[]> = {
  play: [{ kind: 'path', d: 'M6 4l14 8-14 8V4z' }],
  pause: [
    { kind: 'rect', x: 6, y: 4, width: 4, height: 16, rx: 1 },
    { kind: 'rect', x: 14, y: 4, width: 4, height: 16, rx: 1 },
  ],
  next: [
    { kind: 'path', d: 'M6 4l10 8-10 8V4z' },
    { kind: 'line', x1: 20, y1: 5, x2: 20, y2: 19 },
  ],
  prev: [
    { kind: 'path', d: 'M18 20L8 12l10-8v16z' },
    { kind: 'line', x1: 4, y1: 5, x2: 4, y2: 19 },
  ],
  shuffle: [
    { kind: 'path', d: 'M16 3h5v5' },
    { kind: 'path', d: 'M4 20L21 3' },
    { kind: 'path', d: 'M21 16v5h-5' },
    { kind: 'path', d: 'M15 15l6 6' },
    { kind: 'path', d: 'M4 4l5 5' },
  ],
  repeat: [
    { kind: 'path', d: 'M17 1l4 4-4 4' },
    { kind: 'path', d: 'M3 11V9a4 4 0 014-4h14' },
    { kind: 'path', d: 'M7 23l-4-4 4-4' },
    { kind: 'path', d: 'M21 13v2a4 4 0 01-4 4H3' },
  ],
  repeatOne: [
    { kind: 'path', d: 'M17 1l4 4-4 4' },
    { kind: 'path', d: 'M3 11V9a4 4 0 014-4h14' },
    { kind: 'path', d: 'M7 23l-4-4 4-4' },
    { kind: 'path', d: 'M21 13v2a4 4 0 01-4 4H3' },
    { kind: 'path', d: 'M11 10h1v4' },
  ],
  volume: [
    { kind: 'path', d: 'M11 5L6 9H2v6h4l5 4V5z' },
    { kind: 'path', d: 'M15.5 8.5a5 5 0 010 7' },
  ],
  mute: [
    { kind: 'path', d: 'M11 5L6 9H2v6h4l5 4V5z' },
    { kind: 'line', x1: 23, y1: 9, x2: 17, y2: 15 },
    { kind: 'line', x1: 17, y1: 9, x2: 23, y2: 15 },
  ],
  search: [
    { kind: 'circle', cx: 11, cy: 11, r: 8 },
    { kind: 'line', x1: 21, y1: 21, x2: 16.65, y2: 16.65 },
  ],
  heart: [
    {
      kind: 'path',
      d: 'M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 000-7.8z',
    },
  ],
  comment: [
    {
      kind: 'path',
      d: 'M21 11.5a8.4 8.4 0 01-8.4 8.4 8.5 8.5 0 01-3.9-1L3 21l1.9-5.2A8.4 8.4 0 013 11.5 8.4 8.4 0 0111.5 3h.5A8.5 8.5 0 0121 11.5z',
    },
  ],
  list: [
    { kind: 'line', x1: 8, y1: 6, x2: 21, y2: 6 },
    { kind: 'line', x1: 8, y1: 12, x2: 21, y2: 12 },
    { kind: 'line', x1: 8, y1: 18, x2: 21, y2: 18 },
    { kind: 'line', x1: 3, y1: 6, x2: 3.01, y2: 6 },
    { kind: 'line', x1: 3, y1: 12, x2: 3.01, y2: 12 },
    { kind: 'line', x1: 3, y1: 18, x2: 3.01, y2: 18 },
  ],
  settings: [
    { kind: 'line', x1: 4, y1: 21, x2: 4, y2: 14 },
    { kind: 'line', x1: 4, y1: 10, x2: 4, y2: 3 },
    { kind: 'line', x1: 12, y1: 21, x2: 12, y2: 12 },
    { kind: 'line', x1: 12, y1: 8, x2: 12, y2: 3 },
    { kind: 'line', x1: 20, y1: 21, x2: 20, y2: 16 },
    { kind: 'line', x1: 20, y1: 12, x2: 20, y2: 3 },
    { kind: 'line', x1: 1, y1: 14, x2: 7, y2: 14 },
    { kind: 'line', x1: 9, y1: 8, x2: 15, y2: 8 },
    { kind: 'line', x1: 17, y1: 16, x2: 23, y2: 16 },
  ],
  trash: [
    { kind: 'path', d: 'M3 6h18' },
    { kind: 'path', d: 'M8 6V4h8v2' },
    { kind: 'path', d: 'M19 6l-1 15H6L5 6' },
    { kind: 'line', x1: 10, y1: 11, x2: 10, y2: 17 },
    { kind: 'line', x1: 14, y1: 11, x2: 14, y2: 17 },
  ],
  edit: [
    { kind: 'path', d: 'M12 20h9' },
    { kind: 'path', d: 'M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z' },
  ],
  download: [
    { kind: 'path', d: 'M12 3v12' },
    { kind: 'path', d: 'M7 10l5 5 5-5' },
    { kind: 'path', d: 'M5 21h14' },
  ],
  plus: [
    { kind: 'line', x1: 12, y1: 5, x2: 12, y2: 19 },
    { kind: 'line', x1: 5, y1: 12, x2: 19, y2: 12 },
  ],
  close: [
    { kind: 'line', x1: 18, y1: 6, x2: 6, y2: 18 },
    { kind: 'line', x1: 6, y1: 6, x2: 18, y2: 18 },
  ],
  chevronUp: [{ kind: 'path', d: 'M18 15l-6-6-6 6' }],
  chevronDown: [{ kind: 'path', d: 'M6 9l6 6 6-6' }],
  chevronLeft: [{ kind: 'path', d: 'M15 18l-6-6 6-6' }],
  chevronRight: [{ kind: 'path', d: 'M9 18l6-6-6-6' }],
  qr: [
    { kind: 'rect', x: 3, y: 3, width: 7, height: 7 },
    { kind: 'rect', x: 14, y: 3, width: 7, height: 7 },
    { kind: 'rect', x: 3, y: 14, width: 7, height: 7 },
    { kind: 'path', d: 'M14 14h3v3h-3z' },
    { kind: 'path', d: 'M20 14v3' },
    { kind: 'path', d: 'M14 20h3' },
    { kind: 'path', d: 'M20 20h1' },
  ],
  logout: [
    { kind: 'path', d: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4' },
    { kind: 'path', d: 'M16 17l5-5-5-5' },
    { kind: 'line', x1: 21, y1: 12, x2: 9, y2: 12 },
  ],
  music: [
    { kind: 'path', d: 'M9 18V5l12-2v13' },
    { kind: 'circle', cx: 6, cy: 18, r: 3 },
    { kind: 'circle', cx: 18, cy: 16, r: 3 },
  ],
  refresh: [
    { kind: 'path', d: 'M23 4v6h-6' },
    { kind: 'path', d: 'M1 20v-6h6' },
    { kind: 'path', d: 'M3.5 9a9 9 0 0114.9-3.4L23 10' },
    { kind: 'path', d: 'M1 14l4.6 4.4A9 9 0 0020.5 15' },
  ],
  sleep: [{ kind: 'path', d: 'M12 3a9 9 0 109 9c0-.5 0-1-.1-1.5A7 7 0 0112 3z' }],
  check: [{ kind: 'path', d: 'M20 6L9 17l-5-5' }],
};

export function Icon(props: { name: IconName; size?: number }) {
  return html`<svg
    class="bm-icon"
    width=${props.size ?? 16}
    height=${props.size ?? 16}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    ${ICONS[props.name].map((shape) => renderShape(shape))}
  </svg>`;
}

function renderShape(shape: IconShape) {
  switch (shape.kind) {
    case 'path':
      return html`<path d=${shape.d} />`;
    case 'circle':
      return html`<circle cx=${shape.cx} cy=${shape.cy} r=${shape.r} />`;
    case 'line':
      return html`<line x1=${shape.x1} y1=${shape.y1} x2=${shape.x2} y2=${shape.y2} />`;
    case 'rect':
      return html`<rect
        x=${shape.x}
        y=${shape.y}
        width=${shape.width}
        height=${shape.height}
        rx=${shape.rx ?? 0}
      />`;
  }
}
