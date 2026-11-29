// Segmented tab bar used on phones/tablets in place of resizable split panes
function MobileTabs({ tabs, active, onChange }) {
  return (
    <div className="flex shrink-0 border-b border-base-300 bg-base-100" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className={`relative flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm font-medium transition-colors ${
            active === t.id ? "text-base-content" : "muted"
          }`}
        >
          {t.label}
          {t.badge}
          {active === t.id && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" />}
        </button>
      ))}
    </div>
  );
}

export default MobileTabs;
