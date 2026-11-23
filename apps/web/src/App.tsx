// ============================================================
// IMPORTS
// ============================================================
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { api, ApiError } from './lib/api'
import type { Artifact, Catalog, Term, User, MuseumMetadata } from './lib/api'
import { ContentPage } from './ContentPage'
import { PublicPage } from './PublicPage'
import { ResourcesPage } from './ResourcesPage'
import { CollectionsPage } from './CollectionsPage'
import { ImportPage, ReportsPage } from './ImportReportPages'
import { MetadataFields } from './MetadataFields'
import { SettingsPage } from './SettingsPage'
import MagicRings from './components/ui/MagicRings'
import DepthText from './components/ui/DepthText'

// ============================================================
// TYPES
// ============================================================
type Page =
  | 'dashboard' | 'artifacts' | 'taxonomy' | 'users' | 'public' | 'content'
  | 'resources' | 'collections' | 'imports' | 'reports' | 'settings'

type Theme = 'light' | 'dark'

const pageTitles: Record<Page, string> = {
  dashboard: 'Tổng quan',
  artifacts: 'Hồ sơ hiện vật',
  taxonomy: 'Danh mục & thuật ngữ',
  users: 'Người dùng',
  public: 'Nội dung công khai',
  content: 'Biên tập & xuất bản',
  resources: 'Kho tài nguyên số',
  collections: 'Bộ sưu tập & câu chuyện',
  imports: 'Nhập hồ sơ CSV',
  reports: 'Báo cáo truy cập',
  settings: 'Cấu hình bảo tàng',
}

type Permissions = User['permissions']

// ============================================================
// ICONS
// ============================================================
const icons: Record<Page, ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  artifacts: <><path d="M9 3h6M10 3v3c0 1.6-3 2.6-3 6a5 5 0 0 0 10 0c0-3.4-3-4.4-3-6V3" /><path d="M9 21h6" /></>,
  taxonomy: <><path d="M3 12V4h8l10 10-8 8L3 12Z" /><circle cx="7.5" cy="8.5" r="1" /></>,
  imports: <><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v4h16v-4" /></>,
  resources: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m4 18 5-5 4 4 3-3 4 4" /></>,
  collections: <><path d="m12 4-9 5 9 5 9-5-9-5Z" /><path d="m3 14 9 5 9-5" /></>,
  content: <><path d="m4 20 1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1Z" /><path d="m14 7 3 3" /></>,
  public: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  reports: <path d="M5 20V10M12 20V4M19 20v-7" />,
  users: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" /></>,
  settings: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>,
}

function NavIcon({ page }: { page: Page }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" style={{ width: 18, height: 18, color: 'inherit' }}>
      {icons[page]}
    </svg>
  )
}

// ============================================================
// NAV CONFIG
// ============================================================
type NavGroup = { title?: string; items: { page: Page; allow?: (p: Permissions) => boolean }[] }

const NAV: NavGroup[] = [
  { items: [{ page: 'dashboard' }] },
  {
    title: 'KIỂM KÊ',
    items: [
      { page: 'artifacts' },
      { page: 'taxonomy' },
      { page: 'imports', allow: (p) => p.includes('artifact:write') },
    ],
  },
  {
    title: 'TRƯNG BÀY',
    items: [{ page: 'resources' }, { page: 'collections' }, { page: 'content' }, { page: 'public' }],
  },
  {
    title: 'QUẢN TRỊ',
    items: [
      { page: 'reports', allow: (p) => p.some((c) => ['user:manage', 'publication:write'].includes(c)) },
      { page: 'users', allow: (p) => p.includes('user:manage') },
      { page: 'settings', allow: (p) => p.includes('system:configure') },
    ],
  },
]

