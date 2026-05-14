import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createEditor, Editor, Transforms, Element as SlateElement, Range, Node } from 'slate';
import { Slate, Editable, withReact, ReactEditor, useSlate } from 'slate-react';
import { withHistory } from 'slate-history';
import {
  Bold, Italic, Underline, Code, Link, List, ListOrdered,
  CheckSquare, Heading1, Heading2, Heading3, Quote, Minus,
  Image, Table, Function, GitBranch, Globe, Video, FileText,
  ChevronDown, ChevronUp, Copy, Check, X, AlignLeft, AlignCenter, AlignRight,
  Crop, Search
} from 'lucide-react';
import { BlockType } from '../../types';

const LIST_TYPES = ['bulleted-list', 'numbered-list', 'checkbox'];

const BLOCK_TYPES = [
  { type: 'paragraph', label: '普通文本', icon: <FileText className="w-4 h-4" /> },
  { type: 'heading1', label: '标题 1', icon: <Heading1 className="w-4 h-4" /> },
  { type: 'heading2', label: '标题 2', icon: <Heading2 className="w-4 h-4" /> },
  { type: 'heading3', label: '标题 3', icon: <Heading3 className="w-4 h-4" /> },
  { type: 'bulleted-list', label: '无序列表', icon: <List className="w-4 h-4" /> },
  { type: 'numbered-list', label: '有序列表', icon: <ListOrdered className="w-4 h-4" /> },
  { type: 'checkbox', label: '待办清单', icon: <CheckSquare className="w-4 h-4" /> },
  { type: 'quote', label: '引用', icon: <Quote className="w-4 h-4" /> },
  { type: 'code', label: '代码块', icon: <Code className="w-4 h-4" /> },
  { type: 'divider', label: '分割线', icon: <Minus className="w-4 h-4" /> },
  { type: 'image', label: '图片', icon: <Image className="w-4 h-4" /> },
  { type: 'table', label: '表格', icon: <Table className="w-4 h-4" /> },
  { type: 'math', label: '数学公式', icon: <Function className="w-4 h-4" /> },
  { type: 'diagram', label: '流程图', icon: <GitBranch className="w-4 h-4" /> },
  { type: 'embed', label: '网页嵌入', icon: <Globe className="w-4 h-4" /> },
  { type: 'video', label: '视频', icon: <Video className="w-4 h-4" /> },
];

const CODE_LANGUAGES = ['javascript', 'typescript', 'python', 'java', 'go', 'cpp', 'css', 'html', 'sql', 'bash'];

const DIAGRAM_TYPES = ['flowchart', 'sequenceDiagram', 'gantt', 'classDiagram'];

interface EnhancedEditorProps {
  initialValue?: any[];
  onChange?: (value: any[]) => void;
  readOnly?: boolean;
}

const withTables = (editor: any) => {
  const { isVoid } = editor;

  editor.isVoid = (element: SlateElement) => {
    return (
      element.type === 'divider' ||
      element.type === 'image' ||
      element.type === 'table' ||
      element.type === 'math' ||
      element.type === 'diagram' ||
      element.type === 'embed' ||
      element.type === 'video' ||
      isVoid(element)
    );
  };

  return editor;
};

