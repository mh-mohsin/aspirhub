import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Quote,
  Link2,
  Minus,
  Undo2,
  Redo2,
  RemoveFormatting,
  Highlighter,
  Baseline,
  Table as TableIcon,
  Plus,
  Trash2,
  Rows3,
  Columns3,
  X,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

type ActivePopover = 'color' | 'highlight' | 'table' | 'link' | null;

const TEXT_COLOR_PRESETS = [
  { label: 'Black', value: '#111827' },
  { label: 'Slate', value: '#475569' },
  { label: 'Red', value: '#dc2626' },
  { label: 'Orange', value: '#ea580c' },
  { label: 'Amber', value: '#b45309' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Teal', value: '#0d9488' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Purple', value: '#7c3aed' },
];

const HIGHLIGHT_PRESETS = [
  { label: 'Yellow', value: '#fef08a' },
  { label: 'Green', value: '#bbf7d0' },
  { label: 'Blue', value: '#bfdbfe' },
  { label: 'Pink', value: '#fbcfe8' },
  { label: 'Orange', value: '#fed7aa' },
  { label: 'Purple', value: '#e9d5ff' },
];

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function normalizeEmptyHtml(html: string): string {
  const cleaned = html.trim();
  if (!cleaned || cleaned === '<br>' || cleaned === '<p><br></p>' || cleaned === '<div><br></div>') {
    return '';
  }
  return html;
}

function stripLeadingStyleBlock(html: string): string {
  return html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').trim();
}

const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write your study note here — format headings, colors, highlights, lists, and tables just like a document editor...',
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string>('');
  const savedRangeRef = useRef<Range | null>(null);

  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [blockFormat, setBlockFormat] = useState<string>('p');
  const [selectedTextColor, setSelectedTextColor] = useState('#111827');
  const [selectedHighlight, setSelectedHighlight] = useState('#fef08a');
  const [activeStates, setActiveStates] = useState({
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    insertUnorderedList: false,
    insertOrderedList: false,
    justifyLeft: false,
    justifyCenter: false,
    justifyRight: false,
  });
  const [isInsideTable, setIsInsideTable] = useState(false);

  // Table builder state
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [tableHasHeader, setTableHasHeader] = useState(true);

  // Link popover state
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState('');

  // Sync external value changes without disrupting cursor during typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current) {
      const nextHtml = stripLeadingStyleBlock(value || '');
      el.innerHTML = nextHtml;
      lastEmittedRef.current = value || '';
    }
  }, [value]);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const rawHtml = el.innerHTML;
    const normalized = normalizeEmptyHtml(rawHtml);
    lastEmittedRef.current = normalized;
    onChange(normalized);
  }, [onChange]);

  const saveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  }, []);

  const getActiveTableCell = useCallback((): HTMLTableCellElement | null => {
    const sel = window.getSelection();
    const node =
      (sel && sel.rangeCount > 0 ? sel.getRangeAt(0).startContainer : null) ||
      savedRangeRef.current?.startContainer ||
      null;
    if (!node || !editorRef.current || !editorRef.current.contains(node)) return null;
    const element = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
    return element ? (element.closest('td, th') as HTMLTableCellElement | null) : null;
  }, []);

  const updateToolbarState = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const anchor = sel.anchorNode;
    if (!anchor || !el.contains(anchor)) return;

    saveSelection();

    try {
      setActiveStates({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strikeThrough: document.queryCommandState('strikeThrough'),
        insertUnorderedList: document.queryCommandState('insertUnorderedList'),
        insertOrderedList: document.queryCommandState('insertOrderedList'),
        justifyLeft: document.queryCommandState('justifyLeft'),
        justifyCenter: document.queryCommandState('justifyCenter'),
        justifyRight: document.queryCommandState('justifyRight'),
      });

      const currentBlock = (document.queryCommandValue('formatBlock') || 'p')
        .toString()
        .replace(/[<>]/g, '')
        .toLowerCase();
      if (['p', 'h1', 'h2', 'h3', 'blockquote'].includes(currentBlock)) {
        setBlockFormat(currentBlock);
      } else {
        setBlockFormat('p');
      }
    } catch {
      // Ignore queryCommandState errors on unsupported nodes
    }

    const node = anchor.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor.parentElement;
    setIsInsideTable(Boolean(node && node.closest('table')));
  }, [saveSelection]);

  useEffect(() => {
    const handleSelectionChange = () => updateToolbarState();
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [updateToolbarState]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(event.target as Node)) {
        setActivePopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const execCommand = (command: string, commandValue?: string) => {
    restoreSelection();
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // styleWithCSS may not exist in every browser
    }
    document.execCommand(command, false, commandValue);
    emitChange();
    updateToolbarState();
  };

  const handleHeadingChange = (tag: string) => {
    setBlockFormat(tag);
    restoreSelection();
    document.execCommand('formatBlock', false, `<${tag}>`);
    emitChange();
    updateToolbarState();
  };

  const handleBlockquoteToggle = () => {
    if (blockFormat === 'blockquote') {
      execCommand('formatBlock', '<p>');
    } else {
      execCommand('formatBlock', '<blockquote>');
    }
  };

  const handleApplyTextColor = (color: string) => {
    setSelectedTextColor(color);
    execCommand('foreColor', color);
    setActivePopover(null);
  };

  const handleApplyHighlight = (color: string) => {
    if (color === 'transparent') {
      execCommand('hiliteColor', 'transparent');
      setActivePopover(null);
      return;
    }
    setSelectedHighlight(color);
    restoreSelection();
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // ignore
    }
    const ok = document.execCommand('hiliteColor', false, color);
    if (!ok) {
      document.execCommand('backColor', false, color);
    }
    emitChange();
    updateToolbarState();
    setActivePopover(null);
  };

  const handleClearFormatting = () => {
    restoreSelection();
    document.execCommand('removeFormat', false);
    document.execCommand('formatBlock', false, '<p>');
    emitChange();
    updateToolbarState();
  };

  const handleInsertTable = () => {
    const rows = Math.max(1, Math.min(10, Number(tableRows) || 3));
    const cols = Math.max(1, Math.min(8, Number(tableCols) || 3));

    const headerCells = Array.from({ length: cols }, (_, c) =>
      `<th style="border:1px solid #d1d5db;padding:8px 12px;background-color:#f3f4f6;font-weight:700;text-align:left;">Heading ${c + 1}</th>`
    ).join('');

    const bodyRowsCount = tableHasHeader ? Math.max(1, rows - 1) : rows;
    const bodyRows = Array.from({ length: bodyRowsCount }, (_, r) => {
      const cells = Array.from({ length: cols }, () =>
        `<td style="border:1px solid #d1d5db;padding:8px 12px;text-align:left;vertical-align:top;${
          r % 2 === 1 ? 'background-color:#f9fafb;' : ''
        }"><br></td>`
      ).join('');
      return `<tr>${cells}</tr>`;
    }).join('');

    const thead = tableHasHeader ? `<thead><tr>${headerCells}</tr></thead>` : '';
    const tableHtml = `<div class="aspirhub-rte-table-wrap"><table style="width:100%;border-collapse:collapse;margin:8px 0;">${thead}<tbody>${bodyRows}</tbody></table></div><p><br></p>`;

    restoreSelection();
    const ok = document.execCommand('insertHTML', false, tableHtml);
    if (!ok && editorRef.current) {
      editorRef.current.insertAdjacentHTML('beforeend', tableHtml);
    }
    emitChange();
    updateToolbarState();
    setActivePopover(null);
  };

  const handleAddTableRow = () => {
    const cell = getActiveTableCell();
    if (!cell) return;
    const row = cell.parentElement as HTMLTableRowElement | null;
    if (!row) return;
    const table = row.closest('table');
    if (!table) return;

    const colCount = row.cells.length || 1;
    const newRow = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement('td');
      td.setAttribute('style', 'border:1px solid #d1d5db;padding:8px 12px;text-align:left;vertical-align:top;');
      td.innerHTML = '<br>';
      newRow.appendChild(td);
    }

    if (row.parentElement?.tagName === 'THEAD') {
      let tbody = table.querySelector('tbody');
      if (!tbody) {
        tbody = document.createElement('tbody');
        table.appendChild(tbody);
      }
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      row.after(newRow);
    }
    emitChange();
  };

  const handleDeleteTableRow = () => {
    const cell = getActiveTableCell();
    if (!cell) return;
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = row?.closest('table');
    if (!row || !table) return;

    const totalRows = table.querySelectorAll('tr').length;
    if (totalRows <= 1) {
      const wrap = table.closest('.aspirhub-rte-table-wrap');
      (wrap || table).remove();
    } else {
      row.remove();
    }
    emitChange();
    updateToolbarState();
  };

  const handleAddTableColumn = () => {
    const cell = getActiveTableCell();
    if (!cell) return;
    const table = cell.closest('table');
    if (!table) return;
    const colIndex = cell.cellIndex;

    table.querySelectorAll('tr').forEach((tr) => {
      const isHeader = tr.parentElement?.tagName === 'THEAD';
      const newCell = document.createElement(isHeader ? 'th' : 'td');
      newCell.setAttribute(
        'style',
        isHeader
          ? 'border:1px solid #d1d5db;padding:8px 12px;background-color:#f3f4f6;font-weight:700;text-align:left;'
          : 'border:1px solid #d1d5db;padding:8px 12px;text-align:left;vertical-align:top;'
      );
      newCell.innerHTML = isHeader ? 'New Heading' : '<br>';
      const refCell = tr.cells[colIndex];
      if (refCell) {
        refCell.after(newCell);
      } else {
        tr.appendChild(newCell);
      }
    });
    emitChange();
  };

  const handleDeleteTableColumn = () => {
    const cell = getActiveTableCell();
    if (!cell) return;
    const table = cell.closest('table');
    const row = cell.parentElement as HTMLTableRowElement | null;
    if (!table || !row) return;

    if (row.cells.length <= 1) {
      const wrap = table.closest('.aspirhub-rte-table-wrap');
      (wrap || table).remove();
    } else {
      const colIndex = cell.cellIndex;
      table.querySelectorAll('tr').forEach((tr) => {
        if (tr.cells[colIndex]) tr.cells[colIndex].remove();
      });
    }
    emitChange();
    updateToolbarState();
  };

  const handleDeleteTable = () => {
    const cell = getActiveTableCell();
    const table = cell?.closest('table');
    if (!table) return;
    const wrap = table.closest('.aspirhub-rte-table-wrap');
    (wrap || table).remove();
    emitChange();
    updateToolbarState();
    setActivePopover(null);
  };

  const openLinkPopover = () => {
    saveSelection();
    const sel = window.getSelection();
    setLinkText(sel ? sel.toString() : '');
    setLinkUrl('');
    setLinkError('');
    setActivePopover((prev) => (prev === 'link' ? null : 'link'));
  };

  const handleInsertLink = () => {
    let url = linkUrl.trim();
    if (!url) {
      setLinkError('Please enter a link URL.');
      return;
    }
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url) && !url.startsWith('/') && !url.startsWith('#')) {
      url = `https://${url}`;
    }
    if (!isSafeUrl(url)) {
      setLinkError('Please use a valid http://, https://, or mailto: link.');
      return;
    }

    restoreSelection();
    const sel = window.getSelection();
    const safeUrl = url.replace(/"/g, '&quot;');
    const label = (linkText.trim() || sel?.toString() || url)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    document.execCommand(
      'insertHTML',
      false,
      `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${label}</a>`
    );
    emitChange();
    setActivePopover(null);
    setLinkUrl('');
    setLinkText('');
    setLinkError('');
  };

  const btnClass = (active = false) =>
    `inline-flex items-center justify-center w-8 h-8 rounded-lg text-sm transition-colors cursor-pointer shrink-0 ${
      active
        ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
        : 'text-gray-700 hover:bg-white hover:text-emerald-700 border border-transparent'
    }`;

  return (
    <div className="w-full max-w-full bg-white">
      {/* Responsive WYSIWYG Toolbar */}
      <div
        ref={toolbarRef}
        className="relative flex flex-wrap items-center gap-1 px-3 py-2.5 bg-gray-50 border-b border-gray-200"
        onMouseDown={(e) => {
          // Keep editor selection intact when clicking toolbar buttons (except inputs/selects)
          const target = e.target as HTMLElement;
          if (!target.closest('input, select, textarea, [data-allow-focus="true"]')) {
            e.preventDefault();
          }
        }}
      >
        {/* Undo / Redo */}
        <button
          type="button"
          onClick={() => execCommand('undo')}
          className={btnClass()}
          title="Undo"
          aria-label="Undo"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => execCommand('redo')}
          className={btnClass()}
          title="Redo"
          aria-label="Redo"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-gray-200 mx-0.5 hidden sm:block" />

        {/* Text Style / Headings */}
        <select
          aria-label="Text style"
          value={blockFormat}
          onChange={(e) => handleHeadingChange(e.target.value)}
          data-allow-focus="true"
          className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 focus:ring-2 focus:ring-emerald-500 outline-none cursor-pointer"
        >
          <option value="p">Normal</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="blockquote">Quote</option>
        </select>

        <div className="w-px h-5 bg-gray-200 mx-0.5 hidden sm:block" />

        {/* Basic Formatting */}
        <button
          type="button"
          onClick={() => execCommand('bold')}
          className={btnClass(activeStates.bold)}
          title="Bold"
          aria-label="Bold"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => execCommand('italic')}
          className={btnClass(activeStates.italic)}
          title="Italic"
          aria-label="Italic"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => execCommand('underline')}
          className={btnClass(activeStates.underline)}
          title="Underline"
          aria-label="Underline"
        >
          <Underline className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => execCommand('strikeThrough')}
          className={btnClass(activeStates.strikeThrough)}
          title="Strikethrough"
          aria-label="Strikethrough"
        >
          <Strikethrough className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-gray-200 mx-0.5 hidden sm:block" />

        {/* Text Color Picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setActivePopover((prev) => (prev === 'color' ? null : 'color'));
            }}
            className={`${btnClass(activePopover === 'color')} flex-col gap-0`}
            title="Text Color"
            aria-label="Text Color"
          >
            <Baseline className="w-3.5 h-3.5" />
            <span
              className="w-4 h-1 rounded-full -mt-0.5"
              style={{ backgroundColor: selectedTextColor }}
            />
          </button>

          {activePopover === 'color' && (
            <div className="absolute left-0 top-10 z-30 w-56 p-3 rounded-xl bg-white border border-gray-200 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700">Text Color</span>
                <button
                  type="button"
                  onClick={() => setActivePopover(null)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {TEXT_COLOR_PRESETS.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    onClick={() => handleApplyTextColor(swatch.value)}
                    title={swatch.label}
                    className="w-8 h-8 rounded-lg border border-gray-200 hover:scale-105 transition-transform cursor-pointer"
                    style={{ backgroundColor: swatch.value }}
                  />
                ))}
              </div>
              <label className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs font-medium text-gray-600">
                <span>Custom color</span>
                <input
                  type="color"
                  data-allow-focus="true"
                  value={selectedTextColor}
                  onChange={(e) => handleApplyTextColor(e.target.value)}
                  className="w-8 h-6 rounded border border-gray-200 cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>

        {/* Highlight Picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setActivePopover((prev) => (prev === 'highlight' ? null : 'highlight'));
            }}
            className={`${btnClass(activePopover === 'highlight')} flex-col gap-0`}
            title="Highlight Color"
            aria-label="Highlight Color"
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span
              className="w-4 h-1 rounded-full -mt-0.5 border border-gray-200"
              style={{ backgroundColor: selectedHighlight }}
            />
          </button>

          {activePopover === 'highlight' && (
            <div className="absolute left-0 top-10 z-30 w-52 p-3 rounded-xl bg-white border border-gray-200 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700">Highlight Marker</span>
                <button
                  type="button"
                  onClick={() => setActivePopover(null)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {HIGHLIGHT_PRESETS.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    onClick={() => handleApplyHighlight(swatch.value)}
                    className="flex items-center justify-center h-8 rounded-lg border border-gray-200 text-[11px] font-semibold text-gray-800 hover:scale-[1.03] transition-transform cursor-pointer"
                    style={{ backgroundColor: swatch.value }}
                  >
                    {swatch.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handleApplyHighlight('transparent')}
                className="w-full py-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 cursor-pointer"
              >
                Remove Highlight
              </button>
            </div>
          )}
        </div>

        <div className="w-px h-5 bg-gray-200 mx-0.5 hidden sm:block" />

        {/* Lists & Alignment */}
        <button
          type="button"
          onClick={() => execCommand('insertUnorderedList')}
          className={btnClass(activeStates.insertUnorderedList)}
          title="Bullet List"
          aria-label="Bullet List"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => execCommand('insertOrderedList')}
          className={btnClass(activeStates.insertOrderedList)}
          title="Numbered List"
          aria-label="Numbered List"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => execCommand('justifyLeft')}
          className={btnClass(activeStates.justifyLeft)}
          title="Align Left"
          aria-label="Align Left"
        >
          <AlignLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => execCommand('justifyCenter')}
          className={btnClass(activeStates.justifyCenter)}
          title="Align Center"
          aria-label="Align Center"
        >
          <AlignCenter className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => execCommand('justifyRight')}
          className={btnClass(activeStates.justifyRight)}
          title="Align Right"
          aria-label="Align Right"
        >
          <AlignRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleBlockquoteToggle}
          className={btnClass(blockFormat === 'blockquote')}
          title="Blockquote"
          aria-label="Blockquote"
        >
          <Quote className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-gray-200 mx-0.5 hidden sm:block" />

        {/* Table Builder */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setActivePopover((prev) => (prev === 'table' ? null : 'table'));
            }}
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 border ${
              activePopover === 'table' || isInsideTable
                ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                : 'text-gray-700 hover:bg-white hover:text-emerald-700 border-transparent'
            }`}
            title="Insert or edit table"
          >
            <TableIcon className="w-4 h-4" />
            <span className="hidden sm:inline">Table</span>
          </button>

          {activePopover === 'table' && (
            <div className="absolute right-0 sm:left-0 sm:right-auto top-10 z-30 w-64 p-3.5 rounded-xl bg-white border border-gray-200 shadow-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-800">Insert Table</span>
                <button
                  type="button"
                  onClick={() => setActivePopover(null)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 text-xs font-semibold text-gray-600">
                  <span>Rows</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    data-allow-focus="true"
                    value={tableRows}
                    onChange={(e) => setTableRows(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-gray-600">
                  <span>Columns</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    data-allow-focus="true"
                    value={tableCols}
                    onChange={(e) => setTableCols(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  data-allow-focus="true"
                  checked={tableHasHeader}
                  onChange={(e) => setTableHasHeader(e.target.checked)}
                  className="accent-emerald-600 cursor-pointer"
                />
                Include header row
              </label>
              <button
                type="button"
                onClick={handleInsertTable}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Insert {Math.max(1, Math.min(10, tableRows || 3))} ×{' '}
                {Math.max(1, Math.min(8, tableCols || 3))} Table
              </button>

              {isInsideTable && (
                <div className="pt-2.5 border-t border-gray-100 space-y-1.5">
                  <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">
                    Edit Active Table
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleAddTableRow}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-gray-50 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700 border border-gray-200 text-xs font-semibold cursor-pointer"
                    >
                      <Rows3 className="w-3.5 h-3.5" /> + Row
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteTableRow}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-gray-50 hover:bg-red-50 text-gray-700 hover:text-red-600 border border-gray-200 text-xs font-semibold cursor-pointer"
                    >
                      <Rows3 className="w-3.5 h-3.5" /> − Row
                    </button>
                    <button
                      type="button"
                      onClick={handleAddTableColumn}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-gray-50 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700 border border-gray-200 text-xs font-semibold cursor-pointer"
                    >
                      <Columns3 className="w-3.5 h-3.5" /> + Col
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteTableColumn}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-gray-50 hover:bg-red-50 text-gray-700 hover:text-red-600 border border-gray-200 text-xs font-semibold cursor-pointer"
                    >
                      <Columns3 className="w-3.5 h-3.5" /> − Col
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleDeleteTable}
                    className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Table
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Link Insert */}
        <div className="relative">
          <button
            type="button"
            onClick={openLinkPopover}
            className={btnClass(activePopover === 'link')}
            title="Insert Link"
            aria-label="Insert Link"
          >
            <Link2 className="w-4 h-4" />
          </button>

          {activePopover === 'link' && (
            <div className="absolute right-0 sm:left-auto sm:right-0 top-10 z-30 w-64 p-3.5 rounded-xl bg-white border border-gray-200 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-800">Insert Link</span>
                <button
                  type="button"
                  onClick={() => setActivePopover(null)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                data-allow-focus="true"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                placeholder="Display text (optional)"
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <input
                type="url"
                data-allow-focus="true"
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                  setLinkError('');
                }}
                placeholder="https://example.com"
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {linkError && <p className="text-[11px] font-medium text-red-600">{linkError}</p>}
              <button
                type="button"
                onClick={handleInsertLink}
                className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Apply Link
              </button>
            </div>
          )}
        </div>

        {/* Horizontal Divider */}
        <button
          type="button"
          onClick={() => execCommand('insertHorizontalRule')}
          className={btnClass()}
          title="Insert Horizontal Divider"
          aria-label="Insert Horizontal Divider"
        >
          <Minus className="w-4 h-4" />
        </button>

        {/* Clear Formatting */}
        <button
          type="button"
          onClick={handleClearFormatting}
          className={btnClass()}
          title="Clear Formatting"
          aria-label="Clear Formatting"
        >
          <RemoveFormatting className="w-4 h-4" />
        </button>
      </div>

      {/* Live Visual Content Area */}
      <div className="w-full overflow-x-auto">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          data-placeholder={placeholder}
          onInput={emitChange}
          onBlur={() => {
            saveSelection();
            emitChange();
          }}
          onKeyUp={updateToolbarState}
          onMouseUp={updateToolbarState}
          className="aspirhub-rte-content min-h-[320px] p-5 sm:p-8 focus:outline-none"
        />
      </div>

      {/* Helpful inline table shortcut bar when cursor is inside a table */}
      {isInsideTable && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 bg-emerald-50/70 border-t border-emerald-100 text-xs">
          <span className="font-bold text-emerald-800 mr-1">Table:</span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleAddTableRow}
            className="px-2 py-1 rounded-md bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 font-semibold cursor-pointer"
          >
            + Row
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleDeleteTableRow}
            className="px-2 py-1 rounded-md bg-white border border-emerald-200 text-gray-700 hover:bg-red-50 hover:text-red-600 font-semibold cursor-pointer"
          >
            − Row
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleAddTableColumn}
            className="px-2 py-1 rounded-md bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 font-semibold cursor-pointer"
          >
            + Col
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleDeleteTableColumn}
            className="px-2 py-1 rounded-md bg-white border border-emerald-200 text-gray-700 hover:bg-red-50 hover:text-red-600 font-semibold cursor-pointer"
          >
            − Col
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleDeleteTable}
            className="px-2 py-1 rounded-md bg-white border border-red-200 text-red-600 hover:bg-red-50 font-semibold cursor-pointer ml-auto"
          >
            Delete Table
          </button>
        </div>
      )}
    </div>
  );
};

export default RichTextEditor;
