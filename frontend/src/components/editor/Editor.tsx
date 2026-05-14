import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createEditor, Editor, Transforms, Element as SlateElement, Descendant, Range, Text, Node } from 'slate';
import { Slate, Editable, withReact, ReactEditor, useSlate } from 'slate-react';
import { withHistory } from 'slate-history';
import { Block, Collaborator, SaveStatus } from '../../types';
import { BlockMenu } from './BlockMenu';
import { Toolbar } from './Toolbar';
import { CollaboratorsBar } from './CollaboratorsBar';
import { SaveIndicator } from './SaveIndicator';
import { BlockRenderer } from './BlockRenderer';
import {
  Heading1,
  Heading2,
  Heading3,
  Type,
  List,
  ListOrdered,
  CheckSquare,
  Code2,
  Quote,
  Minus,
  Image,
  Table,
} from 'lucide-react';

const BLOCK_TYPES = [
  { type: 'paragraph', label: '普通文本', icon: <Type className="w-4 h-4" /> },
  { type: 'heading1', label: '标题 1', icon: <Heading1 className="w-4 h-4" /> },
  { type: 'heading2', label: '标题 2', icon: <Heading2 className="w-4 h-4" /> },
  { type: 'heading3', label: '标题 3', icon: <Heading3 className="w-4 h-4" /> },
  { type: 'bulletList', label: '无序列表', icon: <List className="w-4 h-4" /> },
  { type: 'numberedList', label: '有序列表', icon: <ListOrdered className="w-4 h-4" /> },
  { type: 'todoList', label: '待办清单', icon: <CheckSquare className="w-4 h-4" /> },
  { type: 'codeBlock', label: '代码块', icon: <Code2 className="w-4 h-4" /> },
  { type: 'blockquote', label: '引用', icon: <Quote className="w-4 h-4" /> },
  { type: 'divider', label: '分割线', icon: <Minus className="w-4 h-4" /> },
  { type: 'image', label: '图片', icon: <Image className="w-4 h-4" /> },
  { type: 'table', label: '表格', icon: <Table className="w-4 h-4" /> },
];

const emptyDocument: Block[] = [
  {
    id: 'block-1',
    type: 'paragraph',
    content: '',
  },
];

interface EditorProps {
  blocks: Block[];
  title: string;
  onTitleChange: (title: string) => void;
  onBlocksChange: (blocks: Block[]) => void;
  saveStatus: SaveStatus;
  collaborators: Collaborator[];
  onSendOperation?: (operation: any) => void;
}

function blocksToSlateNodes(blocks: Block[]): Descendant[] {
  return blocks.map((block, index) => {
    const baseElement: any = {
      id: block.id,
      type: block.type,
      children: [{ text: block.content || '' }],
    };

    if (block.type === 'codeBlock') {
      baseElement.language = block.properties?.language || 'javascript';
    }

    if (block.type === 'todoList') {
      baseElement.checked = block.properties?.checked || false;
    }

    if (block.type === 'image') {
      baseElement.src = block.properties?.src || '';
      baseElement.alt = block.properties?.alt || '';
    }

    if (block.type === 'table') {
      baseElement.columns = block.properties?.columns || 3;
      baseElement.rows = block.properties?.rows || 3;
      baseElement.cells = block.properties?.cells || [];
    }

    return baseElement;
  });
}

function slateNodesToBlocks(nodes: Descendant[]): Block[] {
  return nodes.map((node, index) => {
    const element = node as SlateElement;
    const block: Block = {
      id: element.id as string || `block-${index}`,
      type: (element.type as string) || 'paragraph',
      content: '',
    };

    if (element.children && element.children.length > 0) {
      const textNode = element.children[0] as any;
      if (textNode.text !== undefined) {
        block.content = textNode.text;
      }
    }

    if (element.type === 'codeBlock') {
      block.properties = { language: element.language as string || 'javascript' };
    }

    if (element.type === 'todoList') {
      block.properties = { checked: element.checked as boolean || false };
    }

    if (element.type === 'image') {
      block.properties = {
        src: element.src as string || '',
        alt: element.alt as string || '',
      };
    }

    if (element.type === 'table') {
      block.properties = {
        columns: element.columns as number || 3,
        rows: element.rows as number || 3,
        cells: element.cells as any[] || [],
      };
    }

    return block;
  });
}

