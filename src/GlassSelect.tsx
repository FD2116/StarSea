import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

type SelectOption = { value: string; label: string; description?: string; icon?: ReactNode };
type Props = {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  className?: string;
  compact?: boolean;
};

// One shared input-modality signal keeps pointer clicks quiet without hiding keyboard focus.
let modalityUsers = 0;
let stopModality: (() => void) | undefined;
function useInputModality() {
  useEffect(() => {
    if (modalityUsers++ === 0) {
      const root = document.documentElement;
      root.dataset.starseaInput = 'pointer';
      const pointer = () => { root.dataset.starseaInput = 'pointer'; };
      const keyboard = (event: globalThis.KeyboardEvent) => {
        const target = event.target as HTMLElement;
        if (!event.metaKey && !event.ctrlKey && !event.altKey && (event.key === 'Tab' || target.tagName === 'BUTTON' || target.tagName === 'A')) root.dataset.starseaInput = 'keyboard';
      };
      document.addEventListener('pointerdown', pointer, true);
      document.addEventListener('keydown', keyboard, true);
      stopModality = () => { document.removeEventListener('pointerdown', pointer, true); document.removeEventListener('keydown', keyboard, true); delete root.dataset.starseaInput; };
    }
    return () => { if (--modalityUsers === 0) { stopModality?.(); stopModality = undefined; } };
  }, []);
}

export default function GlassSelect({ label, value, options, onChange, className = '', compact = false }: Props) {
  useInputModality();
  const id = useId();
  const menuId = `select-${id}`;
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const typed = useRef('');
  const typedTimer = useRef<ReturnType<typeof setTimeout>>();
  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value));
  const [highlighted, setHighlighted] = useState(selectedIndex);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const selected = options[selectedIndex];
  const openMenu = (index = selectedIndex) => { setHighlighted(index); setPosition(null); setOpen(true); };
  const closeMenu = (restoreFocus = false) => { setOpen(false); if (restoreFocus) trigger.current?.focus({ preventScroll: true }); };
  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    closeMenu(true);
    if (option.value !== value) onChange(option.value);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    const updatePosition = () => {
      const anchor = trigger.current;
      const floating = menu.current;
      if (!anchor || !floating) return;
      const rect = anchor.getBoundingClientRect();
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportTop = viewport?.offsetTop ?? 0;
      if (rect.bottom < viewportTop + 4 || rect.top > viewportTop + viewportHeight - 4) { closeMenu(); return; }
      const margin = 12, gap = 9;
      const below = viewportTop + viewportHeight - rect.bottom - margin - gap;
      const above = rect.top - viewportTop - margin - gap;
      const desiredHeight = Math.min(floating.scrollHeight, 370);
      const placeAbove = below < desiredHeight && above > below;
      const maxHeight = Math.max(100, Math.min(370, placeAbove ? above : below));
      const height = Math.min(desiredHeight, maxHeight);
      const width = Math.min(Math.max(rect.width, compact ? 232 : 248), viewportWidth - margin * 2);
      const left = Math.max(margin, Math.min(compact ? rect.right - width : rect.left, viewportWidth - margin - width));
      const top = placeAbove ? Math.max(viewportTop + margin, rect.top - gap - height) : rect.bottom + gap;
      setPosition({ position: 'fixed', left, top, width, maxHeight, '--select-origin': placeAbove ? 'bottom right' : 'top right' } as CSSProperties);
    };
    updatePosition();
    const onPointer = (event: PointerEvent) => { const target = event.target as Node; if (!trigger.current?.contains(target) && !menu.current?.contains(target)) closeMenu(); };
    const onScroll = (event: Event) => { if (!menu.current?.contains(event.target as Node)) updatePosition(); };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', updatePosition);
    viewport?.addEventListener('resize', updatePosition);
    viewport?.addEventListener('scroll', updatePosition);
    return () => { document.removeEventListener('pointerdown', onPointer, true); document.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', updatePosition); viewport?.removeEventListener('resize', updatePosition); viewport?.removeEventListener('scroll', updatePosition); };
  }, [open, compact, options.length]);

  useEffect(() => { if (open) document.getElementById(`${menuId}-option-${highlighted}`)?.scrollIntoView({ block: 'nearest' }); }, [open, highlighted, menuId]);
  useEffect(() => () => { clearTimeout(typedTimer.current); }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) openMenu();
      else setHighlighted(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (!open) openMenu(event.key === 'Home' ? 0 : last);
      else setHighlighted(event.key === 'Home' ? 0 : last);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(highlighted); else openMenu();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); closeMenu(true);
    } else if (event.key === 'Tab') {
      closeMenu();
    } else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      typed.current += event.key.toLocaleLowerCase();
      clearTimeout(typedTimer.current);
      typedTimer.current = setTimeout(() => { typed.current = ''; }, 700);
      const found = options.findIndex(option => option.label.toLocaleLowerCase().startsWith(typed.current) || option.value.toLocaleLowerCase().startsWith(typed.current));
      if (found >= 0) { if (!open) openMenu(found); else setHighlighted(found); }
    }
  };

  if (!selected) return null;
  return <div className={`glass-select ${compact ? 'is-compact' : ''} ${className}`}>
    <button ref={trigger} type="button" className="glass-select-trigger" role="combobox" aria-label={label} aria-expanded={open} aria-haspopup="listbox" aria-controls={open ? menuId : undefined} aria-activedescendant={open ? `${menuId}-option-${highlighted}` : undefined} onClick={() => open ? closeMenu() : openMenu()} onKeyDown={onKeyDown}>
      {selected.icon && <span className="select-trigger-icon">{selected.icon}</span>}<span className="select-trigger-label">{selected.label}</span><ChevronDown className="select-chevron" size={15} />
    </button>
    {open && createPortal(<div ref={menu} className="glass-select-menu" style={position ?? { position: 'fixed', visibility: 'hidden' }} onPointerDown={event => { if (event.pointerType === 'mouse') event.preventDefault(); }}>
      <div className="select-menu-heading" id={`${menuId}-label`}>{label}</div>
      <div role="listbox" id={menuId} aria-labelledby={`${menuId}-label`} className="select-options">{options.map((option, index) => <div key={option.value} id={`${menuId}-option-${index}`} role="option" aria-selected={option.value === value} className={`glass-select-option ${index === highlighted ? 'is-highlighted' : ''} ${option.value === value ? 'is-selected' : ''}`} onPointerMove={() => setHighlighted(index)} onClick={() => choose(index)}>
        {option.icon && <span className="select-option-icon">{option.icon}</span>}<div className="select-option-copy"><strong>{option.label}</strong>{option.description && <span>{option.description}</span>}</div><span className="select-option-check">{option.value === value && <Check size={16} />}</span>
      </div>)}</div>
    </div>, document.body)}
  </div>;
}