const Element = (props: any) => {
  const { attributes, children, element } = props;

  switch (element.type) {
    case 'heading1':
      return <h1 {...attributes} className="text-3xl font-bold mt-6 mb-4">{children}</h1>;
    case 'heading2':
      return <h2 {...attributes} className="text-2xl font-bold mt-5 mb-3">{children}</h2>;
    case 'heading3':
      return <h3 {...attributes} className="text-xl font-bold mt-4 mb-2">{children}</h3>;
    case 'heading4':
      return <h4 {...attributes} className="text-lg font-bold mt-3 mb-2">{children}</h4>;
    case 'heading5':
      return <h5 {...attributes} className="text-base font-bold mt-2 mb-1">{children}</h5>;
    case 'heading6':
      return <h6 {...attributes} className="text-sm font-bold mt-2 mb-1">{children}</h6>;
    case 'bulleted-list':
      return (
        <ul {...attributes} className="list-disc pl-6 my-2">
          {element.children.map((item: any, i: number) => (
            <li key={i}>{children}</li>
          ))}
        </ul>
      );
    case 'numbered-list':
      return (
        <ol {...attributes} className="list-decimal pl-6 my-2">
          {element.children.map((item: any, i: number) => (
            <li key={i}>{children}</li>
          ))}
        </ol>
      );
    case 'checkbox':
      return (
        <div {...attributes} className="flex items-start gap-2 my-1">
          <input
            type="checkbox"
            checked={element.checked || false}
            readOnly
            className="mt-1.5"
          />
          <span className={element.checked ? 'line-through text-gray-400' : ''}>{children}</span>
        </div>
      );
    case 'quote':
      return (
        <blockquote {...attributes} className="border-l-4 border-gray-300 pl-4 italic my-4 text-gray-600">
          {children}
        </blockquote>
      );
    case 'code':
      return <CodeBlockElement {...props} />;
    case 'divider':
      return (
        <div {...attributes} className="my-6">
          <hr className="border-t border-gray-200" />
          {children}
        </div>
      );
    case 'image':
      return <ImageElement {...props} />;
    case 'table':
      return <TableElement {...props} />;
    case 'math':
      return <MathElement {...props} />;
    case 'diagram':
      return <DiagramElement {...props} />;
    case 'embed':
      return <EmbedElement {...props} />;
    case 'video':
      return <VideoElement {...props} />;
    default:
      return <p {...attributes} className="my-2 leading-relaxed">{children}</p>;
  }
};

