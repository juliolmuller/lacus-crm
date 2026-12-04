export interface Rect {
  bottom: number;
  height: number;
  left: number;
  right: number;
  top: number;
  width: number;
}

interface Size {
  height: number;
  width: number;
}

interface Options {
  align?: 'end' | 'start';
  gap?: number;
  margin?: number;
}

export interface MenuPlacement {
  left: number;
  maxHeight?: number;
  side: 'bottom' | 'top';
  top: number;
}

/**
 * Position (fixed) of a menu relative to the button: below by default, flips
 * upward if there is no room and never leaves the window.
 */
export function placeMenu(
  anchor: Rect,
  menu: Size,
  viewport: Size,
  { align = 'end', gap = 4, margin = 8 }: Options = {},
): MenuPlacement {
  const spaceBelow = viewport.height - margin - (anchor.bottom + gap);
  const spaceAbove = anchor.top - gap - margin;
  const side = menu.height > spaceBelow && spaceAbove > spaceBelow ? 'top' : 'bottom';
  const space = Math.max(0, side === 'bottom' ? spaceBelow : spaceAbove);
  const fits = menu.height <= space;
  const height = fits ? menu.height : space;
  const top = side === 'bottom' ? anchor.bottom + gap : anchor.top - gap - height;

  const wanted = align === 'end' ? anchor.right - menu.width : anchor.left;
  const maxLeft = Math.max(margin, viewport.width - margin - menu.width);
  const left = Math.min(Math.max(wanted, margin), maxLeft);

  return fits ? { left, top, side } : { left, top: Math.max(top, margin), maxHeight: space, side };
}
