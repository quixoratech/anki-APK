import {
  BookOpen,
  ClipboardCheck,
  Clock,
  FileArchive,
  FolderUp,
  Home,
  LayoutDashboard,
  Menu,
  ScanSearch,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import React, { useState } from 'react';

export type NavView =
  | 'landing'
  | 'dashboard'
  | 'import'
  | 'analysis'
  | 'ai'
  | 'config'
  | 'build'
  | 'artifacts'
  | 'history'
  | 'qa'
  | 'settings'
  | 'docs';

interface NavItem {
  id: NavView;
  label: string;
  shortLabel: string;
  group: 'Core' | 'Workspace' | 'System';
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'landing', label: 'Home', shortLabel: 'Home', group: 'Core', icon: Home },
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', group: 'Core', icon: LayoutDashboard },
  { id: 'import', label: 'New Project', shortLabel: 'Import', group: 'Core', icon: FolderUp },
  { id: 'analysis', label: 'Project Analysis', shortLabel: 'Analysis', group: 'Workspace', icon: ScanSearch },
  { id: 'ai', label: 'AI Repair', shortLabel: 'AI', group: 'Workspace', icon: Sparkles },
  { id: 'config', label: 'Android Config', shortLabel: 'Config', group: 'Workspace', icon: SlidersHorizontal },
  { id: 'build', label: 'Build Console', shortLabel: 'Build', group: 'Workspace', icon: Terminal },
  { id: 'artifacts', label: 'Artifacts', shortLabel: 'Artifacts', group: 'Workspace', icon: FileArchive },
  { id: 'history', label: 'History', shortLabel: 'History', group: 'System', icon: Clock },
  { id: 'qa', label: 'QA Report', shortLabel: 'QA', group: 'System', icon: ClipboardCheck },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', group: 'System', icon: Settings },
  { id: 'docs', label: 'Documentation', shortLabel: 'Docs', group: 'System', icon: BookOpen },
];

const MOBILE_TABS: NavView[] = ['dashboard', 'import', 'analysis', 'build', 'artifacts'];

interface LayoutProps {
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  activeProjectName?: string;
  children: React.ReactNode;
}

export function BrandMark() {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
        <rect width="28" height="28" rx="7" fill="#172038" stroke="#3B82F6" strokeOpacity="0.45" />
        <path d="M14 6L21 10.5V17.5L14 22L7 17.5V10.5L14 6Z" stroke="#60A5FA" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M14 11V17M11 14H17" stroke="#A78BFA" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span className="font-display font-bold tracking-normal text-slate-100 text-[15px]">ANKI APK</span>
    </span>
  );
}

export function Layout({ activeView, onNavigate, activeProjectName, children }: LayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const currentItem = NAV_ITEMS.find((i) => i.id === activeView) || NAV_ITEMS[0];

  const handleNav = (id: NavView) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#080C16] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 border-r border-slate-800/80 bg-[#0B101E] sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center border-b border-slate-800/80">
          <button
            type="button"
            onClick={() => handleNav('landing')}
            className="cursor-pointer text-left focus-visible:outline-blue-500"
            aria-label="Go to ANKI APK Home"
          >
            <BrandMark />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary navigation">
          {(['Core', 'Workspace', 'System'] as const).map((group) => (
            <div key={group}>
              <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-500">{group}</p>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-blue-500/15 text-blue-300'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                      }`}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-5 py-3.5 border-t border-slate-800/80">
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Safe static analysis & CI workflow prep. Never fabricates APK/AAB binaries.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] bg-[#0B101E] border-r border-slate-800 h-full flex flex-col z-10">
            <div className="h-13 px-4 flex items-center justify-between border-b border-slate-800/80">
              <BrandMark />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-100 rounded-lg cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4" aria-label="Mobile menu navigation">
              {(['Core', 'Workspace', 'System'] as const).map((group) => (
                <div key={group}>
                  <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-500">{group}</p>
                  <div className="space-y-0.5">
                    {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                      const Icon = item.icon;
                      const isActive = activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNav(item.id)}
                          className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                            isActive ? 'bg-blue-500/15 text-blue-300' : 'text-slate-300 hover:bg-slate-800/60'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Sticky Top Bar */}
        <header className="sticky top-0 z-30 h-13 lg:h-14 bg-[#080C16]/95 backdrop-blur-md border-b border-slate-800/80 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-slate-300 hover:text-white rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="lg:hidden font-display font-bold text-slate-100 whitespace-nowrap shrink-0">ANKI APK</span>
              <span className="lg:hidden text-slate-600" aria-hidden="true">/</span>
              <span className="font-medium text-slate-200 truncate">{currentItem.label}</span>
              {activeProjectName && (
                <>
                  <span className="hidden sm:inline text-slate-600" aria-hidden="true">/</span>
                  <span className="hidden sm:inline text-slate-400 truncate max-w-[260px]">{activeProjectName}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleNav('import')}
            className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Import Project
          </button>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12">
          {children}
        </main>

        {/* Mobile Bottom Tab Bar (56px, combined with 52px header = 108px < 15% of 844px) */}
        <nav
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#0B101E]/95 backdrop-blur-md border-t border-slate-800/80 grid grid-cols-5 items-center"
          aria-label="Quick mobile navigation"
        >
          {MOBILE_TABS.map((tabId) => {
            const item = NAV_ITEMS.find((n) => n.id === tabId)!;
            const Icon = item.icon;
            const isActive = activeView === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => handleNav(tabId)}
                className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] font-medium whitespace-nowrap">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