// ============================================================
// THEME STYLE — chàm + vàng đồng, light/dark
// ============================================================
const ThemeStyle = () => (
  <style>{`
    :root, [data-theme="light"] {
      --c-page:#faf7ef;--c-paper:#fff;--c-text:#1c2233;--c-muted:#6b6f7d;
      --c-border:#e8e2d4;--c-line-soft:#f0ebde;
      --c-accent:#c4a66c;--c-accent-soft:#f4eee0;--c-accent-text:#7a5f24;
      --c-primary:#1e2749;--c-primary-text:#fff;--c-primary-hover:#2c3a69;
      --c-sidebar-a:#161d3a;--c-sidebar-b:#1e2749;
      --c-input:#fff;--c-hover:#faf7ef;
      --c-danger:#a33e35;--c-danger-bg:#fef2f2;
      --c-badge-active:#edf3ee;--c-badge-active-t:#2a5a3f;
      --c-badge-draft:#f6f1e5;--c-badge-draft-t:#896d35;
      --c-badge-disabled:#f8ecea;--c-badge-disabled-t:#a33e35;
      --c-chart:#1e2749;
    }
    [data-theme="dark"] {
      --c-page:#0f1219;--c-paper:#1a1f2e;--c-text:#e8e6da;--c-muted:#8a8f9d;
      --c-border:#2a3042;--c-line-soft:#232838;
      --c-accent:#d4b876;--c-accent-soft:#2a3042;--c-accent-text:#d4b876;
      --c-primary:#d4b876;--c-primary-text:#1a1f2e;--c-primary-hover:#e0c98a;
      --c-sidebar-a:#080b14;--c-sidebar-b:#11182b;
      --c-input:#141926;--c-hover:#141926;
      --c-danger:#f87171;--c-danger-bg:#2a1414;
      --c-badge-active:#1f3a2a;--c-badge-active-t:#6ee7a0;
      --c-badge-draft:#3a3220;--c-badge-draft-t:#d4b876;
      --c-badge-disabled:#3a1f1f;--c-badge-disabled-t:#f87171;
      --c-chart:#d4b876;
    }
    html, body { background: var(--c-page) !important; color: var(--c-text) !important; }
    body { transition: background .25s, color .25s; }
    .sidebar { background: linear-gradient(180deg, var(--c-sidebar-a) 0%, var(--c-sidebar-b) 100%) !important; color: #b8b6a8 !important; }
    .sidebar::before, .sidebar::after { content: none !important; }
    .brand strong { color: #ffffff !important; letter-spacing: 1.5px !important; }
    .brand small { color: #b8af8e !important; letter-spacing: 2px !important; }
    .brand-mark { border-color: var(--c-accent) !important; color: var(--c-accent) !important; background: transparent !important; box-shadow: none !important; }
    .sidebar-label, .nav-group-title { color: #9c9a8c !important; font-size: 10px !important; letter-spacing: 1.5px !important; font-weight: 700 !important; }
    .nav-item { color: #b8b6a8 !important; background: transparent !important; border-radius: 4px !important; font-size: 13px !important; padding: 10px 11px !important; gap: 11px !important; }
    .nav-item:hover { background: rgba(196,166,108,0.08) !important; color: #fff !important; padding-left: 11px !important; }
    .nav-item.active { background: rgba(196,166,108,0.16) !important; color: #fff !important; box-shadow: inset 3px 0 var(--c-accent) !important; }
    .nav-item.active .nav-icon { color: var(--c-accent) !important; }
    .nav-icon { color: #8a886f !important; }
    .sidebar-foot { border-color: rgba(196,166,108,0.2) !important; }
    .status-indicator { color: #b8b6a8 !important; }
    .status-indicator span { background: var(--c-accent) !important; box-shadow: 0 0 0 3px rgba(196,166,108,0.2) !important; }
    .sidebar-version { color: #7e7c6f !important; }
    .topbar { background: var(--c-paper) !important; border-bottom: 1px solid var(--c-border) !important; }
    .breadcrumb { color: var(--c-muted) !important; }
    .breadcrumb strong { color: var(--c-text) !important; }
    .user-avatar { background: var(--c-primary) !important; color: var(--c-primary-text) !important; }
    .user-meta strong { color: var(--c-text) !important; }
    .user-meta span { color: var(--c-muted) !important; }
    .text-button { color: var(--c-text) !important; }
    .text-button:hover { color: var(--c-accent) !important; }
    .workspace { background: var(--c-page) !important; }
    .button.primary { background: var(--c-primary) !important; color: var(--c-primary-text) !important; }
    .button.primary:hover:not(:disabled) { background: var(--c-primary-hover) !important; }
    .button.secondary { background: var(--c-paper) !important; color: var(--c-text) !important; border-color: var(--c-border) !important; }
    .button.secondary:hover:not(:disabled) { border-color: var(--c-accent) !important; background: var(--c-hover) !important; }
    .button.danger-ghost { color: var(--c-danger) !important; }
    .eyebrow { color: var(--c-accent) !important; letter-spacing: 1.6px !important; font-size: 10px !important; }
    .page-heading h1 { color: var(--c-text) !important; }
    .page-heading { border-bottom: 1px solid var(--c-border) !important; }
    .page-heading p { color: var(--c-muted) !important; }
    input, textarea, select { background: var(--c-input) !important; color: var(--c-text) !important; border-color: var(--c-border) !important; }
    input::placeholder, textarea::placeholder { color: var(--c-muted) !important; }
    input:focus, select:focus, textarea:focus { border-color: var(--c-accent) !important; box-shadow: 0 0 0 3px rgba(196,166,108,0.18) !important; outline: none !important; }
    thead { background: var(--c-hover) !important; border-color: var(--c-border) !important; }
    th { color: var(--c-muted) !important; }
    td { color: var(--c-text) !important; border-bottom-color: var(--c-line-soft) !important; }
    td strong { color: var(--c-text) !important; }
    tbody tr:hover { background: var(--c-hover) !important; }
    .table-footer { border-top-color: var(--c-border) !important; color: var(--c-muted) !important; }
    .table-state { color: var(--c-muted) !important; }
    .accession { color: var(--c-accent) !important; }
    .row-description { color: var(--c-muted) !important; }
    .date-cell { color: var(--c-muted) !important; }
    .tag, .count-pill { background: var(--c-accent-soft) !important; color: var(--c-accent-text) !important; }
    .status-badge.draft { background: var(--c-badge-draft) !important; color: var(--c-badge-draft-t) !important; }
    .status-badge.active { background: var(--c-badge-active) !important; color: var(--c-badge-active-t) !important; }
    .status-badge.disabled { background: var(--c-badge-disabled) !important; color: var(--c-badge-disabled-t) !important; }
    .data-card, .catalog-card, .terms-card, .modal-card, .dashboard-card, .stat-card, .dashboard-stat, .login-panel { background: var(--c-paper) !important; border-color: var(--c-border) !important; color: var(--c-text) !important; }
    .data-card-header, .login-screen { background: var(--c-paper) !important; }
    .data-card-header h2, .dashboard-card-heading h2, .panel-heading h2, .terms-header h2 { color: var(--c-text) !important; }
    .data-card-header p, .dashboard-card-heading p, .terms-header p { color: var(--c-muted) !important; }
    .stat-card span, .dashboard-stat-label { color: var(--c-muted) !important; }
    .stat-card strong, .dashboard-stat strong { color: var(--c-text) !important; }
    .stat-card small, .dashboard-stat small { color: var(--c-muted) !important; }
    .dashboard-empty { color: var(--c-muted) !important; border-color: var(--c-border) !important; }
    .dashboard-link { color: var(--c-accent) !important; }
    .muted { color: var(--c-muted) !important; }
    .chart-period { background: var(--c-accent-soft) !important; color: var(--c-accent-text) !important; }
    .chart-guides i { border-top-color: var(--c-line-soft) !important; }
    .line-chart { color: var(--c-chart) !important; }
    .line-chart polyline { stroke: var(--c-chart) !important; }
    .line-chart circle { fill: var(--c-paper) !important; stroke: var(--c-chart) !important; }
    .chart-months { color: var(--c-muted) !important; }
    .coverage-ring { background: conic-gradient(var(--c-chart) var(--coverage), var(--c-border) 0) !important; }
    .coverage-ring > span { background: var(--c-paper) !important; color: var(--c-text) !important; }
    .coverage-bar { background: var(--c-line-soft) !important; }
    .coverage-bar span { background: var(--c-chart) !important; }
    .legend-dot.classified { background: var(--c-chart) !important; }
    .legend-dot.unclassified { background: var(--c-border) !important; }
    .coverage-note, .coverage-legend > span { color: var(--c-muted) !important; }
    .coverage-legend strong { color: var(--c-text) !important; }
    .recent-row { border-top-color: var(--c-line-soft) !important; }
    .recent-copy strong { color: var(--c-text) !important; }
    .recent-copy small, .recent-row time { color: var(--c-muted) !important; }
    .recent-thumb { background: var(--c-accent-soft) !important; color: var(--c-accent-text) !important; }
    .shortcut-row { border-top-color: var(--c-line-soft) !important; }
    .shortcut-row strong { color: var(--c-text) !important; }
    .shortcut-row small, .shortcut-row > b { color: var(--c-muted) !important; }
    .shortcut-row:hover { background: var(--c-hover) !important; }
    .shortcut-row:hover strong { color: var(--c-accent) !important; }
    .dashboard-stat-icon, .shortcut-icon { background: var(--c-accent-soft) !important; color: var(--c-accent-text) !important; }
    [data-theme="dark"] .shortcut-icon.teal, [data-theme="dark"] .dashboard-stat-icon.teal { color: #4ecdc4 !important; }
    [data-theme="dark"] .shortcut-icon.amber, [data-theme="dark"] .dashboard-stat-icon.amber { color: #d4b876 !important; }
    [data-theme="dark"] .shortcut-icon.violet, [data-theme="dark"] .dashboard-stat-icon.violet { color: #a78bfa !important; }
    [data-theme="dark"] .shortcut-icon.green, [data-theme="dark"] .dashboard-stat-icon.green { color: #6ee7a0 !important; }
    .catalog-choice:hover { background: var(--c-hover) !important; }
    .catalog-choice.selected { background: var(--c-accent-soft) !important; box-shadow: inset 2px 0 var(--c-accent) !important; }
    .catalog-choice strong { color: var(--c-text) !important; }
    .catalog-choice small { color: var(--c-muted) !important; }
    .catalog-icon { background: var(--c-paper) !important; color: var(--c-accent) !important; }
    .catalog-choice.selected .catalog-icon { background: var(--c-primary) !important; color: var(--c-primary-text) !important; }
    .term-row { border-bottom-color: var(--c-line-soft) !important; }
    .term-main strong { color: var(--c-text) !important; }
    .term-main small, .term-usage { color: var(--c-muted) !important; }
    .term-symbol { background: var(--c-accent-soft) !important; color: var(--c-accent-text) !important; }
    .terms-header code { background: var(--c-accent-soft) !important; color: var(--c-accent-text) !important; }
    .terms-header { border-bottom-color: var(--c-border) !important; }
    .inline-form { background: var(--c-hover) !important; border-color: var(--c-border) !important; }
    .form-actions, .modal-actions { border-top-color: var(--c-border) !important; }
    .term-picker { border-color: var(--c-border) !important; }
    .checkbox-label { color: var(--c-text) !important; }
    .checkbox-label:hover { background: var(--c-hover) !important; }
    .empty-note { color: var(--c-muted) !important; }
    .modal-backdrop { background: rgba(11, 16, 26, 0.7) !important; }
    .modal-header h2 { color: var(--c-text) !important; }
    .close-button { background: var(--c-hover) !important; border-color: var(--c-border) !important; color: var(--c-text) !important; }
    .close-button:hover { background: var(--c-border) !important; }
    .icon-button { color: var(--c-muted) !important; }
    .icon-button:hover { background: var(--c-hover) !important; color: var(--c-text) !important; }
    .alert.error-alert { background: var(--c-danger-bg) !important; color: var(--c-danger) !important; border-color: var(--c-danger) !important; }
    .screen-loader { color: var(--c-muted) !important; background: var(--c-page) !important; }
    .library-filters, .inventory-filters { background: var(--c-hover) !important; border-color: var(--c-border) !important; }
    .library-filters label { color: var(--c-muted) !important; }
    .login-screen { background: var(--c-paper) !important; }
    .login-art { background: linear-gradient(135deg, var(--c-sidebar-a) 0%, var(--c-sidebar-b) 55%, var(--c-primary-hover) 100%) !important; position: relative !important; overflow: hidden !important; }
    .login-art::before, .login-art::after { display: none !important; }
    .login-art .eyebrow, .login-panel .eyebrow { color: var(--c-accent) !important; position: relative !important; z-index: 2 !important; }
    .login-art-copy { position: relative !important; z-index: 2 !important; }
    .login-art-copy p { color: #d0cbbb !important; }
    .artifact-stamp { border-color: rgba(196,166,108,0.55) !important; color: #d9c697 !important; position: relative !important; z-index: 2 !important; }
    .artifact-stamp::before { border-color: rgba(196,166,108,0.35) !important; }
    .login-brand strong { color: var(--c-text) !important; }
    .login-brand small { color: var(--c-muted) !important; }
    .login-brand .brand-mark { border-color: var(--c-primary) !important; color: var(--c-primary) !important; }
    .login-panel h2 { color: var(--c-text) !important; }
    .login-panel .muted { color: var(--c-muted) !important; }
    .login-note { color: var(--c-muted) !important; border-top-color: var(--c-border) !important; }
    .login-copyright { color: var(--c-muted) !important; }
    .field-wrap button { color: var(--c-accent) !important; }
    .field-wrap button:hover { background: var(--c-hover) !important; }
    .depth-text { color: #e6cf93; }
  `}</style>
)

