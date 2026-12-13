import { Link, useLocation } from 'react-router-dom';
import { MenuIcon } from 'lucide-react';
import { NavIcon } from '../ui/NavIcon';
import { adminNav, studentNav, getSessionUser, isItemActive, offersFontGroups } from './navigation';
import { useFontGroupSettings } from '../features/fontGroups/fontGroups';

// Phone-only bottom tab bar (hidden from 768px up, where the sidebar / drawer
// is used). "Menu" opens the same drawer as the hamburger button.
const STUDENT_TABS = [['/dashboard', 'Home'], ['/typing-exam', 'Typing'], ['/english-steno', 'Steno'], ['/my-tests', 'Results']];
const ADMIN_TABS = [['/admin', 'Home'], ['/admin/students', 'Students'], ['/admin/content', 'Tests'], ['/admin/results', 'Results']];

function TabBar({ tabs, items, onMenu }) {
  const { pathname, search } = useLocation();
  const list = tabs
    .map(([to, label]) => { const item = items.find((i) => i.to === to); return item && { ...item, label }; })
    .filter(Boolean);
  return (
    <nav className="nd app-tabbar" aria-label="Quick navigation">
      {list.map((item) => {
        const active = isItemActive(item, pathname, search);
        return (
          <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined} className={`app-tab ${active ? 'is-active' : ''}`}>
            <NavIcon name={item.icon} className="h-5 w-5" />
            <span>{item.label}</span>
          </Link>
        );
      })}
      <button type="button" onClick={onMenu} className="app-tab">
        <MenuIcon className="h-5 w-5" aria-hidden="true" />
        <span>Menu</span>
      </button>
    </nav>
  );
}

export function StudentTabBar({ onMenu }) {
  const user = getSessionUser();
  const { isActive } = useFontGroupSettings();
  const items = studentNav.filter((i) => (!i.visible || i.visible(user)) && offersFontGroups(i, isActive));
  return <TabBar tabs={STUDENT_TABS} items={items} onMenu={onMenu} />;
}

export function AdminTabBar({ onMenu }) {
  const user = getSessionUser();
  const items = adminNav.filter((i) => !i.visible || i.visible(user));
  return <TabBar tabs={ADMIN_TABS} items={items} onMenu={onMenu} />;
}