const Leaf = (props: any) => {
  const { attributes, children, leaf } = props;

  if (leaf.bold) {
    children = <strong>{children}</strong>;
  }

  if (leaf.italic) {
    children = <em>{children}</em>;
  }

  if (leaf.underline) {
    children = <u>{children}</u>;
  }

  if (leaf.code) {
    children = <code className="bg-gray-100 px-1 rounded text-sm font-mono">{children}</code>;
  }

  if (leaf.strikethrough) {
    children = <s>{children}</s>;
  }

  if (leaf.highlight) {
    children = <mark className="bg-yellow-100">{children}</mark>;
  }

  if (leaf.link) {
    children = <a href={leaf.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">{children}</a>;
  }

  return <span {...attributes}>{children}</span>;
};

const CodeBlockElement = (props: any) => {
  const { attributes, children, element } = props;
  const editor = useSlate();
  const [isFolded, setIsFolded] = useState(element.isFolded || false);
  const [showLineNumbers, setShowLineNumbers] = useState(element.showLineNumbers !== false);
  const [language, setLanguage] = useState(element.language || 'javascript');
  const [copied, setCopied] = useState(false);

  const lines = (element.children || []).map((n: any) => Node.string(n) || '');
  const codeText = lines.join('\n');

  const handleCopy = () => {
    navigator.clipboard.writeText(codeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div {...attributes} className="my-4 relative group">
      <div className="flex items-center justify-between bg-gray-800 text-gray-300 px-4 py-2 rounded-t-lg">
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.preventDefault();
              setIsFolded(!isFolded);
              Transforms.setNodes(editor, { isFolded: !isFolded }, { at: ReactEditor.findPath(editor, element) });
            }}
            className="p-1 hover:bg-gray-700 rounded"
          >
            {isFolded ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <span className="text-sm font-mono">{language}</span>
          {isFolded && <span className="text-xs text-gray-400">({lines.length} 行)</span>}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.preventDefault();
              setShowLineNumbers(!showLineNumbers);
              Transforms.setNodes(editor, { showLineNumbers: !showLineNumbers }, { at: ReactEditor.findPath(editor, element) });
            }}
            className={`px-2 py-1 text-xs rounded ${showLineNumbers ? 'bg-gray-600' : 'hover:bg-gray-700'}`}
          >
            行号
          </button>
          <button
            onClick={(e) => {
              e.preventDefault();
              handleCopy();
            }}
            className="flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-gray-700"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copied ? '已复制' : '复制'}
          </button>
        </div>
      </div>
      {!isFolded && (
        <pre className="bg-gray-900 text-gray-100 p-4 rounded-b-lg overflow-x-auto font-mono text-sm">
          {showLineNumbers ? (
            <div className="flex">
              <div className="text-gray-500 text-right pr-4 select-none border-r border-gray-700 mr-4">
                {lines.map((_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <div>{children}</div>
            </div>
          ) : (
            <code>{children}</code>
          )}
        </pre>
      )}
      {isFolded && (
        <div className="bg-gray-900 text-gray-400 p-2 rounded-b-lg text-sm font-mono truncate">
          {codeText.substring(0, 80)}...
        </div>
      )}
    </div>
  );
};

const ImageElement = (props: any) => {
  const { attributes, children, element } = props;
  const editor = useSlate();
  const [align, setAlign] = useState(element.align || 'center');
  const [showCropper, setShowCropper] = useState(false);

  const handleAlign = (newAlign: 'left' | 'center' | 'right') => {
    setAlign(newAlign);
    Transforms.setNodes(editor, { align: newAlign }, { at: ReactEditor.findPath(editor, element) });
  };

  const alignClass = align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center';

  return (
    <div {...attributes} className={`my-4 ${alignClass} relative group`}>
      <div className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1 bg-white shadow rounded p-1">
        <button
          onClick={(e) => {
            e.preventDefault();
            handleAlign('left');
          }}
          className={`p-1 rounded ${align === 'left' ? 'bg-gray-100' : ''}`}
        >
          <AlignLeft className="w-4 h-4" />
        </button>
        <button
          onClick={(e) => {
            e.preventDefault();
            handleAlign('center');
          }}
          className={`p-1 rounded ${align === 'center' ? 'bg-gray-100' : ''}`}
        >
          <AlignCenter className="w-4 h-4" />
        </button>
        <button
          onClick={(e) => {
            e.preventDefault();
            handleAlign('right');
          }}
          className={`p-1 rounded ${align === 'right' ? 'bg-gray-100' : ''}`}
        >
          <AlignRight className="w-4 h-4" />
        </button>
        <button
          onClick={(e) => {
            e.preventDefault();
            setShowCropper(true);
          }}
          className="p-1 rounded"
        >
          <Crop className="w-4 h-4" />
        </button>
      </div>
      {element.url && (
        <img
          src={element.url}
          alt={element.alt || ''}
          className={`max-w-full h-auto rounded-lg inline-block ${align === 'left' ? 'mr-auto' : align === 'right' ? 'ml-auto' : ''}`}
          style={{ maxWidth: align === 'center' ? '100%' : '70%' }}
        />
      )}
      {!element.url && (
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center text-gray-400">
          <Image className="w-12 h-12 mx-auto mb-2" />
          <p>点击上传图片或粘贴图片链接</p>
        </div>
      )}
      {children}
    </div>
  );
};

const TableElement = (props: any) => {
  const { attributes, children, element } = props;
  const editor = useSlate();
  const [rows, setRows] = useState(element.rows || [['', ''], ['', '']]);
  const [showToolbar, setShowToolbar] = useState(false);

  const addRow = (index: number) => {
    const newRows = [...rows];
    const newRow = new Array(newRows[0]?.length || 2).fill('');
    newRows.splice(index + 1, 0, newRow);
    setRows(newRows);
    Transforms.setNodes(editor, { rows: newRows }, { at: ReactEditor.findPath(editor, element) });
  };

  const addColumn = (index: number) => {
    const newRows = rows.map(row => {
      const newRow = [...row];
      newRow.splice(index + 1, 0, '');
      return newRow;
    });
    setRows(newRows);
    Transforms.setNodes(editor, { rows: newRows }, { at: ReactEditor.findPath(editor, element) });
  };

  const deleteRow = (index: number) => {
    if (rows.length <= 1) return;
    const newRows = rows.filter((_, i) => i !== index);
    setRows(newRows);
    Transforms.setNodes(editor, { rows: newRows }, { at: ReactEditor.findPath(editor, element) });
  };

  const deleteColumn = (index: number) => {
    if (rows[0]?.length <= 1) return;
    const newRows = rows.map(row => row.filter((_, i) => i !== index));
    setRows(newRows);
    Transforms.setNodes(editor, { rows: newRows }, { at: ReactEditor.findPath(editor, element) });
  };

  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    const newRows = [...rows];
    newRows[rowIdx][colIdx] = value;
    setRows(newRows);
  };

  return (
    <div {...attributes} className="my-4 relative group">
      <div className="absolute -top-8 right-0 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
        <button
          onClick={(e) => {
            e.preventDefault();
            setShowToolbar(!showToolbar);
          }}
          className="px-2 py-1 bg-gray-100 rounded text-sm hover:bg-gray-200"
        >
          表格操作
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse">
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {row.map((cell, colIdx) => (
                  <td
                    key={colIdx}
                    className={`border border-gray-300 px-3 py-2 ${rowIdx === 0 ? 'bg-gray-50 font-medium' : ''}`}
                  >
                    <input
                      type="text"
                      value={cell}
                      onChange={(e) => updateCell(rowIdx, colIdx, e.target.value)}
                      onBlur={() => {
                        Transforms.setNodes(editor, { rows }, { at: ReactEditor.findPath(editor, element) });
                      }}
                      className="w-full outline-none bg-transparent"
                      placeholder="输入内容..."
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showToolbar && (
        <div className="flex gap-2 mt-2 p-2 bg-gray-50 rounded">
          <button onClick={(e) => { e.preventDefault(); addRow(rows.length - 1); }} className="px-2 py-1 text-xs bg-white border rounded hover:bg-gray-100">添加行</button>
          <button onClick={(e) => { e.preventDefault(); addColumn(rows[0]?.length - 1 || 0); }} className="px-2 py-1 text-xs bg-white border rounded hover:bg-gray-100">添加列</button>
          <button onClick={(e) => { e.preventDefault(); deleteRow(rows.length - 1); }} className="px-2 py-1 text-xs bg-white border rounded hover:bg-gray-100">删除末行</button>
          <button onClick={(e) => { e.preventDefault(); deleteColumn(rows[0]?.length - 1 || 0); }} className="px-2 py-1 text-xs bg-white border rounded hover:bg-gray-100">删除末列</button>
        </div>
      )}
      {children}
    </div>
  );
};

const MathElement = (props: any) => {
  const { attributes, children, element } = props;
  const editor = useSlate();
  const [isEditing, setIsEditing] = useState(!element.math);
  const [math, setMath] = useState(element.math || '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}');

  const handleSave = () => {
    const path = ReactEditor.findPath(editor, element);
    Transforms.setNodes(editor, { math }, { at: path });
    setIsEditing(false);
  };

  return (
    <div {...attributes} className="my-4 p-4 bg-gray-50 rounded-lg">
      {isEditing ? (
        <div>
          <textarea
            value={math}
            onChange={(e) => setMath(e.target.value)}
            className="w-full p-2 border rounded font-mono text-sm"
            rows={3}
            placeholder="输入LaTeX公式..."
          />
          <div className="flex gap-2 mt-2">
            <button
              onClick={(e) => {
                e.preventDefault();
                handleSave();
              }}
              className="px-3 py-1 bg-blue-500 text-white rounded text-sm"
            >
              渲染
            </button>
            <button
              onClick={(e) => {
                e.preventDefault();
                setIsEditing(false);
              }}
              className="px-3 py-1 bg-gray-200 rounded text-sm"
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        <div
          className="text-center cursor-pointer hover:bg-gray-100 p-2 rounded"
          onClick={(e) => {
            e.preventDefault();
            setIsEditing(true);
          }}
        >
          <div className="text-xl font-mono">{math}</div>
          <p className="text-xs text-gray-400 mt-2">点击编辑公式</p>
        </div>
      )}
      {children}
    </div>
  );
};

const DiagramElement = (props: any) => {
  const { attributes, children, element } = props;
  const editor = useSlate();
  const [isEditing, setIsEditing] = useState(!element.diagramCode);
  const [chartType, setChartType] = useState(element.chartType || 'flowchart');
  const [diagramCode, setDiagramCode] = useState(element.diagramCode || `graph TD
    A[开始] --> B{判断}
    B -->|是| C[流程1]
    B -->|否| D[流程2]
    C --> E[结束]
    D --> E`);

  const handleSave = () => {
    const path = ReactEditor.findPath(editor, element);
    Transforms.setNodes(editor, { chartType, diagramCode }, { at: path });
    setIsEditing(false);
  };

  return (
    <div {...attributes} className="my-4 p-4 bg-gray-50 rounded-lg">
      {isEditing ? (
        <div>
          <select
            value={chartType}
            onChange={(e) => setChartType(e.target.value)}
            className="w-full mb-2 p-2 border rounded"
          >
            {DIAGRAM_TYPES.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
          <textarea
            value={diagramCode}
            onChange={(e) => setDiagramCode(e.target.value)}
            className="w-full p-2 border rounded font-mono text-sm"
            rows={6}
            placeholder="输入Mermaid代码..."
          />
          <div className="flex gap-2 mt-2">
            <button
              onClick={(e) => {
                e.preventDefault();
                handleSave();
              }}
              className="px-3 py-1 bg-blue-500 text-white rounded text-sm"
            >
              渲染
            </button>
            <button
              onClick={(e) => {
                e.preventDefault();
                setIsEditing(false);
              }}
              className="px-3 py-1 bg-gray-200 rounded text-sm"
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        <div
          className="cursor-pointer hover:bg-gray-100 p-4 rounded"
          onClick={(e) => {
            e.preventDefault();
            setIsEditing(true);
          }}
        >
          <div className="flex items-center gap-2 mb-2">
            <GitBranch className="w-5 h-5" />
            <span className="font-medium">{chartType}</span>
          </div>
          <pre className="text-sm text-gray-600 bg-white p-2 rounded overflow-x-auto">{diagramCode}</pre>
          <p className="text-xs text-gray-400 mt-2">点击编辑流程图</p>
        </div>
      )}
      {children}
    </div>
  );
};

const EmbedElement = (props: any) => {
  const { attributes, children, element } = props;
  const editor = useSlate();
  const [isEditing, setIsEditing] = useState(!element.url);
  const [url, setUrl] = useState(element.url || '');
  const [showPreview, setShowPreview] = useState(true);

  const handleSave = () => {
    const path = ReactEditor.findPath(editor, element);
    Transforms.setNodes(editor, { url }, { at: path });
    setIsEditing(false);
  };

  return (
    <div {...attributes} className="my-4 p-4 bg-gray-50 rounded-lg">
      {isEditing ? (
        <div>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="w-full p-2 border rounded mb-2"
            placeholder="输入网页URL..."
          />
          <div className="flex gap-2">
            <button
              onClick={(e) => {
                e.preventDefault();
                handleSave();
              }}
              className="px-3 py-1 bg-blue-500 text-white rounded text-sm"
            >
              嵌入
            </button>
            <button
              onClick={(e) => {
                e.preventDefault();
                setIsEditing(false);
              }}
              className="px-3 py-1 bg-gray-200 rounded text-sm"
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        <div
          onDoubleClick={(e) => {
            e.preventDefault();
            setIsEditing(true);
          }}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-gray-500" />
              <span className="text-sm text-gray-600 truncate">{url}</span>
            </div>
            <div className="flex gap-1">
              <button
                onClick={(e) => {
                  e.preventDefault();
                  setShowPreview(!showPreview);
                }}
                className="px-2 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300"
              >
                {showPreview ? '隐藏预览' : '显示预览'}
              </button>
            </div>
          </div>
          {showPreview && url && (
            <div className="border rounded overflow-hidden">
              <iframe
                src={url}
                className="w-full"
                style={{ height: '400px' }}
                title="嵌入页面"
                sandbox="allow-scripts allow-same-origin"
              />
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
};

const VideoElement = (props: any) => {
  const { attributes, children, element } = props;
  const editor = useSlate();
  const [isEditing, setIsEditing] = useState(!element.url);
  const [url, setUrl] = useState(element.url || '');

  const parseVideoUrl = (input: string) => {
    const youtubeMatch = input.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
    const bilibiliMatch = input.match(/bilibili\.com\/video\/(BV[a-zA-Z0-9]+)/);

    if (youtubeMatch) {
      return { platform: 'youtube', videoId: youtubeMatch[1] };
    }
    if (bilibiliMatch) {
      return { platform: 'bilibili', videoId: bilibiliMatch[1] };
    }
    return null;
  };

  const videoInfo = parseVideoUrl(url);

  const handleSave = () => {
    const path = ReactEditor.findPath(editor, element);
    const info = parseVideoUrl(url);
    Transforms.setNodes(editor, {
      url,
      videoPlatform: info?.platform,
      videoId: info?.videoId
    }, { at: path });
    setIsEditing(false);
  };

  const getEmbedUrl = () => {
    if (!videoInfo) return null;
    if (videoInfo.platform === 'youtube') {
      return `https://www.youtube.com/embed/${videoInfo.videoId}`;
    }
    if (videoInfo.platform === 'bilibili') {
      return `https://player.bilibili.com/player.html?bvid=${videoInfo.videoId}`;
    }
    return null;
  };

  const embedUrl = getEmbedUrl();

  return (
    <div {...attributes} className="my-4 p-4 bg-gray-50 rounded-lg">
      {isEditing ? (
        <div>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="w-full p-2 border rounded mb-2"
            placeholder="粘贴YouTube或Bilibili视频链接..."
          />
          <p className="text-xs text-gray-500 mb-2">支持 YouTube 和 Bilibili 链接</p>
          <div className="flex gap-2">
            <button
              onClick={(e) => {
                e.preventDefault();
                handleSave();
              }}
              className="px-3 py-1 bg-blue-500 text-white rounded text-sm"
            >
              嵌入
            </button>
            <button
              onClick={(e) => {
                e.preventDefault();
                setIsEditing(false);
              }}
              className="px-3 py-1 bg-gray-200 rounded text-sm"
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        <div
          onDoubleClick={(e) => {
            e.preventDefault();
            setIsEditing(true);
          }}
        >
          {embedUrl ? (
            <div className="aspect-video rounded overflow-hidden">
              <iframe
                src={embedUrl}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="p-8 text-center text-gray-400">
              <Video className="w-12 h-12 mx-auto mb-2" />
              <p>双击编辑视频链接</p>
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
};

const ToolbarButton = ({ active, disabled, onMouseDown, children }: any) => (
  <button
    className={`p-1.5 rounded hover:bg-gray-100 transition-colors ${
      active ? 'bg-gray-200 text-blue-600' : 'text-gray-600'
    } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    onMouseDown={onMouseDown}
    disabled={disabled}
  >
    {children}
  </button>
);

const MarkButton = ({ format, children }: any) => {
  const editor = useSlate();

  return (
    <ToolbarButton
      active={Editor.marks(editor)[format]}
      onMouseDown={(event: React.MouseEvent) => {
        event.preventDefault();
        Editor.addMark(editor, format, true);
      }}
    >
      {children}
    </ToolbarButton>
  );
};

const BlockButton = ({ format, children }: any) => {
  const editor = useSlate();
  const [match] = Editor.nodes(editor, {
    match: (n: any) => SlateElement.isElement(n) && n.type === format,
  });
  const isActive = !!match;

  return (
    <ToolbarButton
      active={isActive}
      onMouseDown={(event: React.MouseEvent) => {
        event.preventDefault();
        if (LIST_TYPES.includes(format)) {
          Transforms.unwrapNodes(editor, { match: (n: any) => LIST_TYPES.includes(n.type) });
          Transforms.setNodes(editor, { type: 'list-item' });
          Transforms.wrapNodes(editor, { type: format, children: [] });
        } else {
          Transforms.setNodes(editor, { type: format } as any);
        }
      }}
    >
      {children}
    </ToolbarButton>
  );
};

export function EnhancedEditor({ initialValue = [], onChange, readOnly = false }: EnhancedEditorProps) {
  const editor = useRef<any>();
  const [value, setValue] = useState<any[]>(initialValue.length > 0 ? initialValue : [
    { type: 'paragraph', children: [{ text: '' }] },
  ]);

  if (!editor.current) {
    editor.current = withTables(withHistory(withReact(createEditor())));
  }

  const [showBlockMenu, setShowBlockMenu] = useState(false);
  const [blockMenuPosition, setBlockMenuPosition] = useState({ top: 0, left: 0 });
  const [searchQuery, setSearchQuery] = useState('');

  const filteredBlockTypes = BLOCK_TYPES.filter(b =>
    b.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (event.key === '/') {
      const { selection } = editor.current;
      if (selection && Range.isCollapsed(selection)) {
        const [block] = Editor.node(editor.current, selection);
        const text = Node.string(block as any);
        if (text === '' || text.endsWith(' ')) {
          event.preventDefault();
          const domSelection = window.getSelection();
          if (domSelection && domSelection.rangeCount > 0) {
            const range = domSelection.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            setBlockMenuPosition({
              top: rect.bottom + 4,
              left: rect.left
            });
            setShowBlockMenu(true);
            setSearchQuery('');
          }
        }
      }
    }

    if (event.key === 'Escape' && showBlockMenu) {
      setShowBlockMenu(false);
    }

    if (event.ctrlKey || event.metaKey) {
      switch (event.key) {
        case 'b':
          event.preventDefault();
          Editor.addMark(editor.current, 'bold', true);
          break;
        case 'i':
          event.preventDefault();
          Editor.addMark(editor.current, 'italic', true);
          break;
        case 'u':
          event.preventDefault();
          Editor.addMark(editor.current, 'underline', true);
          break;
        case '`':
          event.preventDefault();
          Editor.addMark(editor.current, 'code', true);
          break;
      }
    }
  }, [showBlockMenu]);

  const insertBlock = (type: BlockType) => {
    setShowBlockMenu(false);

    const element: any = { type, children: [{ text: '' }] };

    if (type === 'code') {
      element.language = 'javascript';
      element.showLineNumbers = true;
      element.isFolded = false;
    }
    if (type === 'table') {
      element.rows = [['标题1', '标题2'], ['内容1', '内容2']];
    }
    if (type === 'divider') {
      element.children = [{ text: '' }];
    }

    Transforms.insertNodes(editor.current, element);
  };

  const renderElement = useCallback((props: any) => <Element {...props} />, []);
  const renderLeaf = useCallback((props: any) => <Leaf {...props} />, []);

  return (
    <div className="prose max-w-none">
      <Slate
        editor={editor.current}
        initialValue={value}
        onChange={(newValue) => {
          setValue(newValue);
          onChange?.(newValue);
        }}
      >
        {!readOnly && (
          <div className="sticky top-0 z-10 bg-white border-b p-2 flex gap-1 flex-wrap">
            <div className="flex gap-1 border-r pr-2 mr-2">
              <MarkButton format="bold"><Bold className="w-4 h-4" /></MarkButton>
              <MarkButton format="italic"><Italic className="w-4 h-4" /></MarkButton>
              <MarkButton format="underline"><Underline className="w-4 h-4" /></MarkButton>
              <MarkButton format="code"><Code className="w-4 h-4" /></MarkButton>
            </div>

            <div className="flex gap-1 border-r pr-2 mr-2">
              <BlockButton format="heading1"><Heading1 className="w-4 h-4" /></BlockButton>
              <BlockButton format="heading2"><Heading2 className="w-4 h-4" /></BlockButton>
              <BlockButton format="heading3"><Heading3 className="w-4 h-4" /></BlockButton>
            </div>

            <div className="flex gap-1 border-r pr-2 mr-2">
              <BlockButton format="bulleted-list"><List className="w-4 h-4" /></BlockButton>
              <BlockButton format="numbered-list"><ListOrdered className="w-4 h-4" /></BlockButton>
              <BlockButton format="checkbox"><CheckSquare className="w-4 h-4" /></BlockButton>
              <BlockButton format="quote"><Quote className="w-4 h-4" /></BlockButton>
            </div>

            <div className="flex gap-1">
              <button
                onClick={() => insertBlock('code')}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                title="代码块"
              >
                <Code className="w-4 h-4" />
              </button>
              <button
                onClick={() => insertBlock('table')}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                title="表格"
              >
                <Table className="w-4 h-4" />
              </button>
              <button
                onClick={() => insertBlock('image')}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                title="图片"
              >
                <Image className="w-4 h-4" />
              </button>
              <button
                onClick={() => insertBlock('math')}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                title="数学公式"
              >
                <Function className="w-4 h-4" />
              </button>
              <button
                onClick={() => insertBlock('diagram')}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                title="流程图"
              >
                <GitBranch className="w-4 h-4" />
              </button>
              <button
                onClick={() => insertBlock('embed')}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                title="网页嵌入"
              >
                <Globe className="w-4 h-4" />
              </button>
              <button
                onClick={() => insertBlock('video')}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                title="视频"
              >
                <Video className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="p-4 min-h-[500px]">
          <Editable
            renderElement={renderElement}
            renderLeaf={renderLeaf}
            placeholder="输入内容，或输入 / 选择块类型..."
            spellCheck
            readOnly={readOnly}
            onKeyDown={handleKeyDown}
          />
        </div>

        {showBlockMenu && (
          <div
            className="fixed z-50 bg-white border rounded-lg shadow-lg w-64 max-h-80 overflow-y-auto"
            style={{ top: blockMenuPosition.top, left: blockMenuPosition.left }}
          >
            <div className="p-2 border-b">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索块类型..."
                  className="w-full pl-8 pr-2 py-1.5 text-sm border rounded"
                  autoFocus
                />
              </div>
            </div>
            <div className="py-1">
              {filteredBlockTypes.map((block) => (
                <button
                  key={block.type}
                  onClick={() => insertBlock(block.type as BlockType)}
                  className="w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-100 text-left"
                >
                  <span className="text-gray-500">{block.icon}</span>
                  <span className="text-sm">{block.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Slate>
    </div>
  );
}
