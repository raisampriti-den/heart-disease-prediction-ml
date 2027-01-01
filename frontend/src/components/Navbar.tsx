import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BeatingHeartIcon } from './BeatingHeartIcon';

export type PageId =
  | 'home'
  | 'clinical'
  | 'mri'
  | 'combined'
  | 'performance'
  | 'methodology'
  | 'about';

interface NavbarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
}

const NAV_ITEMS: Array<{ id: PageId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'clinical', label: 'Clinical' },
  { id: 'mri', label: 'MRI' },
  { id: 'combined', label: 'Report' },
  { id: 'performance', label: 'Performance' },
  { id: 'methodology', label: 'Methodology' },
  { id: 'about', label: 'About' },
];

export function Navbar({ activePage, onNavigate }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleSelect = (page: PageId) => {
    onNavigate(page);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF7F4]/95 border-b border-[#E5DBD1] no-print">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6 lg:gap-8">
        {/* Zone 1: Brand wordmark + signature beating heart emblem */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="inline-flex items-center gap-2.5 text-lg font-display font-semibold tracking-tight text-[#0D1B2A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EE6F68] rounded-lg"
        >
          <BeatingHeartIcon size={24} tone="coral" />
          <span>CardioVision</span>
        </button>

        {/* Zone 2: Clean single-line typography navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#3D5673]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4D9E9B] rounded ${
                  isActive
                    ? 'text-[#0D1B2A] font-semibold'
                    : 'text-[#4C6278] hover:text-[#0D1B2A]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="block h-[2px] w-full rounded-full bg-[#EE6F68] mt-0.5"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('clinical')}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2 rounded-full text-xs font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EE6F68]"
          >
            Analyze Now
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#0D1B2A] hover:bg-[#F2EBE4] transition-colors cursor-pointer"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-[#E5DBD1] bg-[#FDFBFA] px-5 py-4 flex flex-col gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`text-left px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#FCEBEF] text-[#0D1B2A] font-semibold'
                    : 'text-[#3D5673] hover:bg-[#F2EBE4]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleSelect('clinical')}
            className="mt-2 px-4 py-3 rounded-xl text-sm font-semibold text-white bg-[#0D1B2A] text-center cursor-pointer"
          >
            Analyze Now
          </button>
        </nav>
      )}
    </header>
  );
}
