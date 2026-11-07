import type { CSSProperties } from 'react';

/** Icons available in <IconSprite>. Each maps to the symbol id `i-<name>`. */
export type IconName =
  | 'check' | 'arrow' | 'menu' | 'close' | 'flag' | 'book' | 'layers' | 'compass' | 'grad' | 'bulb'
  | 'swap' | 'file' | 'target' | 'chat' | 'cal' | 'up' | 'award' | 'brief' | 'users' | 'shield'
  | 'globe' | 'spark' | 'plus';

/** Decorative sprite icon. Renders the same markup as the legacy page: <svg class="ico"><use href="#i-name"/></svg>. */
export function Icon({ name, style }: { name: IconName; style?: CSSProperties }) {
  return (
    <svg className="ico" aria-hidden="true" style={style}>
      <use href={`#i-${name}`} />
    </svg>
  );
}

/** Generic person glyph used inside avatar circles (symbol `p-user`). */
export function UserGlyph() {
  return (
    <svg aria-hidden="true">
      <use href="#p-user" />
    </svg>
  );
}