// ============================================================
// THEME TOGGLE — đèn pin
// ============================================================
function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const isLight = theme === 'light'
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isLight ? 'Bật đèn pin (chuyển sang chế độ tối)' : 'Tắt đèn pin (chuyển sang chế độ sáng)'}
      title={isLight ? 'Bật đèn pin — chế độ tối' : 'Tắt đèn pin — chế độ sáng'}
      style={{
        width: 40, height: 40, borderRadius: '50%',
        border: '1px solid var(--c-border)',
        background: isLight ? 'var(--c-paper)' : 'var(--c-accent)',
        color: isLight ? 'var(--c-muted)' : 'var(--c-primary-text)',
        display: 'grid', placeItems: 'center', cursor: 'pointer',
        transition: 'all .35s cubic-bezier(.4,0,.2,1)',
        boxShadow: isLight
          ? '0 1px 3px rgba(0,0,0,0.08)'
          : '0 0 16px rgba(212,184,118,0.6), 0 0 0 3px rgba(212,184,118,0.22)',
        flexShrink: 0,
        padding: 0,
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {!isLight && (
          <>
            <path d="M5 3L3.5 1.5" opacity="0.7" />
            <path d="M19 3L20.5 1.5" opacity="0.7" />
            <path d="M12 2V0.5" opacity="0.7" />
            <path d="M21 12h1.5" opacity="0.7" />
            <path d="M1.5 12H3" opacity="0.7" />
          </>
        )}
        <path d="M9 4h6v2.5H9z" fill="currentColor" fillOpacity={isLight ? 0.18 : 0.55} />
        <path d="M10 6.5v12.5a2 2 0 0 0 4 0V6.5" />
        <circle cx="12" cy="15" r="1.1" fill="currentColor" />
      </svg>
    </button>
  )
}

