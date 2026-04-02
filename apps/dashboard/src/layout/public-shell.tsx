import { Menu, SquareArrowOutUpRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

const publicNavItems = [
  { to: '/', label: 'ثبت روایت' },
  { to: '/archive', label: 'آرشیو روایت‌ها' },
  { to: '/admin/login', label: 'ورود مدیران' },
];

export function PublicShell() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [menuOpen]);

  return (
    <div className="public-shell">
      <header className="public-header public-header-floating public-header-compact">
        <button
          aria-expanded={menuOpen}
          className="ghost-button public-menu-button is-visible"
          onClick={() => setMenuOpen((value) => !value)}
          type="button"
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>

        <nav className={`public-nav public-nav-sheet${menuOpen ? ' public-nav-open' : ''}`}>
          <div className="public-menu-title">
            <strong>ایران را روایت کن</strong>
          </div>

          {publicNavItems.map((item) => (
            <NavLink
              key={item.to}
              className={({ isActive }) =>
                `public-nav-link${isActive ? ' public-nav-link-active' : ''}`
              }
              end={item.to === '/'}
              onClick={() => setMenuOpen(false)}
              to={item.to}
            >
              <span>{item.label}</span>
              {item.to === '/admin/login' ? <SquareArrowOutUpRight size={14} /> : null}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="public-main">
        <Outlet />
      </main>
    </div>
  );
}
