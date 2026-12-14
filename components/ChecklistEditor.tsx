import React, { useLayoutEffect, useRef, useState } from 'react';
import type { ChecklistItem } from '../types';

interface ChecklistEditorProps {
    item: ChecklistItem;
    title: string;
    onSave: (id: string, content: string) => Promise<void>;
    onClose: () => void;
}

export default function ChecklistEditor({ item, title, onSave, onClose }: ChecklistEditorProps) {
    const [draft, setDraft] = useState(item.content);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const input = useRef<HTMLTextAreaElement>(null);
    const content = draft.trim();

    useLayoutEffect(() => {
        const field = input.current;
        if (!field) return;
        field.focus({ preventScroll: true });
        field.setSelectionRange(field.value.length, field.value.length);
        field.form?.scrollIntoView({ block: 'nearest' });
    }, []);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!content || saving) return;
        if (content === item.content) return onClose();
        setSaving(true);
        setFailed(false);
        try {
            await onSave(item.id, content);
            onClose();
        } catch {
            setSaving(false);
            setFailed(true);
        }
    };

    return (
        <form className="checklist-editor" onSubmit={submit} aria-busy={saving}
            onKeyDown={e => {
                // 한글 조합을 확정하는 Enter와 조합을 취소하는 Esc는 입력기에 맡긴다.
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                if (e.key === 'Escape' && !saving) {
                    e.preventDefault();
                    onClose();
                } else if (e.key === 'Enter' && !e.shiftKey && e.target === input.current) {
                    e.preventDefault();
                    e.currentTarget.requestSubmit();
                }
            }}>
            <textarea ref={input} aria-label={title + ' 항목 수정'} rows={2} value={draft}
                readOnly={saving} onChange={e => setDraft(e.target.value)} />
            {failed && <p role="alert">저장하지 못했습니다. 다시 시도해 주세요.</p>}
            <div className="checklist-actions">
                <button type="button" disabled={saving} onClick={onClose}>취소</button>
                <button type="submit" disabled={saving || !content}>{saving ? '저장 중' : '저장'}</button>
            </div>
        </form>
    );
}
