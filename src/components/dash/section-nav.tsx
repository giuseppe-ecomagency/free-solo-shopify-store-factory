"use client";
import { useEffect, useState } from "react";

/** Sticky in-page navigation with scroll-spy (keeps every section rendered: deep links like #qa keep working). */
export function SectionNav({ items }: { items: { id: string; label: string; badge?: string }[] }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive(vis.target.id);
    }, { rootMargin: "-120px 0px -55% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label="Sezioni del progetto" className="sticky top-14 z-30 -mx-4 border-b border-border bg-bg/85 px-4 backdrop-blur-md md:-mx-8 md:px-8">
      <ul className="scrollbar-thin flex gap-1 overflow-x-auto">
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} aria-current={active === i.id ? "location" : undefined}
              className={`relative inline-flex h-11 items-center gap-1.5 whitespace-nowrap px-3 text-[13px] font-medium no-underline transition-colors ${active === i.id ? "text-fg after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent" : "text-muted hover:text-fg"}`}>
              {i.label}{i.badge ? <span className="badge !h-[18px] !px-1.5 !text-[11px]">{i.badge}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
