import React, { useState } from 'react';
import { Bold, Italic, List, Copy, Check, Sparkles, Eraser } from 'lucide-react';

/**
 * Mini toolbar style Word for textareas (Observaciones, notas, etc.)
 */
export default function WordToolbar({ value = '', onChange, label = 'Observaciones / Diagnóstico', rows = 4, placeholder = '' }) {
  const [copied, setCopied] = useState(false);

  // Wrap selected text or insert prefix
  const handleFormat = (type) => {
    let newText = value;
    if (type === 'bold') {
      newText = value ? `${value} **texto en negrita**` : '**texto en negrita**';
    } else if (type === 'italic') {
      newText = value ? `${value} *texto en cursiva*` : '*texto en cursiva*';
    } else if (type === 'list') {
      newText = value ? `${value}\n• ` : '• ';
    } else if (type === 'clear') {
      newText = value.replace(/[*_•]/g, '').trim();
    }
    onChange(newText);
  };

  const handleCopy = () => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-full space-y-1.5 select-text">
      {label && (
        <div className="flex items-center justify-between">
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            {label}
          </label>
          <span className="text-[10px] text-slate-400 font-medium">Edición estilo Word • Seleccionable</span>
        </div>
      )}

      {/* Word Toolbar */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm focus-within:ring-2 focus-within:ring-red-100 focus-within:border-red-400 transition-all">
        <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleFormat('bold')}
              title="Negrita (**texto**)"
              className="p-1.5 hover:bg-slate-200 text-slate-700 font-bold rounded transition-colors flex items-center gap-1"
            >
              <Bold size={14} />
              <span className="text-[11px]">B</span>
            </button>
            <button
              type="button"
              onClick={() => handleFormat('italic')}
              title="Cursiva (*texto*)"
              className="p-1.5 hover:bg-slate-200 text-slate-700 rounded transition-colors flex items-center gap-1"
            >
              <Italic size={14} />
              <span className="italic text-[11px]">I</span>
            </button>
            <div className="h-4 w-px bg-slate-300 mx-1" />
            <button
              type="button"
              onClick={() => handleFormat('list')}
              title="Insertar Viñeta (•)"
              className="p-1.5 hover:bg-slate-200 text-slate-700 rounded transition-colors flex items-center gap-1"
            >
              <List size={14} />
              <span className="text-[11px]">Lista</span>
            </button>
            <button
              type="button"
              onClick={() => handleFormat('clear')}
              title="Limpiar Formato"
              className="p-1.5 hover:bg-slate-200 text-slate-600 rounded transition-colors flex items-center gap-1"
            >
              <Eraser size={14} />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!value}
              className="p-1.5 hover:bg-slate-200 text-slate-600 disabled:opacity-40 rounded transition-colors flex items-center gap-1 text-[11px] font-semibold"
              title="Copiar todo el texto al portapapeles"
            >
              {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
        </div>

        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          placeholder={placeholder || 'Escribe tus observaciones o diagnóstico técnico aquí (soporta formato Word, selección de texto, copiado y pegado)...'}
          className="w-full px-4 py-3 text-slate-800 text-sm font-normal bg-white focus:outline-none resize-y select-text leading-relaxed placeholder-slate-400"
        />
      </div>
    </div>
  );
}
