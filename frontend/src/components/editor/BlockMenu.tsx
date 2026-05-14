import React from 'react';
import {
  Type,
  Heading1,
  Heading2,
  Heading3,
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
  { type: 'paragraph', label: '普通文本', icon: Type, description: '默认文本块' },
  { type: 'heading1', label: '标题 1', icon: Heading1, description: '大标题' },
  { type: 'heading2', label: '标题 2', icon: Heading2, description: '中标题' },
  { type: 'heading3', label: '标题 3', icon: Heading3, description: '小标题' },
  { type: 'bulletList', label: '无序列表', icon: List, description: '项目符号列表' },
  { type: 'numberedList', label: '有序列表', icon: ListOrdered, description: '数字编号列表' },
  { type: 'todoList', label: '待办清单', icon: CheckSquare, description: '带复选框的列表' },
  { type: 'codeBlock', label: '代码块', icon: Code2, description: '语法高亮代码块' },
  { type: 'blockquote', label: '引用', icon: Quote, description: '引用文本块' },
  { type: 'divider', label: '分割线', icon: Minus, description: '水平分割线' },
  { type: 'image', label: '图片', icon: Image, description: '上传或嵌入图片' },
  { type: 'table', label: '表格', icon: Table, description: '创建表格' },
];

interface BlockMenuProps {
  isOpen: boolean;
  position: { top: number; left: number };
  filter: string;
  selectedIndex: number;
  onSelect: (type: string) => void;
  onFilter: (filter: string) => void;
}

export function BlockMenu({ isOpen, position, filter, selectedIndex, onSelect }: BlockMenuProps) {
  if (!isOpen) return null;

  const filtered = BLOCK_TYPES.filter((t) =>
    t.label.toLowerCase().includes(filter.toLowerCase())
  );

  const groups = [
    {
      title: '基础块',
      types: filtered.filter((t) => ['paragraph', 'heading1', 'heading2', 'heading3'].includes(t.type)),
    },
    {
      title: '列表',
      types: filtered.filter((t) => ['bulletList', 'numberedList', 'todoList'].includes(t.type)),
    },
    {
      title: '高级块',
      types: filtered.filter((t) =>
        ['codeBlock', 'blockquote', 'divider', 'image', 'table'].includes(t.type)
      ),
    },
  ];

  return (
    <div
      className="slash-menu"
      style={{
        top: position.top,
        left: position.left,
      }}
    >
      {groups.map(
        (group) =>
          group.types.length > 0 && (
            <div key={group.title}>
              <div className="px-3 py-2 text-xs font-medium text-gray-500 bg-gray-50">
                {group.title}
              </div>
              {group.types.map((type, index) => {
                const Icon = type.icon;
                return (
                  <div
                    key={type.type}
                    className={`slash-menu-item ${
                      index === selectedIndex ? 'selected' : ''
                    }`}
                    onClick={() => onSelect(type.type)}
                  >
                    <Icon className="w-4 h-4" />
                    <div>
                      <div className="text-sm font-medium">{type.label}</div>
                      <div className="text-xs text-gray-500">{type.description}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
      )}
      {filtered.length === 0 && (
        <div className="p-4 text-center text-gray-500 text-sm">没有找到匹配的块类型</div>
      )}
    </div>
  );
}
