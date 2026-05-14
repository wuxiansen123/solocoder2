import React, { useState } from 'react';
import { Element, Transforms } from 'slate';
import { useSlate } from 'slate-react';
import { GripVertical, Check, Code, Image, Table } from 'lucide-react';
import Prism from 'prismjs';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-go';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-sql';

const LANGUAGES = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'go', label: 'Go' },
  { value: 'sql', label: 'SQL' },
  { value: 'css', label: 'CSS' },
];

interface BlockRendererProps {
  attributes: any;
  children: React.ReactNode;
  element: any;
}

export function BlockRenderer({ attributes, children, element }: BlockRendererProps) {
  const editor = useSlate();

  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    Transforms.setNodes(
      editor,
      { checked: e.target.checked },
      { match: (n) => n === element }
    );
  };

  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    Transforms.setNodes(
      editor,
      { language: e.target.value },
      { match: (n) => n === element }
    );
  };

  switch (element.type) {
    case 'heading1':
      return (
        <h1 className="text-3xl font-bold mb-4 mt-6" {...attributes}>
          {children}
        </h1>
      );
    case 'heading2':
      return (
        <h2 className="text-2xl font-semibold mb-3 mt-5" {...attributes}>
          {children}
        </h2>
      );
    case 'heading3':
      return (
        <h3 className="text-xl font-medium mb-2 mt-4" {...attributes}>
          {children}
        </h3>
      );
    case 'bulletList':
      return (
        <ul className="list-disc pl-6 my-2" {...attributes}>
          {children}
        </ul>
      );
    case 'numberedList':
      return (
        <ol className="list-decimal pl-6 my-2" {...attributes}>
          {children}
        </ol>
      );
    case 'todoList':
      return (
        <div className="check-list-item my-2" {...attributes}>
          <input
            type="checkbox"
            checked={element.checked || false}
            onChange={handleCheckboxChange}
            className="mt-1"
          />
          <span className={element.checked ? 'todo-checked' : ''}>{children}</span>
        </div>
      );
    case 'codeBlock':
      return (
        <div className="my-4" {...attributes}>
          <div className="flex items-center justify-between bg-gray-800 rounded-t-lg px-3 py-2">
            <select
              value={element.language || 'javascript'}
              onChange={handleLanguageChange}
              className="bg-gray-700 text-white text-sm px-2 py-1 rounded"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
            <Code className="w-4 h-4 text-gray-400" />
          </div>
          <pre className="code-block rounded-t-none">
            <code className={`language-${element.language || 'javascript'}`}>{children}</code>
          </pre>
        </div>
      );
    case 'blockquote':
      return (
        <blockquote className="blockquote" {...attributes}>
          {children}
        </blockquote>
      );
    case 'divider':
      return (
        <div className="divider" {...attributes}>
          {children}
        </div>
      );
    case 'image':
      return (
        <div className="my-4" {...attributes}>
          {element.src ? (
            <div className="image-wrapper">
              <img
                src={element.src}
                alt={element.alt || ''}
                className="max-w-full rounded-lg"
              />
            </div>
          ) : (
            <ImageUploadPlaceholder element={element} />
          )}
          {children}
        </div>
      );
    case 'table':
      return (
        <div className="table-wrapper" {...attributes}>
          <TableEditor element={element} />
          {children}
        </div>
      );
    default:
      return (
        <p className="my-2 leading-relaxed" {...attributes}>
          {children}
        </p>
      );
  }
}

function ImageUploadPlaceholder({ element }: { element: any }) {
  const editor = useSlate();
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const reader = new FileReader();
    reader.onload = () => {
      Transforms.setNodes(
        editor,
        { src: reader.result as string, alt: file.name },
        { match: (n) => n === element }
      );
      setUploading(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
      <Image className="w-12 h-12 text-gray-400 mx-auto mb-2" />
      <input
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        id={`image-upload-${element.id}`}
      />
      <label
        htmlFor={`image-upload-${element.id}`}
        className="text-primary-600 hover:text-primary-700 cursor-pointer"
      >
        {uploading ? '上传中...' : '点击上传图片'}
      </label>
    </div>
  );
}

function TableEditor({ element }: { element: any }) {
  const editor = useSlate();
  const rows = element.rows || 3;
  const cols = element.columns || 3;

  const [cells, setCells] = useState<string[][]>(() => {
    if (element.cells && element.cells.length > 0) {
      return element.cells.map((row: any) => row.map((cell: any) => cell.content || ''));
    }
    return Array.from({ length: rows }, () => Array(cols).fill(''));
  });

  const handleCellChange = (row: number, col: number, value: string) => {
    const newCells = [...cells];
    newCells[row] = [...newCells[row]];
    newCells[row][col] = value;
    setCells(newCells);

    const cellsData = newCells.map((row) => row.map((content) => ({ content })));
    Transforms.setNodes(
      editor,
      { cells: cellsData },
      { match: (n) => n === element }
    );
  };

  const addRow = () => {
    const newCells = [...cells, Array(cols).fill('')];
    setCells(newCells);
    Transforms.setNodes(
      editor,
      {
        rows: cells.length + 1,
        cells: newCells.map((row) => row.map((content) => ({ content }))),
      },
      { match: (n) => n === element }
    );
  };

  const addColumn = () => {
    const newCells = cells.map((row) => [...row, '']);
    setCells(newCells);
    Transforms.setNodes(
      editor,
      {
        columns: cols + 1,
        cells: newCells.map((row) => row.map((content) => ({ content }))),
      },
      { match: (n) => n === element }
    );
  };

  return (
    <div>
      <div className="overflow-x-auto mb-2">
        <table className="min-w-full border-collapse">
          <tbody>
            {cells.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, colIndex) => (
                  <td
                    key={colIndex}
                    className="border border-gray-300 p-0"
                  >
                    <input
                      type="text"
                      value={cell}
                      onChange={(e) => handleCellChange(rowIndex, colIndex, e.target.value)}
                      className={`w-full h-full px-2 py-1 outline-none ${
                        rowIndex === 0 ? 'bg-gray-100 font-medium' : 'bg-white'
                      }`}
                      placeholder={rowIndex === 0 ? '表头' : ''}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2 text-sm text-gray-500">
        <button onClick={addRow} className="hover:text-gray-700">
          + 添加行
        </button>
        <span>|</span>
        <button onClick={addColumn} className="hover:text-gray-700">
          + 添加列
        </button>
      </div>
    </div>
  );
}
