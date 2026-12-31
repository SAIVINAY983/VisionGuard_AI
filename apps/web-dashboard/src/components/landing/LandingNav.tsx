import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { ENV } from '../../config/env';

const NAV_LINKS = [
  { label: 'Platform', href: '#platform' },
  { label: 'Capabilities', href: '#capabilities' },
  { label: 'Technology', href: '#technology' },
  { label: 'Performance', href: '#performance' },
];

export function VisionGuardWordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="26"
        height="26"
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path d="M1 8V1H8" stroke="#C5F467" strokeWidth="1.75" />
        <path d="M18 1H25V8" stroke="#F1F3F5" strokeWidth="1.5" strokeOpacity="0.6" />
        <path d="M25 18V25H18" stroke="#C5F467" strokeWidth="1.75" />
        <path d="M8 25H1V18" stroke="#F1F3F5" strokeWidth="1.5" strokeOpacity="0.6" />
        <rect x="8.5" y="8.5" width="9" height="9" stroke="#F1F3F5" strokeWidth="1.5" />
        <circle cx="13" cy="13" r="2.2" fill="#C5F467" />
      </svg>
      <span className="vg-display text-[17px] font-semibold tracking-tight text-[#F1F3F5]">
        VISION<span className="text-[#C5F467]">GUARD</span>
        <span className="vg-mono ml-1.5 text-[10px] font-medium tracking-widest text-[#A0A8B4] uppercase">
          AI
        </span>
      </span>
    </span>
  );
}

export function LandingNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-colors duration-200 ${
        scrolled
          ? 'border-[#F1F3F5]/12 bg-[#080B10]/95 backdrop-blur-sm'
          : 'border-[#F1F3F5]/8 bg-[#080B10]'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <a
          href="#top"
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B10]"
          aria-label="VisionGuard AI home"
        >
          <VisionGuardWordmark />
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-8 lg:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="vg-mono text-[11px] uppercase tracking-[0.14em] text-[#A0A8B4] transition-colors hover:text-[#F1F3F5] focus:outline-none focus-visible:text-[#C5F467]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <a
            href={ENV.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="vg-mono inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.12em] text-[#A0A8B4] transition-colors hover:text-[#F1F3F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
          >
            GitHub <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <Link
            to="/dashboard"
            className="vg-mono inline-flex items-center gap-1.5 bg-[#C5F467] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#080B10] transition-colors hover:bg-[#d4f98a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F1F3F5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B10]"
          >
            Launch Platform <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="vg-mobile-menu"
          aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center border border-[#F1F3F5]/15 text-[#F1F3F5] lg:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div
          id="vg-mobile-menu"
          className="border-t border-[#F1F3F5]/10 bg-[#080B10] px-5 py-6 lg:hidden"
        >
          <div className="flex flex-col gap-4">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="vg-mono border-b border-[#F1F3F5]/8 pb-3 text-xs uppercase tracking-[0.14em] text-[#F1F3F5]"
              >
                {item.label}
              </a>
            ))}
            <a
              href={ENV.githubUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="vg-mono inline-flex items-center justify-between border-b border-[#F1F3F5]/8 pb-3 text-xs uppercase tracking-[0.14em] text-[#A0A8B4]"
            >
              GitHub Repository <ArrowUpRight className="h-4 w-4" />
            </a>
            <Link
              to="/dashboard"
              onClick={() => setOpen(false)}
              className="vg-mono mt-2 inline-flex items-center justify-center gap-2 bg-[#C5F467] px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#080B10]"
            >
              Launch Platform <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
