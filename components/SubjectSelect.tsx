import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SubjectSetting } from '../types';
import { subjectStyle } from '../utils/subjectColors';
import './SubjectSelect.css';

export const SubjectSettingsContext = React.createContext<SubjectSetting[] | undefined>(undefined);

interface SubjectSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function SubjectSelect({ options, placeholder, label, ...props }: SubjectSelectProps) {
  const choices = [...new Set(placeholder === undefined ? options : ['', ...options])];
  return <OptionSelect {...props} label={label} subjectColors
    options={choices.map(value => ({ value, text: value || placeholder || label }))} />;
}

interface OptionSelectProps extends Omit<SubjectSelectProps, 'options' | 'placeholder'> {
  options: { value: string; text: string; detail?: string }[];
  menuClassName?: string;
  subjectColors?: boolean;
}

export function OptionSelect({
  label, value, onChange, options, className = '', menuClassName = '', subjectColors = false, disabled = false
}: OptionSelectProps) {
  const listId = useId();
  const settings = React.useContext(SubjectSettingsContext);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const blocked = disabled || !options.length;
  const expanded = !blocked && cursor !== null;
  const active = Math.min(cursor ?? 0, options.length - 1);
  const selected = options.findIndex(item => item.value === value);
  const display = options[selected]?.text || value || label;
  const tint = (item: string) => subjectColors
    ? { 'data-subject': item || undefined, style: subjectStyle(item, settings) } : {};

  useLayoutEffect(() => {
    if (!expanded) {
      if (blocked) setCursor(null);
      return;
    }
    const button = trigger.current!;
    const panel = list.current!;
    const viewport = window.visualViewport;
    const position = () => {
      const rect = button.getBoundingClientRect();
      const x = viewport?.offsetLeft ?? 0;
      const y = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? document.documentElement.clientWidth;
      const height = viewport?.height ?? window.innerHeight;
      panel.style.setProperty('--trigger-width', rect.width + 'px');
      panel.style.maxWidth = Math.max(0, width - 16) + 'px';
      const panelWidth = panel.getBoundingClientRect().width;
      const left = Math.max(x + 8, Math.min(rect.left, x + width - panelWidth - 8));
      const below = y + height - rect.bottom - 14;
      const above = rect.top - y - 14;
      const maxHeight = Math.min(600, panel.scrollHeight + 2);
      const flip = below < maxHeight && above > below;
      panel.style.left = left + 'px';
      panel.style.top = (flip ? rect.top - 6 : rect.bottom + 6) + 'px';
      panel.style.transform = flip ? 'translateY(-100%)' : 'none';
      panel.style.maxHeight = Math.max(0, Math.min(600, flip ? above : below)) + 'px';
    };
    const dismissOutside = (event: Event) => {
      const target = event.target as Node;
      if (!button.contains(target) && !panel.contains(target)) setCursor(null);
    };
    const resize = new ResizeObserver(position);
    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setCursor(null);
    });
    position();
    resize.observe(button);
    visibility.observe(button);
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside, true);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    viewport?.addEventListener('resize', position);
    return () => {
      resize.disconnect();
      visibility.disconnect();
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside, true);
      document.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
      viewport?.removeEventListener('resize', position);
    };
  }, [expanded, blocked, options.length]);

  useLayoutEffect(() => {
    const panel = list.current;
    const item = panel?.children[active] as HTMLElement | undefined;
    if (!panel || !item) return;
    const bottom = item.offsetTop + item.offsetHeight;
    if (item.offsetTop < panel.scrollTop) panel.scrollTop = item.offsetTop;
    else if (bottom > panel.scrollTop + panel.clientHeight) panel.scrollTop = bottom - panel.clientHeight;
  }, [active, expanded]);

  const choose = (next: string) => {
    setCursor(null);
    trigger.current?.focus({ preventScroll: true });
    if (next !== value) onChange(next);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    switch (event.key) {
      case 'ArrowDown': setCursor(expanded ? Math.min(last, active + 1) : Math.max(0, selected)); break;
      case 'ArrowUp': setCursor(expanded ? Math.max(0, active - 1) : selected < 0 ? last : selected); break;
      case 'Home': setCursor(0); break;
      case 'End': setCursor(last); break;
      case 'Enter':
      case ' ':
        if (expanded) choose(options[active].value);
        else setCursor(Math.max(0, selected));
        break;
      case 'Escape':
        if (!expanded) return;
        setCursor(null);
        break;
      case 'Tab': setCursor(null); return;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  return <>
    <button ref={trigger} type="button" role="combobox" className={'subject-select ' + className}
      {...tint(value)} title={display}
      aria-label={label} aria-haspopup="listbox" disabled={blocked}
      aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
      aria-activedescendant={expanded ? listId + '-' + active : undefined}
      onKeyDown={onKeyDown} onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        setCursor(expanded ? null : Math.max(0, selected));
      }}>
      <span>{display}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 9 6.5 6.5L18.5 9" /></svg>
    </button>
    {expanded && createPortal(
      <div ref={list} role="listbox" id={listId} aria-label={label} className={'subject-options ' + menuClassName}
        onMouseDown={event => event.preventDefault()}>
        {options.map((item, i) =>
          <div key={item.value} id={listId + '-' + i} role="option" aria-selected={item.value === value}
            {...tint(item.value)} data-active={i === active} onClick={() => choose(item.value)}>
            <span>{item.text}{item.detail && <small>{item.detail}</small>}</span>
            {item.value === value && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.8 4.8L19 7" /></svg>}
          </div>
        )}
      </div>,
      trigger.current?.closest('.workspace') ?? document.body
    )}
  </>;
}