// ============================================================
// SIDEBAR
// ============================================================
function Sidebar({
  page, permissions, onNavigate, user, onLogout,
}: {
  page: Page
  permissions: Permissions
  onNavigate: (p: Page) => void
  user: User
  onLogout: () => void
}) {
  const groups = NAV
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.allow || i.allow(permissions)) }))
    .filter((g) => g.items.length > 0)

  return (
    <aside className="sidebar" style={{ display: 'flex', flexDirection: 'column' }}>
      <a className="brand" href="/" aria-label="Museum CMS, trang chủ">
        <span className="brand-mark">M</span>
        <span><strong>DI SẢN SỐ</strong><small>MUSEUM CMS</small></span>
      </a>

      <nav className="primary-nav" aria-label="Điều hướng chính" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {groups.map((group, gi) => (
          <div key={group.title ?? 'root'} style={{ marginTop: gi > 0 ? 18 : 8, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {group.title && <div className="nav-group-title">{group.title}</div>}
            {group.items.map((item) => (
              <button
                key={item.page}
                type="button"
                className={page === item.page ? 'nav-item active' : 'nav-item'}
                aria-current={page === item.page ? 'page' : undefined}
                onClick={() => onNavigate(item.page)}
                style={{ display: 'flex', alignItems: 'center', textAlign: 'left', width: '100%', border: 0, cursor: 'pointer' }}
              >
                <NavIcon page={item.page} />
                {pageTitles[item.page]}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div style={{ borderTop: '1px solid rgba(196,166,108,0.2)', paddingTop: 12, marginTop: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 6px 10px' }}>
          <div style={{
            width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
            background: 'rgba(196,166,108,0.2)', color: 'var(--c-accent)',
            display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700,
          }}>{user.displayName.slice(0, 1).toUpperCase()}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user.displayName}
            </div>
            <div style={{ fontSize: 10, color: '#9c9a8c', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user.email}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          style={{
            width: '100%', padding: '8px 10px', border: 0, borderRadius: 4,
            background: 'transparent', color: 'var(--c-accent)',
            fontSize: 12, fontWeight: 500, cursor: 'pointer', textAlign: 'left',
            display: 'flex', alignItems: 'center', gap: 8, transition: 'background .15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(196,166,108,0.1)' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
          Đăng xuất
        </button>
      </div>
    </aside>
  )
}

// ============================================================
// TOPBAR
// ============================================================
function Topbar({ user, page, theme, onToggleTheme }: { user: User; page: Page; theme: Theme; onToggleTheme: () => void }) {
  return (
    <header className="topbar">
      <div className="breadcrumb">
        <span>BẢO TÀNG LỊCH SỬ</span>
        <span style={{ margin: '0 8px', color: 'var(--c-muted)' }}>/</span>
        <strong key={page}>{pageTitles[page]}</strong>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <div className="user-menu">
          <div className="user-avatar" aria-hidden="true">{user.displayName.slice(0, 1).toUpperCase()}</div>
          <div className="user-meta">
            <strong>{user.displayName}</strong>
            <span>{user.email}</span>
          </div>
        </div>
      </div>
    </header>
  )
}

// ============================================================
// LOGIN — MagicRings + DepthText + đèn pin
// ============================================================
function LoginScreen({
  onLogin, error, theme, onToggleTheme,
}: {
  onLogin: (email: string, password: string) => Promise<void>
  error: string
  theme: Theme
  onToggleTheme: () => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    await onLogin(email, password)
    setSubmitting(false)
  }

  return (
    <main className="login-screen" style={{ position: 'relative' }}>
      {/* Đèn pin góc trên phải */}
      <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 100 }}>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>

      <div className="login-art" style={{ position: 'relative' }}>
        {/* MagicRings nền */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 0, opacity: 0.85 }}>
          <MagicRings
            color="#f5e6c8"
            colorTwo="#b8924a"
            ringCount={6}
            motion="breathe"
            speed={0.35}
            lineThickness={1.8}
            glow={1.5}
            tilt={14}
            spin={0.25}
            taper={1.4}
            opacity={0.8}
            theme="dark"
            followMouse
            mouseInfluence={0.12}
            hoverScale={1.06}
            hoverIntensity={1.2}
            clickBurst
            intro
            maxDevicePixelRatio={2}
          />
        </div>

        {/* HERO: DepthText 3D */}
        <div className="login-art-copy" style={{ position: 'relative', zIndex: 2 }}>
          <span className="eyebrow">NỀN TẢNG QUẢN TRỊ DI SẢN</span>
          <h1 style={{ margin: '24px 0 17px', padding: 0, font: 'inherit', letterSpacing: 'normal', color: 'inherit' }}>
            <span style={{
              display: 'block',
              color: '#f6f2e7',
              fontFamily: 'var(--app-font)',
              fontSize: 'clamp(40px, 5vw, 68px)',
              fontWeight: 400,
              lineHeight: 1.08,
              letterSpacing: '-1px',
            }}>
              Di sản lịch sử.
            </span>
            <span style={{ 
                display: 'block', 
                marginTop: 12, 
                paddingBottom: 24, // Thêm khoảng trống dưới để không bị cắt chân chữ 3D
                fontSize: 0, 
                lineHeight: 0 
              }}>
            <DepthText
                text="Kể tiếp ngàn năm" // Bỏ dấu chấm ở cuối
                layers={22}
                depth={2.2}
                faceColor="#e6cf93"
                depthColor="#5c4415"
                tilt={7}
                pointerTracking
                smoothing={0.14}
                perspective={900}
                autoOrbit
                orbitSpeed={0.25}
                hoverPush={0.35}
                fontSize="clamp(32px, 4vw, 54px)" // Giảm size một chút để chữ dài không bị tràn
                fontWeight={600}
                shadow
                intro
          />
          </span>
          </h1>
          <p>Một không gian làm việc thống nhất để quản lý, bảo tồn và chia sẻ những giá trị văn hóa.</p>
        </div>

        {/* Con dấu tròn */}
        <div className="artifact-stamp" aria-hidden="true" style={{ position: 'relative', zIndex: 2 }}>
          <span>COLLECTION</span>
          <strong>01</strong>
          <small>EST. HERITAGE</small>
        </div>
      </div>

      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-panel-inner">
          <div className="brand login-brand">
            <span className="brand-mark">M</span>
            <span><strong>DI SẢN SỐ</strong><small>MUSEUM CMS</small></span>
          </div>
          <span className="eyebrow">CHÀO MỪNG TRỞ LẠI</span>
          <h2 id="login-title">Đăng nhập</h2>
          <p className="muted">Sử dụng tài khoản được cấp để tiếp tục.</p>

          <form className="login-form" onSubmit={submit}>
            <label>
              Email
              <input autoComplete="username" type="email" value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="ten@baotang.vn" required />
            </label>
            <label>
              Mật khẩu
              <span className="field-wrap">
                <input autoComplete="current-password" type={reveal ? 'text' : 'password'}
                  value={password} onChange={(e) => setPassword(e.target.value)} required />
                <button type="button" aria-pressed={reveal} onClick={() => setReveal((v) => !v)}>
                  {reveal ? 'Ẩn' : 'Hiện'}
                </button>
              </span>
            </label>
            {error && <div className="alert error-alert" role="alert">{error}</div>}
            <button className="button primary full-width" disabled={submitting}>
              {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <div className="login-note">Phiên làm việc được bảo vệ và tự kết thúc sau 8 giờ.</div>
        </div>
        <div className="login-copyright">© 2026 Museum Digital · Bảo tồn giá trị văn hóa</div>
      </section>
    </main>
  )
}

// ============================================================
// APP SHELL
// ============================================================
function App() {
  if (/^\/(public|qr|display)(\/|$)/.test(window.location.pathname)) return <PublicPage />
  return <AdminApp />
}

function AdminApp() {
  const [user, setUser] = useState<User | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [error, setError] = useState('')
  const [page, setPage] = useState<Page>('dashboard')
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('museum-theme')
      if (saved === 'light' || saved === 'dark') return saved
    } catch { /* ignore */ }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('museum-theme', theme) } catch { /* ignore */ }
  }, [theme])

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'))

  useEffect(() => {
    let active = true
    api.auth.me()
      .then((value) => { if (active) setUser(value) })
      .catch((reason: unknown) => {
        if (active && !(reason instanceof ApiError && reason.status === 401)) {
          setError(errorMessage(reason))
        }
      })
      .finally(() => { if (active) setAuthChecked(true) })
    return () => { active = false }
  }, [])

  const handleLogin = async (email: string, password: string) => {
    setError('')
    try {
      const principal = await api.auth.login({ email, password })
      setUser(principal)
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }

  const handleLogout = async () => {
    setError('')
    try {
      await api.auth.logout()
      setUser(null)
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }

  if (!authChecked) return <><ThemeStyle /><div className="screen-loader">Đang kiểm tra phiên đăng nhập…</div></>
  if (!user) return <><ThemeStyle /><LoginScreen onLogin={handleLogin} error={error} theme={theme} onToggleTheme={toggleTheme} /></>

  return (
    <>
      <ThemeStyle />
      <div className="app-shell">
        <Sidebar page={page} permissions={user.permissions} onNavigate={setPage} user={user} onLogout={handleLogout} />
        <main className="main-panel">
          <Topbar user={user} page={page} theme={theme} onToggleTheme={toggleTheme} />
          <div className="workspace">
            {error && <div className="alert error-alert" role="alert">{error}</div>}
            {page === 'dashboard' ? (
              <DashboardPage canWrite={user.permissions.includes('artifact:write')} canManageUsers={user.permissions.includes('user:manage')} canConfigure={user.permissions.includes('system:configure')} onNavigate={setPage} onError={setError} />
            ) : page === 'artifacts' ? (
              <ArtifactsPage canWrite={user.permissions.includes('artifact:write')} onError={setError} />
            ) : page === 'taxonomy' ? (
              <TaxonomyPage canWrite={user.permissions.includes('catalog:write')} onError={setError} />
            ) : page === 'settings' ? <SettingsPage /> : page === 'resources' ? <ResourcesPage user={user} /> : page === 'collections' ? <CollectionsPage user={user} /> : page === 'imports' ? <ImportPage /> : page === 'reports' ? <ReportsPage /> : page === 'content' ? (
              <ContentPage user={user} />
            ) : page === 'users' ? (
              <UsersPage onError={setError} />
            ) : (
              <PublicPreviewPage onError={setError} />
            )}
          </div>
        </main>
      </div>
    </>
  )
}

// ============================================================
// PUBLIC PREVIEW
// ============================================================
type PublicArtifact = { artifactId: string; title: string; publicName: string; description: string }

function PublicPreviewPage({ onError }: { onError: (message: string) => void }) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<PublicArtifact[]>([])
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)

  const search = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    onError('')
    try {
      const response = await fetch(`/api/public/artifacts?q=${encodeURIComponent(query)}`)
      const payload = await response.json() as { data?: PublicArtifact[]; error?: { message?: string } }
      if (!response.ok) throw new Error(payload.error?.message ?? 'Không thể tải nội dung công khai.')
      setItems(payload.data ?? [])
      setSearched(true)
    } catch (reason) {
      onError(errorMessage(reason))
    } finally {
      setLoading(false)
    }
  }

  return <section>
    <div className="page-heading"><div><span className="eyebrow">KHÁCH THAM QUAN</span><h1>Nội dung công khai</h1><p>Xem trước những hồ sơ đã xuất bản và kiểm tra kết quả tìm kiếm của khách tham quan.</p></div></div>
    <div className="data-card">
      <div className="data-card-header"><div><h2>Tìm kiếm công khai</h2><p>Chỉ kết quả đang xuất bản mới xuất hiện tại đây.</p></div>
        <form className="search-form" onSubmit={search}><label className="sr-only" htmlFor="public-search">Tìm công khai</label><input id="public-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tên hoặc nội dung hiện vật…" /><button className="button primary" disabled={loading}>{loading ? 'Đang tìm…' : 'Tìm kiếm'}</button></form>
      </div>
      {!searched ? <div className="table-state">Nhập từ khóa để xem nội dung mà khách tham quan có thể tìm thấy. <a href="/public" target="_blank" rel="noreferrer">Mở trang khách tham quan ↗</a></div> : loading ? <div className="table-state">Đang tải kết quả…</div> : items.length === 0 ? <div className="table-state">Không tìm thấy nội dung công khai phù hợp.</div> : <div className="recent-list">{items.map((item) => <article className="recent-row" key={item.artifactId}><span className="recent-thumb" aria-hidden="true">✦</span><div className="recent-copy"><strong>{item.title}</strong><small>{item.publicName}</small><p className="row-description">{item.description}</p></div><a className="button secondary" href={`/public/${item.artifactId}`} target="_blank" rel="noreferrer">Xem chi tiết</a></article>)}</div>}
    </div>
  </section>
}

// ============================================================
// DASHBOARD
// ============================================================
function DashboardPage({
  canWrite, canManageUsers, canConfigure, onNavigate, onError,
}: {
  canWrite: boolean
  canManageUsers: boolean
  canConfigure: boolean
  onNavigate: (page: Page) => void
  onError: (message: string) => void
}) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [terms, setTerms] = useState<Term[]>([])
  const [loading, setLoading] = useState(true)
  const [now] = useState(() => new Date())

  useEffect(() => {
    let active = true
    Promise.all([api.artifacts.list({ limit: 100, offset: 0 }), api.catalogs.list()])
      .then(async ([artifactPage, catalogs]) => {
        const termGroups = await Promise.all(catalogs.map((catalog) => api.catalogs.terms(catalog.id)))
        const catalogTerms = termGroups.flat()
        if (active) { setArtifacts(artifactPage.items); setTerms(catalogTerms) }
      })
      .catch((reason: unknown) => { if (active) onError(errorMessage(reason)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [onError])

  const recentArtifacts = useMemo(() => [...artifacts].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 5), [artifacts])
  const classifiedCount = artifacts.filter((a) => a.terms.length > 0).length
  const draftCount = artifacts.filter((a) => a.status === 'DRAFT').length
  const coverage = artifacts.length ? Math.round(classifiedCount / artifacts.length * 100) : 0
  const monthCounts = useMemo(() => {
    return Array.from({ length: 6 }, (_, index) => {
      const month = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1)
      const count = artifacts.filter((a) => {
        const u = new Date(a.updatedAt)
        return u.getFullYear() === month.getFullYear() && u.getMonth() === month.getMonth()
      }).length
      return { label: new Intl.DateTimeFormat('vi-VN', { month: 'short' }).format(month), count }
    })
  }, [artifacts, now])
  const maxMonthCount = Math.max(1, ...monthCounts.map(({ count }) => count))
  const linePoints = monthCounts.map(({ count }, i) => `${12 + i * 59},${82 - (count / maxMonthCount) * 55}`).join(' ')

  return (
    <section className="dashboard-page">
      <div className="page-heading dashboard-heading">
        <div>
          <span className="eyebrow">KHÔNG GIAN LÀM VIỆC</span>
          <h1>Tổng quan bộ sưu tập</h1>
          <p>Theo dõi hồ sơ và truy cập nhanh vào công việc quản lý di sản.</p>
        </div>
        {canWrite && <button className="button primary" onClick={() => onNavigate('artifacts')}><span className="plus" aria-hidden="true">+</span> Mở hồ sơ</button>}
      </div>

      <div className="dashboard-stats">
        <article className="dashboard-stat">
          <span className="dashboard-stat-icon teal" aria-hidden="true">▤</span>
          <div><span className="dashboard-stat-label">HỒ SƠ HIỂN THỊ</span><strong>{loading ? '—' : artifacts.length}</strong><small>Tối đa 100 hồ sơ gần nhất</small></div>
        </article>
        <article className="dashboard-stat">
          <span className="dashboard-stat-icon amber" aria-hidden="true">◷</span>
          <div><span className="dashboard-stat-label">BẢN NHÁP</span><strong>{loading ? '—' : draftCount}</strong><small>Trong danh sách hiện tại</small></div>
        </article>
        <article className="dashboard-stat">
          <span className="dashboard-stat-icon violet" aria-hidden="true">⌘</span>
          <div><span className="dashboard-stat-label">THUẬT NGỮ</span><strong>{loading ? '—' : terms.length}</strong><small>Trên các danh mục hiện có</small></div>
        </article>
        <article className="dashboard-stat">
          <span className="dashboard-stat-icon green" aria-hidden="true">◉</span>
          <div><span className="dashboard-stat-label">ĐÃ PHÂN LOẠI</span><strong>{loading ? '—' : `${coverage}%`}</strong><small>{classifiedCount} / {artifacts.length} hồ sơ đang tải</small></div>
        </article>
      </div>

      <div className="dashboard-chart-grid">
        <article className="dashboard-card chart-card">
          <div className="dashboard-card-heading"><div><h2>Nhịp cập nhật hồ sơ</h2><p>Số hồ sơ trong danh sách hiện tại theo tháng</p></div><span className="chart-period">6 tháng</span></div>
          <div className="line-chart-wrap">
            <div className="chart-guides" aria-hidden="true"><i /><i /><i /></div>
            <svg className="line-chart" viewBox="0 0 320 100" role="img" aria-label="Biểu đồ số hồ sơ cập nhật theo tháng">
              <polyline points={linePoints} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              {monthCounts.map(({ count }, i) => <circle key={`${i}-${count}`} cx={12 + i * 59} cy={82 - (count / maxMonthCount) * 55} r="4" />)}
            </svg>
          </div>
          <div className="chart-months">{monthCounts.map(({ label, count }, i) => <span key={`${label}-${i}`} title={`${count} hồ sơ`}>{label}</span>)}</div>
        </article>

        <article className="dashboard-card coverage-card">
          <div className="dashboard-card-heading"><div><h2>Phân loại dữ liệu</h2><p>Tình trạng phân loại của hồ sơ đang tải</p></div><span className="coverage-ring" aria-label={`Đã phân loại ${coverage}%`} style={{ '--coverage': `${coverage * 3.6}deg` } as CSSProperties}><span>{loading ? '—' : `${coverage}%`}</span></span></div>
          <div className="coverage-legend"><span><i className="legend-dot classified" /> Đã phân loại <strong>{loading ? '—' : classifiedCount}</strong></span><span><i className="legend-dot unclassified" /> Chưa phân loại <strong>{loading ? '—' : artifacts.length - classifiedCount}</strong></span></div>
          <div className="coverage-bar" aria-hidden="true"><span style={{ width: `${coverage}%` }} /></div>
          <p className="coverage-note">Số liệu chỉ tính trên 100 hồ sơ gần nhất được API trả về.</p>
        </article>
      </div>

      <div className="dashboard-bottom-grid">
        <article className="dashboard-card recent-card">
          <div className="dashboard-card-heading"><div><h2>Hồ sơ cập nhật gần đây</h2><p>Dữ liệu mới nhất từ bộ sưu tập</p></div><button className="dashboard-link" onClick={() => onNavigate('artifacts')}>Xem tất cả <span aria-hidden="true">→</span></button></div>
          {loading ? <div className="dashboard-empty">Đang tải hồ sơ…</div> : recentArtifacts.length === 0 ? <div className="dashboard-empty">Chưa có hồ sơ để hiển thị.</div> : <div className="recent-list">{recentArtifacts.map((a) => <div className="recent-row" key={a.id}><span className="recent-thumb" aria-hidden="true">✦</span><div className="recent-copy"><strong>{a.translations[0]?.title ?? 'Chưa có tiêu đề'}</strong><small>{a.accessionNumber}</small></div><span className="status-badge draft">{a.status === 'DRAFT' ? 'Bản nháp' : a.status}</span><time>{new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(new Date(a.updatedAt))}</time></div>)}</div>}
        </article>

        <article className="dashboard-card shortcuts-card">
          <div className="dashboard-card-heading"><div><h2>Truy cập nhanh</h2><p>Đi tới khu vực làm việc</p></div></div>
          <button className="shortcut-row" onClick={() => onNavigate('artifacts')}><span className="shortcut-icon teal">▤</span><span><strong>Hồ sơ hiện vật</strong><small>Tạo và cập nhật hồ sơ</small></span><b aria-hidden="true">→</b></button>
          <button className="shortcut-row" onClick={() => onNavigate('taxonomy')}><span className="shortcut-icon amber">⌘</span><span><strong>Danh mục & thuật ngữ</strong><small>Chuẩn hóa dữ liệu</small></span><b aria-hidden="true">→</b></button>
          <button className="shortcut-row" onClick={() => onNavigate('content')}><span className="shortcut-icon teal" aria-hidden="true">✎</span><span><strong>Biên tập & xuất bản</strong><small>Tải ảnh, soạn nháp, duyệt và cấp QR</small></span><b aria-hidden="true">→</b></button>
          <button className="shortcut-row" onClick={()=>onNavigate('resources')}><span className="shortcut-icon amber" aria-hidden="true">▧</span><span><strong>Kho tài nguyên số</strong><small>Ảnh, video, âm thanh, PDF và 3D</small></span><b aria-hidden="true">→</b></button>
          <button className="shortcut-row" onClick={()=>onNavigate('collections')}><span className="shortcut-icon violet" aria-hidden="true">▦</span><span><strong>Bộ sưu tập & câu chuyện</strong><small>Biên tập chuyên đề lịch sử</small></span><b aria-hidden="true">→</b></button>
          {canWrite&&<button className="shortcut-row" onClick={()=>onNavigate('imports')}><span className="shortcut-icon teal" aria-hidden="true">⇧</span><span><strong>Nhập hồ sơ CSV</strong><small>Kiểm tra và tiếp nhận dữ liệu hàng loạt</small></span><b aria-hidden="true">→</b></button>}
          {canManageUsers&&<button className="shortcut-row" onClick={()=>onNavigate('reports')}><span className="shortcut-icon amber" aria-hidden="true">▥</span><span><strong>Báo cáo truy cập</strong><small>Lượt xem, mở QR và tài nguyên</small></span><b aria-hidden="true">→</b></button>}
          {canConfigure&&<button className="shortcut-row" onClick={()=>onNavigate('settings')}><span className="shortcut-icon violet" aria-hidden="true">⚙</span><span><strong>Cấu hình bảo tàng</strong><small>Tên, giới thiệu và ngôn ngữ mặc định</small></span><b aria-hidden="true">→</b></button>}
          <button className="shortcut-row" onClick={() => onNavigate('public')}><span className="shortcut-icon amber" aria-hidden="true">◉</span><span><strong>Nội dung công khai</strong><small>Xem trước và tìm kiếm nội dung đã xuất bản</small></span><b aria-hidden="true">→</b></button>
          <a className="shortcut-row" href="/public" target="_blank" rel="noreferrer"><span className="shortcut-icon violet" aria-hidden="true">↗</span><span><strong>Trang khách tham quan</strong><small>Mở bộ sưu tập công khai trong tab mới</small></span><b aria-hidden="true">→</b></a>
          {canManageUsers && <button className="shortcut-row" onClick={() => onNavigate('users')}><span className="shortcut-icon violet">♙</span><span><strong>Người dùng</strong><small>Tài khoản và vai trò</small></span><b aria-hidden="true">→</b></button>}
        </article>
      </div>
    </section>
  )
}

// ============================================================
// USERS
// ============================================================
function UsersPage({ onError }: { onError: (message: string) => void }) {
  const [users, setUsers] = useState<import('./lib/api').AdminUser[]>([])
  const [roles, setRoles] = useState<import('./lib/api').AssignableRole[]>([])
  const [editing, setEditing] = useState<import('./lib/api').AdminUser | null | undefined>(undefined)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const [userRows, roleRows] = await Promise.all([api.users.list(), api.users.roles()])
      setUsers(userRows); setRoles(roleRows)
    } catch (reason) { onError(errorMessage(reason)) } finally { setLoading(false) }
  }, [onError])

  useEffect(() => { void load() }, [load])

  return (
    <section>
      <div className="page-heading">
        <div><span className="eyebrow">QUẢN TRỊ TRUY CẬP</span><h1>Người dùng</h1><p>Quản lý tài khoản nội bộ và phạm vi quyền được cấp.</p></div>
        <button className="button primary" onClick={() => setEditing(null)}><span className="plus" aria-hidden="true">+</span> Tạo tài khoản</button>
      </div>
      <div className="data-card">
        <div className="data-card-header"><div><h2>Tài khoản nội bộ</h2><p>Khóa tài khoản sẽ thu hồi toàn bộ phiên đăng nhập đang hoạt động.</p></div></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>TÊN</th><th>EMAIL</th><th>VAI TRÒ</th><th>TRẠNG THÁI</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5} className="table-state">Đang tải người dùng…</td></tr> : users.length === 0 ? <tr><td colSpan={5} className="table-state">Chưa có tài khoản.</td></tr> : users.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.displayName}</strong></td>
                  <td>{item.email}</td>
                  <td><div className="tag-list">{item.roles.length ? item.roles.map((r) => <span className="tag" key={r.id}>{r.name}</span>) : <span className="muted">Chưa gán</span>}</div></td>
                  <td><span className={item.status === 'ACTIVE' ? 'status-badge active' : 'status-badge disabled'}>{item.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khóa'}</span></td>
                  <td><button className="button secondary" onClick={() => setEditing(item)}>Chỉnh sửa</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing !== undefined && (
        <UserDialog user={editing} roles={roles} onClose={() => setEditing(undefined)}
          onSaved={async () => { setEditing(undefined); setLoading(true); await load() }} onError={onError} />
      )}
    </section>
  )
}

