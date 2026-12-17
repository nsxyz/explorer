import { t } from '../messages';
import { useId, type ChangeEvent, type ReactNode } from 'react';

interface NsxyzDslEditorProps {
  value: string;
  description: string;
  status?: ReactNode;
  actions?: ReactNode;
  onChange: (value: string) => void;
}

export function NsxyzDslEditor({ value, description, status, actions, onChange }: NsxyzDslEditorProps) {
  const editorId = useId();
  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    onChange(event.target.value);
  }

  return (
    <div className="nsxyzdsl-editor">
      <span className="nsxyzdsl-editor-heading">
        <label htmlFor={editorId}>{t("Spatial declarations")}</label>
        {actions ? <span className="nsxyzdsl-editor-actions">{actions}</span> : null}
      </span>
      <small>{description}</small>
      {status ? <span className="nsxyzdsl-editor-status">{status}</span> : null}
      <textarea id={editorId} spellCheck={false} value={value} wrap="off" onChange={handleChange} />
    </div>
  );
}