export function DocumentEditor({
  blocks,
  title,
  onTitleChange,
  onBlocksChange,
  saveStatus,
  collaborators,
  onSendOperation,
}: EditorProps) {
  const [localTitle, setLocalTitle] = useState(title);
  const [slashMenu, setSlashMenu] = useState<{
    show: boolean;
    position: { top: number; left: number };
    filter: string;
    selectedIndex: number;
  } | null>(null);

  const editor = useMemo(
    () => withHistory(withReact(createEditor())),
    []
  );

  const initialValue = useMemo(() => {
    const nodes = blocksToSlateNodes(blocks.length > 0 ? blocks : emptyDocument);
    return nodes;
  }, []);

  const handleTitleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const newTitle = e.target.value;
      setLocalTitle(newTitle);
      onTitleChange(newTitle);
    },
    [onTitleChange]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      const { selection } = editor;

      if (slashMenu?.show) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          const filtered = BLOCK_TYPES.filter((t) =>
            t.label.toLowerCase().includes(slashMenu.filter.toLowerCase())
          );
          setSlashMenu((prev) =>
            prev
              ? {
                  ...prev,
                  selectedIndex: Math.min(prev.selectedIndex + 1, filtered.length - 1),
                }
              : null
          );
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSlashMenu((prev) =>
            prev ? { ...prev, selectedIndex: Math.max(prev.selectedIndex - 1, 0) } : null
          );
          return;
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          const filtered = BLOCK_TYPES.filter((t) =>
            t.label.toLowerCase().includes(slashMenu.filter.toLowerCase())
          );
          const selectedType = filtered[slashMenu.selectedIndex];
          if (selectedType) {
            insertBlockType(editor, selectedType.type);
          }
          setSlashMenu(null);
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          setSlashMenu(null);
          return;
        }
      }

      if (event.key === '/' && selection && Range.isCollapsed(selection)) {
        const [block] = Editor.node(editor, selection);
        const text = Node.string(block);

        if (text === '' || text.endsWith(' ')) {
          event.preventDefault();
          const domRange = ReactEditor.toDOMRange(editor, selection);
          const rect = domRange.getBoundingClientRect();
          setSlashMenu({
            show: true,
            position: {
              top: rect.bottom + window.scrollY,
              left: rect.left + window.scrollX,
            },
            filter: '',
            selectedIndex: 0,
          });
          return;
        }
      }

      if (event.key === 'Backspace' && selection && Range.isCollapsed(selection)) {
        const [block] = Editor.node(editor, selection);
        const text = Node.string(block);
        if (text === '') {
          const element = block as SlateElement;
          if (element.type !== 'paragraph') {
            event.preventDefault();
            Transforms.setNodes(editor, { type: 'paragraph' }, { match: (n) => n === block });
          }
        }
      }
    },
    [editor, slashMenu]
  );

  const insertBlockType = useCallback((editor: Editor, type: string) => {
    const { selection } = editor;
    if (!selection) return;

    if (type === 'divider') {
      Transforms.insertNodes(editor, {
        id: `block-${Date.now()}`,
        type: 'divider',
        children: [{ text: '' }],
      });
      Transforms.insertNodes(editor, {
        id: `block-${Date.now() + 1}`,
        type: 'paragraph',
        children: [{ text: '' }],
      });
    } else if (type === 'image') {
      Transforms.insertNodes(editor, {
        id: `block-${Date.now()}`,
        type: 'image',
        src: '',
        alt: '',
        children: [{ text: '' }],
      });
    } else if (type === 'table') {
      Transforms.insertNodes(editor, {
        id: `block-${Date.now()}`,
        type: 'table',
        columns: 3,
        rows: 3,
        cells: [],
        children: [{ text: '' }],
      });
    } else {
      const newElement: any = {
        id: `block-${Date.now()}`,
        type,
        children: [{ text: '' }],
      };

      if (type === 'codeBlock') {
        newElement.language = 'javascript';
      }
      if (type === 'todoList') {
        newElement.checked = false;
      }

      Transforms.setNodes(editor, newElement, { match: (n) => SlateElement.isElement(n) });
    }
  }, []);

  const renderElement = useCallback((props: any) => {
    return <BlockRenderer {...props} />;
  }, []);

  const renderLeaf = useCallback((props: any) => {
    let { children, leaf } = props;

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
      children = <code className="code-inline">{children}</code>;
    }
    if (leaf.highlight) {
      children = <span className="search-highlight">{children}</span>;
    }

    return <span {...props.attributes}>{children}</span>;
  }, []);

  return (
    <div className="flex-1 flex flex-col h-full bg-white">
      <div className="border-b border-gray-200 px-4 py-2 flex items-center justify-between">
        <Toolbar />
        <CollaboratorsBar collaborators={collaborators} />
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-8 py-8">
          <input
            type="text"
            value={localTitle}
            onChange={handleTitleChange}
            placeholder="文档标题"
            className="w-full text-4xl font-bold text-gray-900 border-none outline-none bg-transparent mb-8 placeholder-gray-300"
          />

          <Slate
            editor={editor}
            initialValue={initialValue}
            onChange={(value) => {
              const blocks = slateNodesToBlocks(value);
              onBlocksChange(blocks);
            }}
          >
            <BlockMenu
              isOpen={slashMenu?.show || false}
              position={slashMenu?.position || { top: 0, left: 0 }}
              filter={slashMenu?.filter || ''}
              selectedIndex={slashMenu?.selectedIndex || 0}
              onSelect={(type) => {
                insertBlockType(editor, type);
                setSlashMenu(null);
              }}
              onFilter={() => {}}
            />
            <Editable
              className="slate-editor prose prose-lg max-w-none"
              renderElement={renderElement}
              renderLeaf={renderLeaf}
              onKeyDown={handleKeyDown}
              placeholder="开始输入内容，或输入 / 打开命令面板..."
              spellCheck
            />
          </Slate>
        </div>
      </div>

      <SaveIndicator status={saveStatus} />
    </div>
  );
}
