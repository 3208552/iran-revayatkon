import { useEffect, useRef } from 'react';

type RichTextEditorProps = {
  value: string;
  disabled?: boolean;
  onChange: (nextValue: string) => void;
};

function runCommand(command: string, value?: string) {
  document.execCommand(command, false, value);
}

export function RichTextEditor({
  value,
  disabled = false,
  onChange,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!editorRef.current || document.activeElement === editorRef.current) {
      return;
    }

    if (editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  return (
    <div className={`rich-editor${disabled ? ' is-disabled' : ''}`}>
      <div className="rich-toolbar">
        <button
          className="ghost-button mini-button"
          disabled={disabled}
          onClick={() => runCommand('bold')}
          type="button"
        >
          B
        </button>
        <button
          className="ghost-button mini-button"
          disabled={disabled}
          onClick={() => runCommand('italic')}
          type="button"
        >
          I
        </button>
        <button
          className="ghost-button mini-button"
          disabled={disabled}
          onClick={() => runCommand('insertUnorderedList')}
          type="button"
        >
          •
        </button>
        <button
          className="ghost-button mini-button"
          disabled={disabled}
          onClick={() => {
            const url = window.prompt('پیوند راهنما را وارد کنید');
            if (url) {
              runCommand('createLink', url);
            }
          }}
          type="button"
        >
          لینک
        </button>
      </div>

      <div
        ref={editorRef}
        className="rich-surface"
        contentEditable={!disabled}
        dir="rtl"
        onInput={(event) => onChange(event.currentTarget.innerHTML)}
        suppressContentEditableWarning
      />
    </div>
  );
}
