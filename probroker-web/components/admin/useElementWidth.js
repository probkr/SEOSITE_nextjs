'use client';

import { useEffect, useRef, useState } from 'react';

// Width of an element, kept up to date. Admin lists use it to choose columns from their own
// width (a docked side panel can halve it) instead of the screen's.
export default function useElementWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}
