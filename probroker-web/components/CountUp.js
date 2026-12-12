'use client';

import { useEffect, useRef, useState } from 'react';

// Counts from 0 up to `to` the first time it scrolls into view. The server renders the
// final number, so crawlers and no-JS visitors see the real value; reduced-motion users skip the count.
export default function CountUp({ to, prefix = '', suffix = '', duration = 1600 }) {
  const ref = useRef(null);
  const [n, setN] = useState(to);

  useEffect(() => {
    const el = ref.current;
    if (!el || !to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        setN(Math.round(to * (1 - Math.pow(1 - t, 3))));
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      setN(0);
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}{n.toLocaleString('en-IN')}{suffix}
    </span>
  );
}
