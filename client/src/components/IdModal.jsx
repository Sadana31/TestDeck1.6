import { useState } from 'react';
import { t } from '../i18n/index.js';
import { Field, Modal } from './ui.jsx';

// Edit a run or cycle ID. The box itself stops at 40 characters and refuses other characters; the message is shown in this window.
export default function IdModal({ title, value, onSave, onClose }) {
  const [v, setV] = useState(value);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const change = (e) => {
    const raw = e.target.value, clean = raw.replace(/[^A-Za-z0-9._-]/g, '');
    setNote(clean !== raw ? t('id.rule') : '');
    setV(clean.slice(0, 40));
  };
  const save = async (e) => {
    e.preventDefault();
    try { await onSave(v.trim()); onClose(); } catch (err) { setError(err.message); }
  };
  return (
    <Modal title={title} onClose={onClose} size="max-w-md">
      <form className="space-y-3" onSubmit={save}>
        <Field label={t('id.label')} hint={`${t('id.rule')} · ${v.length}/40`}>
          <input className="input font-mono" maxLength={40} autoFocus value={v} onChange={change} aria-describedby="id-note" />
        </Field>
        <p id="id-note" role="alert" className="min-h-5 text-sm text-red-600">{error || note}</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn-primary" disabled={!v.trim() || v === value}>{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  );
}