function UserDialog({
  user, roles, onClose, onSaved, onError,
}: {
  user: import('./lib/api').AdminUser | null
  roles: import('./lib/api').AssignableRole[]
  onClose: () => void
  onSaved: () => Promise<void>
  onError: (message: string) => void
}) {
  const [email, setEmail] = useState(user?.email ?? '')
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [initialPassword, setInitialPassword] = useState('')
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState(user?.status ?? 'ACTIVE')
  const [roleIds, setRoleIds] = useState(user?.roles.map((r) => r.id) ?? [])
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); onError('')
    try {
      if (user) {
        await api.users.update(user.id, { expectedVersion: user.version, displayName, status, roleIds, reason })
      } else {
        await api.users.create({ email, displayName, initialPassword, roleIds, reason })
      }
      await onSaved()
    } catch (reason) { onError(errorMessage(reason)) } finally { setSaving(false) }
  }

  return (
    <div className="modal-backdrop" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="user-dialog-title">
        <div className="modal-header"><div><span className="eyebrow">QUẢN TRỊ TRUY CẬP</span><h2 id="user-dialog-title">{user ? 'Cập nhật tài khoản' : 'Tạo tài khoản'}</h2></div><button className="close-button" onClick={onClose} aria-label="Đóng">×</button></div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="span-two">Tên hiển thị<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={120} required /></label>
            {!user && <label className="span-two">Email<input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={320} required /></label>}
            {!user && <label className="span-two">Mật khẩu ban đầu<input type="password" autoComplete="new-password" value={initialPassword} onChange={(e) => setInitialPassword(e.target.value)} minLength={12} maxLength={1024} required /><small className="muted">Tối thiểu 12 ký tự; cấp mật khẩu cho người dùng qua kênh an toàn.</small></label>}
            <label className="span-two">Lý do thay đổi<textarea value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} maxLength={500} rows={2} required placeholder="Ví dụ: tiếp nhận cán bộ phụ trách bộ sưu tập…" /></label>
            {user && <label className="span-two">Trạng thái<select value={status} onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'DISABLED')}><option value="ACTIVE">Đang hoạt động</option><option value="DISABLED">Đã khóa</option></select></label>}
            <fieldset className="span-two term-picker"><legend>Vai trò có thể cấp</legend>
              {roles.length === 0 ? <p className="muted">Bạn chưa có vai trò nào để cấp.</p> : <div className="checkbox-grid">{roles.map((r) => <label className="checkbox-label" key={r.id}><input type="checkbox" checked={roleIds.includes(r.id)} onChange={(e) => setRoleIds((cur) => e.target.checked ? [...cur, r.id] : cur.filter((id) => id !== r.id))} /><span><strong>{r.name}</strong><small className="muted">{r.permissions.join(', ') || 'Không có quyền'}</small></span></label>)}</div>}
            </fieldset>
          </div>
          <div className="modal-actions"><span /><button type="button" className="button secondary" onClick={onClose}>Hủy</button><button className="button primary" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu tài khoản'}</button></div>
        </form>
      </section>
    </div>
  )
}

