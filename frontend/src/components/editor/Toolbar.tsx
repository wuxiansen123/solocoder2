import React from 'react';
import { useSlate } from 'slate-react';
import { Editor, Transforms, Range } from 'slate';
import {
  Bold,
  Italic,
  Underline,
  Code,
  Link,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Heading1,
  Heading2,
  Heading3,
  Undo,
  Redo,
} from 'lucide-react';

interface ToolbarButtonProps {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}

function ToolbarButton({ active, onClick, children, title }: ToolbarButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`p-2 rounded hover:bg-gray-100 transition-colors ${
        active ? 'bg-gray-100 text-primary-600' : 'text-gray-600'
      }`}
      title={title}
    >
      {children}
    </button>
  );
}

export function Toolbar() {
  const editor = useSlate();

  const isMarkActive = (format: string) => {
    const marks = Editor.marks(editor);
    return marks ? marks[format as keyof typeof marks] === true : false;
  };

  const toggleMark = (format: string) => {
    if (isMarkActive(format)) {
      Editor.removeMark(editor, format);
    } else {
      Editor.addMark(editor, format, true);
    }
  };

  const isBlockActive = (format: string) => {
    const { selection } = editor;
    if (!selection) return false;

    const [match] = Array.from(
      Editor.nodes(editor, {
        at: Editor.unhangRange(editor, selection),
        match: (n) => (n as any).type === format,
      })
    );

    return !!match;
  };

  const toggleBlock = (format: string) => {
    const isActive = isBlockActive(format);

    Transforms.setNodes(
      editor,
      {
        type: isActive ? 'paragraph' : format,
        ...(format === 'todoList' ? { checked: false } : {}),
        ...(format === 'codeBlock' ? { language: 'javascript' } : {}),
      },
      { match: (n) => (n as any).type !== undefined }
    );
  };

  const insertLink = () => {
    const url = window.prompt('请输入链接地址：');
    if (url) {
      Editor.addMark(editor, 'link', url);
    }
  };

  const hasSelection = editor.selection && !Range.isCollapsed(editor.selection);

  return (
    <div className="flex items-center gap-1 border-r border-gray-200 pr-4">
      <ToolbarButton onClick={() => editor.undo()} title="撤销">
        <Undo className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.redo()} title="重做">
        <Redo className="w-4 h-4" />
      </ToolbarButton>

      <div className="w-px h-5 bg-gray-200 mx-1" />

      <ToolbarButton
        active={isMarkActive('bold')}
        onClick={() => toggleMark('bold')}
        title="加粗"
      >
        <Bold className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton
        active={isMarkActive('italic')}
        onClick={() => toggleMark('italic')}
        title="斜体"
      >
        <Italic className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton
        active={isMarkActive('underline')}
        onClick={() => toggleMark('underline')}
        title="下划线"
      >
        <Underline className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton
        active={isMarkActive('code')}
        onClick={() => toggleMark('code')}
        title="行内代码"
      >
        <Code className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={insertLink} title="插入链接">
        <Link className="w-4 h-4" />
      </ToolbarButton>

      <div className="w-px h-5 bg-gray-200 mx-1" />

      <ToolbarButton
        active={isBlockActive('heading1')}
        onClick={() => toggleBlock('heading1')}
        title="标题 1"
      >
        <Heading1 className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton
        active={isBlockActive('heading2')}
        onClick={() => toggleBlock('heading2')}
        title="标题 2"
      >
        <Heading2 className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton
        active={isBlockActive('heading3')}
        onClick={() => toggleBlock('heading3')}
        title="标题 3"
      >
        <Heading3 className="w-4 h-4" />
      </ToolbarButton>

      <div className="w-px h-5 bg-gray-200 mx-1" />

      <ToolbarButton
        active={isBlockActive('bulletList')}
        onClick={() => toggleBlock('bulletList')}
        title="无序列表"
      >
        <List className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton
        active={isBlockActive('numberedList')}
        onClick={() => toggleBlock('numberedList')}
        title="有序列表"
      >
        <ListOrdered className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton
        active={isBlockActive('todoList')}
        onClick={() => toggleBlock('todoList')}
        title="待办清单"
      >
        <CheckSquare className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton
        active={isBlockActive('blockquote')}
        onClick={() => toggleBlock('blockquote')}
        title="引用"
      >
        <Quote className="w-4 h-4" />
      </ToolbarButton>
    </div>
  );
}
