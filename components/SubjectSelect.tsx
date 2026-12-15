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

export function useOptionPanel(
  trigger: React.RefObject<HTMLElement | null>, list: React.RefObject<HTMLDivElement | null>,
  expanded: boolean, count: number, active: number, dismiss: () => void
) {
  const dismissRef = useRef(dismiss);
  useLayoutEffect(() => { dismissRef.current = dismiss; });
  useLayoutEffect(() => {
    if (!expanded) return;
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
      panel.style.setProperty('--available-width', Math.max(0, width - 16) + 'px');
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
      if (!button.contains(target) && !panel.contains(target)) dismissRef.current();
    };
    const resize = new ResizeObserver(position);
    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) dismissRef.current();
    });
    position();
    resize.observe(button);
    resize.observe(panel);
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
  }, [expanded, count, trigger, list]);

  useLayoutEffect(() => {
    const panel = list.current;
    const item = panel?.querySelectorAll<HTMLElement>('[role="option"]')[active];
    if (!panel || !item) return;
    const bottom = item.offsetTop + item.offsetHeight;
    if (item.offsetTop < panel.scrollTop) panel.scrollTop = item.offsetTop;
    else if (bottom > panel.scrollTop + panel.clientHeight) panel.scrollTop = bottom - panel.clientHeight;
  }, [active, expanded, count, list]);
}

export interface SelectOption {
  value: string;
  text: string;
  detail?: string;
  group?: string;
  disabled?: boolean;
  gender?: string;
}

interface OptionSelectProps extends Omit<SubjectSelectProps, 'options' | 'placeholder'> {
  id?: string;
  title?: string;
  required?: boolean;
  options: SelectOption[];
  menuClassName?: string;
  subjectColors?: boolean;
}

export function OptionSelect({
  id, title, required, label, value, onChange, options, className = '', menuClassName = '', subjectColors = false, disabled = false
}: OptionSelectProps) {
  const listId = useId();
  const settings = React.useContext(SubjectSettingsContext);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const selectable = options.flatMap((item, i) => item.disabled ? [] : [i]);
  const blocked = disabled || !selectable.length;
  const expanded = !blocked && cursor !== null;
  const selected = options.findIndex(item => item.value === value);
  const initial = selectable.includes(selected) ? selected : selectable[0];
  const active = cursor !== null && selectable.includes(cursor) ? cursor : initial;
  useLayoutEffect(() => { if (blocked) setCursor(null); }, [blocked]);
  const display = options[selected]?.text || value || label;
  const tint = (item: string) => subjectColors
    ? { 'data-subject': item || undefined, style: subjectStyle(item, settings) } : {};

  useOptionPanel(trigger, list, expanded, options.length, active, () => setCursor(null));

  const choose = (next: string) => {
    setCursor(null);
    trigger.current?.focus({ preventScroll: true });
    if (next !== value) onChange(next);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.nativeEvent.isComposing) return;
    const last = selectable.length - 1;
    const index = selectable.indexOf(active);
    switch (event.key) {
      case 'ArrowDown': setCursor(expanded ? selectable[Math.min(last, index + 1)] : initial); break;
      case 'ArrowUp': setCursor(expanded ? selectable[Math.max(0, index - 1)] : selected < 0 ? selectable[last] : initial); break;
      case 'Home': setCursor(selectable[0]); break;
      case 'End': setCursor(selectable[last]); break;
      case 'PageUp': setCursor(selectable[Math.max(0, index - 8)]); break;
      case 'PageDown': setCursor(selectable[Math.min(last, index + 8)]); break;
      case 'Enter':
      case ' ':
        if (expanded) choose(options[active].value);
        else setCursor(initial);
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
      {...tint(value)} id={id} title={title ?? display} data-gender={options[selected]?.gender}
      aria-required={required} aria-invalid={required && !value || undefined}
      aria-label={label} aria-haspopup="listbox" disabled={blocked}
      aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
      aria-activedescendant={expanded ? listId + '-' + active : undefined}
      onKeyDown={onKeyDown} onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        setCursor(expanded ? null : initial);
      }}>
      <span>{display}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 9 6.5 6.5L18.5 9" /></svg>
    </button>
    {expanded && createPortal(
      <div ref={list} role="listbox" id={listId} aria-label={label} className={'subject-options ' + (subjectColors ? 'subject-colors ' : '') + menuClassName}
        onMouseDown={event => event.preventDefault()} onClick={event => event.stopPropagation()}>
        {options.map((item, i) =>
          <React.Fragment key={item.value}>
            {item.group && item.group !== options[i - 1]?.group && <div className="option-group" role="presentation">{item.group}</div>}
            <div id={listId + '-' + i} role="option" aria-selected={item.value === value}
              {...tint(item.value)} data-gender={item.gender} aria-disabled={item.disabled}
              data-active={i === active} onClick={() => { if (!item.disabled) choose(item.value); }}>
              <span>{item.text}{item.detail && <small>{item.detail}</small>}</span>
              {item.value === value && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.8 4.8L19 7" /></svg>}
            </div>
          </React.Fragment>
        )}
      </div>,
      trigger.current?.closest('.workspace') ?? document.body
    )}
  </>;
}
