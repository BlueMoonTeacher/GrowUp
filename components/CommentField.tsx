import React, { useLayoutEffect, useRef } from 'react';

// Keep the whole sentence visible on tablets without CSS field-sizing support.
export function CommentField(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
    const element = useRef<HTMLTextAreaElement>(null);
    useLayoutEffect(() => {
        const field = element.current;
        if (!field || CSS.supports('field-sizing', 'content')) return;
        let width = 0;
        const resize = () => {
            if (field.clientWidth === width) return;
            width = field.clientWidth;
            field.style.height = 'auto';
            field.style.height = field.scrollHeight + field.offsetHeight - field.clientHeight + 'px';
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(field);
        return () => observer.disconnect();
    }, [props.value]);
    return <textarea ref={element} {...props} />;
}