// ============================================================
// ARTIFACTS
// ============================================================
function ArtifactsPage({ canWrite, onError }: { canWrite: boolean; onError: (message: string) => void }) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [terms, setTerms] = useState<Term[]>([])
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ type: '', period: '', yearFrom: '', yearTo: '' })
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [editing, setEditing] = useState<Artifact | null | undefined>(undefined)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const [artifactPage, catalogs] = await Promise.all([
        api.artifacts.list({ limit: 100, offset, ...(query ? { search: query } : {}), type: filters.type || undefined, period: filters.period || undefined, yearFrom: filters.yearFrom ? Number(filters.yearFrom) : undefined, yearTo: filters.yearTo ? Number(filters.yearTo) : undefined }),
        api.catalogs.list(),
      ])
      setArtifacts((cur) => offset === 0 ? artifactPage.items : [...cur, ...artifactPage.items])
      setHasMore(artifactPage.hasMore)
      setTerms((await Promise.all(catalogs.map((c) => api.catalogs.terms(c.id)))).flat())
    } catch (reason) { onError(errorMessage(reason)) } finally { setLoading(false) }
  }, [onError, query, offset, filters])

  useEffect(() => { void load() }, [load, refreshVersion])

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setLoading(true); setOffset(0); setQuery(search.trim())
  }

  return (
    <section>
      <div className="page-heading">
        <div><span className="eyebrow">QUẢN LÝ BỘ SƯU TẬP</span><h1>Hồ sơ hiện vật</h1><p>Theo dõi và cập nhật thông tin hiện vật trong bộ sưu tập.</p></div>
        {canWrite && <button className="button primary" onClick={() => setEditing(null)}><span className="plus" aria-hidden="true">+</span> Tạo hồ sơ</button>}
      </div>
      <div className="stat-grid">
        <div className="stat-card"><span>TỔNG HỒ SƠ HIỂN THỊ</span><strong>{artifacts.length}</strong><small>Trong danh sách hiện tại</small></div>
        <div className="stat-card"><span>ĐANG Ở BẢN NHÁP</span><strong>{artifacts.filter((i) => i.status === 'DRAFT').length}</strong><small>Sẵn sàng tiếp tục biên tập</small></div>
        <div className="stat-card"><span>THUẬT NGỮ ĐÃ TẠO</span><strong>{terms.length}</strong><small>Trong danh mục chung</small></div>
      </div>
      <div className="data-card">
        <div className="data-card-header">
          <div><h2>Danh sách hiện vật</h2><p>Dữ liệu được cập nhật theo lần chỉnh sửa gần nhất.</p></div>
          <form className="search-form" onSubmit={submitSearch}>
            <label className="sr-only" htmlFor="artifact-search">Tìm hiện vật</label>
            <input id="artifact-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm mã hồ sơ, tên hiện vật…" />
            <button className="button secondary" type="submit">Tìm kiếm</button>
          </form>
        </div>
        <div className="library-filters inventory-filters">{([['type','Loại hiện vật'],['period','Giai đoạn lịch sử'],['yearFrom','Từ năm'],['yearTo','Đến năm']] as const).map(([key,label]) => <label key={key}>{label}<input type={key.startsWith('year')?'number':'text'} value={filters[key]} onChange={(e)=>{setFilters({...filters,[key]:e.target.value});setOffset(0)}} placeholder="Tất cả"/></label>)}</div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>MÃ HỒ SƠ</th><th>TÊN HIỆN VẬT</th><th>PHÂN LOẠI</th><th>TRẠNG THÁI</th><th>CẬP NHẬT</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={6} className="table-state">Đang tải hồ sơ…</td></tr>
              : artifacts.length === 0 ? <tr><td colSpan={6} className="table-state">Chưa có hồ sơ phù hợp. Hãy tạo hồ sơ đầu tiên.</td></tr>
              : artifacts.map((a) => (
                <tr key={a.id}>
                  <td><span className="accession">{a.accessionNumber}</span></td>
                  <td><strong>{a.translations[0]?.title ?? 'Chưa có tiêu đề'}</strong><small className="row-description">{a.translations[0]?.descriptionText || 'Chưa có mô tả'}</small></td>
                  <td><div className="tag-list">{a.terms.length ? a.terms.slice(0, 2).map(({ term }) => <span className="tag" key={term.id}>{term.translations[0]?.label ?? term.code}</span>) : <span className="muted">Chưa phân loại</span>}</div></td>
                  <td><span className="status-badge draft">{a.status === 'DRAFT' ? 'Bản nháp' : a.status}</span></td>
                  <td className="date-cell">{new Intl.DateTimeFormat('vi-VN').format(new Date(a.updatedAt))}</td>
                  <td>{canWrite && <button className="icon-button" aria-label={`Chỉnh sửa ${a.accessionNumber}`} onClick={() => setEditing(a)}>•••</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span>Đang hiển thị {artifacts.length} hồ sơ{hasMore ? '' : ' · Đã hết kết quả'}.</span>
          {hasMore && <button className="button secondary" disabled={loading} onClick={() => setOffset((c) => c + 100)}>Tải thêm</button>}
        </div>
      </div>
      {editing !== undefined && (
        <ArtifactDialog artifact={editing} terms={terms} onClose={() => setEditing(undefined)}
          onSaved={async () => { setEditing(undefined); setOffset(0); setLoading(true); setRefreshVersion((c) => c + 1) }} onError={onError} />
      )}
    </section>
  )
}

function ArtifactDialog({
  artifact, terms, onClose, onSaved, onError,
}: {
  artifact: Artifact | null
  terms: Term[]
  onClose: () => void
  onSaved: () => Promise<void>
  onError: (message: string) => void
}) {
  const translation = artifact?.translations[0]
  const [accessionNumber, setAccessionNumber] = useState(artifact?.accessionNumber ?? '')
  const [title, setTitle] = useState(translation?.title ?? '')
  const [description, setDescription] = useState(translation?.descriptionText ?? '')
  const [termIds, setTermIds] = useState(artifact?.terms.map(({ term }) => term.id) ?? [])
  const [metadata, setMetadata] = useState<MuseumMetadata>(artifact?.metadata ?? {})
  const [titleEn, setTitleEn] = useState(artifact?.translations.find((i) => i.locale === 'en')?.title ?? '')
  const [descriptionEn, setDescriptionEn] = useState(artifact?.translations.find((i) => i.locale === 'en')?.descriptionText ?? '')
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); onError('')
    try {
      if (artifact) {
        await api.artifacts.update(artifact.id, { accessionNumber, title, description, termIds, expectedVersion: artifact.version, metadata, titleEn: titleEn || undefined, descriptionEn: descriptionEn || undefined })
      } else {
        await api.artifacts.create({ accessionNumber, title, description, termIds, metadata, titleEn: titleEn || undefined, descriptionEn: descriptionEn || undefined })
      }
      await onSaved()
    } catch (reason) { onError(errorMessage(reason)) } finally { setSaving(false) }
  }

  const archive = async () => {
    if (!artifact || !window.confirm(`Lưu trữ hồ sơ ${artifact.accessionNumber}?`)) return
    setSaving(true); onError('')
    try {
      await api.artifacts.archive(artifact.id, { expectedVersion: artifact.version })
      await onSaved()
    } catch (reason) { onError(errorMessage(reason)) } finally { setSaving(false) }
  }

  return (
    <div className="modal-backdrop" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="artifact-dialog-title">
        <div className="modal-header">
          <div><span className="eyebrow">{artifact ? 'CẬP NHẬT BỘ SƯU TẬP' : 'THÊM VÀO BỘ SƯU TẬP'}</span><h2 id="artifact-dialog-title">{artifact ? 'Chỉnh sửa hồ sơ' : 'Tạo hồ sơ hiện vật'}</h2></div>
          <button className="close-button" onClick={onClose} aria-label="Đóng">×</button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="span-two">Mã hồ sơ<input autoFocus value={accessionNumber} onChange={(e) => setAccessionNumber(e.target.value)} maxLength={100} required /></label>
            <label className="span-two">Tên hiện vật<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} required /></label>
            <label className="span-two">Mô tả<textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={5} maxLength={20_000} placeholder="Mô tả nguồn gốc, chất liệu hoặc giá trị lịch sử…" /></label>
            <div className="span-two"><MetadataFields value={metadata} onChange={setMetadata} /></div>
            <label className="span-two">English inventory title<input value={titleEn} maxLength={300} onChange={(e) => setTitleEn(e.target.value)} /></label>
            <label className="span-two">English inventory description<textarea value={descriptionEn} maxLength={20000} rows={3} onChange={(e) => setDescriptionEn(e.target.value)} /></label>
            <fieldset className="span-two term-picker">
              <legend>Phân loại theo thuật ngữ</legend>
              {terms.length === 0 ? <p className="muted">Chưa có thuật ngữ. Tạo thuật ngữ trong mục Danh mục.</p> : (
                <div className="checkbox-grid">
                  {terms.map((term) => (
                    <label className="checkbox-label" key={term.id}>
                      <input type="checkbox" checked={termIds.includes(term.id)} onChange={(e) => setTermIds((c) => e.target.checked ? [...c, term.id] : c.filter((id) => id !== term.id))} />
                      {term.translations[0]?.label ?? term.code}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          </div>
          <div className="modal-actions">
            {artifact && <button type="button" className="button danger-ghost" onClick={archive} disabled={saving}>Lưu trữ hồ sơ</button>}
            <span />
            <button type="button" className="button secondary" onClick={onClose}>Hủy</button>
            <button className="button primary" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

// ============================================================
// TAXONOMY
// ============================================================
function TaxonomyPage({ canWrite, onError }: { canWrite: boolean; onError: (message: string) => void }) {
  const [catalogs, setCatalogs] = useState<Catalog[]>([])
  const [catalogId, setCatalogId] = useState('')
  const [terms, setTerms] = useState<Term[]>([])
  const [editing, setEditing] = useState<Term | null | undefined>(undefined)
  const [showCatalogForm, setShowCatalogForm] = useState(false)
  const [loading, setLoading] = useState(true)

  const loadCatalogs = useCallback(async () => {
    try {
      const values = await api.catalogs.list()
      setCatalogs(values)
      setCatalogId((cur) => cur && values.some((i) => i.id === cur) ? cur : values[0]?.id ?? '')
      if (values.length === 0) { setTerms([]); setLoading(false) }
    } catch (reason) { onError(errorMessage(reason)) }
  }, [onError])

  useEffect(() => { void loadCatalogs() }, [loadCatalogs])

  const loadTerms = useCallback(async () => {
    if (!catalogId) return
    try { setTerms(await api.catalogs.terms(catalogId)) } catch (reason) { onError(errorMessage(reason)) } finally { setLoading(false) }
  }, [catalogId, onError])

  useEffect(() => { void loadTerms() }, [loadTerms])

  const currentCatalog = useMemo(() => catalogs.find((i) => i.id === catalogId), [catalogId, catalogs])

  const archive = async (term: Term) => {
    const label = term.translations[0]?.label ?? term.code
    if (!window.confirm(`Lưu trữ thuật ngữ “${label}”?`)) return
    onError('')
    try {
      await api.terms.archive(term.id, { expectedVersion: term.version })
      setLoading(true); await loadTerms(); await loadCatalogs()
    } catch (reason) { onError(errorMessage(reason)) }
  }

  return (
    <section>
      <div className="page-heading">
        <div><span className="eyebrow">TỔ CHỨC TRI THỨC</span><h1>Danh mục & thuật ngữ</h1><p>Quản lý hệ phân loại và các khái niệm dùng chung.</p></div>
        {canWrite && <button className="button primary" onClick={() => setShowCatalogForm(true)}><span className="plus" aria-hidden="true">+</span> Tạo danh mục</button>}
      </div>
      <div className="taxonomy-layout">
        <aside className="catalog-card">
          <div className="panel-heading"><h2>Danh mục</h2><span className="count-pill">{catalogs.length}</span></div>
          {catalogs.map((c) => (
            <button key={c.id} className={catalogId === c.id ? 'catalog-choice selected' : 'catalog-choice'} onClick={() => { if (c.id !== catalogId) { setLoading(true); setCatalogId(c.id) } }}>
              <span className="catalog-icon" aria-hidden="true">▦</span>
              <span><strong>{c.name}</strong><small>{c._count?.terms ?? 0} thuật ngữ</small></span>
              <span className="chevron" aria-hidden="true">›</span>
            </button>
          ))}
          {catalogs.length === 0 && <p className="empty-note">Chưa có danh mục.</p>}
        </aside>
        <div className="terms-card">
          <div className="terms-header">
            <div><span className="eyebrow">DANH MỤC ĐANG CHỌN</span><h2>{currentCatalog?.name ?? 'Chưa có danh mục'}</h2><p>Mã danh mục <code>{currentCatalog?.code ?? '—'}</code></p></div>
            {canWrite && catalogId && <button className="button secondary" onClick={() => setEditing(null)}>+ Thêm thuật ngữ</button>}
          </div>
          {editing !== undefined && canWrite && (
            <TermForm key={editing?.id ?? 'new'} catalogId={catalogId} terms={terms} term={editing}
              onCancel={() => setEditing(undefined)}
              onSaved={async () => { setEditing(undefined); setLoading(true); await loadTerms(); await loadCatalogs() }} onError={onError} />
          )}
          <div className="terms-list">
            {loading ? <div className="table-state">Đang tải thuật ngữ…</div> : terms.length === 0 ? <div className="table-state">Danh mục này chưa có thuật ngữ.</div> : terms.map((term) => (
              <div className="term-row" key={term.id}>
                <span className="term-symbol" aria-hidden="true">⌑</span>
                <div className="term-main"><strong>{term.translations[0]?.label ?? 'Chưa có nhãn'}</strong><small>{term.code}{term.parentId ? ' · Thuật ngữ con' : ''}</small></div>
                <span className="term-usage">{term._count?.artifactLinks ?? 0} hồ sơ</span>
                {canWrite && <div className="term-actions"><button className="text-button" onClick={() => setEditing(term)}>Sửa</button><button className="text-button danger-text" onClick={() => void archive(term)}>Lưu trữ</button></div>}
              </div>
            ))}
          </div>
        </div>
      </div>
      {showCatalogForm && <CatalogDialog onClose={() => setShowCatalogForm(false)} onSaved={async () => { setShowCatalogForm(false); await loadCatalogs() }} onError={onError} />}
    </section>
  )
}

function TermForm({
  catalogId, terms, term, onCancel, onSaved, onError,
}: {
  catalogId: string; terms: Term[]; term: Term | null
  onCancel: () => void; onSaved: () => Promise<void>; onError: (message: string) => void
}) {
  const [code, setCode] = useState(term?.code ?? '')
  const [label, setLabel] = useState(term?.translations[0]?.label ?? '')
  const [description, setDescription] = useState(term?.translations[0]?.description ?? '')
  const [parentId, setParentId] = useState(term?.parentId ?? '')
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); onError('')
    try {
      if (term) {
        await api.terms.update(term.id, { code, label, description, parentId: parentId || null, expectedVersion: term.version })
      } else {
        await api.catalogs.createTerm(catalogId, { code, label, description, parentId: parentId || null })
      }
      await onSaved()
    } catch (reason) { onError(errorMessage(reason)) } finally { setSaving(false) }
  }

  return (
    <form className="inline-form" onSubmit={submit}>
      <div className="panel-heading"><h3>{term ? 'Chỉnh sửa thuật ngữ' : 'Thuật ngữ mới'}</h3><button type="button" className="close-button small-close" onClick={onCancel} aria-label="Đóng">×</button></div>
      <div className="form-grid">
        <label>Mã thuật ngữ<input autoFocus value={code} onChange={(e) => setCode(e.target.value)} maxLength={100} required /></label>
        <label>Tên hiển thị<input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={200} required /></label>
        <label className="span-two">Thuật ngữ cha<select value={parentId} onChange={(e) => setParentId(e.target.value)}><option value="">Không có (cấp gốc)</option>{terms.filter((i) => i.id !== term?.id).map((i) => <option key={i.id} value={i.id}>{i.translations[0]?.label ?? i.code}</option>)}</select></label>
        <label className="span-two">Mô tả<textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} /></label>
      </div>
      <div className="form-actions"><button type="button" className="button secondary" onClick={onCancel}>Hủy</button><button className="button primary" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu thuật ngữ'}</button></div>
    </form>
  )
}

function CatalogDialog({ onClose, onSaved, onError }: { onClose: () => void; onSaved: () => Promise<void>; onError: (message: string) => void }) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); onError('')
    try { await api.catalogs.create({ code, name }); await onSaved() }
    catch (reason) { onError(errorMessage(reason)) } finally { setSaving(false) }
  }
  return (
    <div className="modal-backdrop" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="modal-card compact-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-dialog-title">
        <div className="modal-header"><div><span className="eyebrow">TỔ CHỨC TRI THỨC</span><h2 id="catalog-dialog-title">Tạo danh mục</h2></div><button className="close-button" onClick={onClose} aria-label="Đóng">×</button></div>
        <form onSubmit={submit} className="login-form">
          <label>Mã danh mục<input autoFocus value={code} onChange={(e) => setCode(e.target.value)} maxLength={50} placeholder="VD: MATERIALS" required /></label>
          <label>Tên danh mục<input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required /></label>
          <div className="modal-actions"><span /><button type="button" className="button secondary" onClick={onClose}>Hủy</button><button className="button primary" disabled={saving}>{saving ? 'Đang lưu…' : 'Tạo danh mục'}</button></div>
        </form>
      </section>
    </div>
  )
}

// ============================================================
// HELPERS
// ============================================================
function errorMessage(reason: unknown): string {
  if (reason instanceof ApiError && reason.status >= 500) {
    return 'Không thể kết nối dịch vụ. Hãy kiểm tra API và cơ sở dữ liệu đang chạy.'
  }
  return reason instanceof Error ? reason.message : 'Đã xảy ra lỗi không xác định.'
}

export default App