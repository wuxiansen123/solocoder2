import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Descendant, createEditor, Editor, Transforms, Node, Range, Text } from 'slate';
import { Slate, Editable, withReact, ReactEditor, useSlate } from 'slate-react';
import { produce } from 'immer';

const BLOCK_HEIGHT = 48;
const BUFFER_COUNT = 5;
const LARGE_BUFFER_COUNT = 20;
const LARGE_BLOCK_THRESHOLD = 500;

interface VirtualScrollEditorProps {
  initialValue: Descendant[];
  onChange: (value: Descendant[]) => void;
  onSave: () => void;
  onAutoSave?: () => void;
}

const LazyImage = ({ src, alt, onLoad }: {
  src: string;
  alt?: string;
  onLoad?: () => void;
}) => {
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!imgRef.current) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(imgRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={imgRef} className="relative">
      {!loaded && (
        <div className="w-full h-48 bg-gray-200 rounded flex items-center justify-center animate-pulse">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {visible && (
        <img
          src={src}
          alt={alt || ''}
          onLoad={() => {
            setLoaded(true);
            onLoad?.();
          }}
          className={`w-full rounded ${loaded ? 'opacity-100' : 'opacity-0 absolute inset-0'}`}
        />
      )}
    </div>
  );
};

const areEqualBlocks = (prev: any, next: any): boolean => {
  if (prev.id !== next.id) return false;
  if (prev.type !== next.type) return false;
  
  const prevContent = prev.children?.[0]?.text || '';
  const nextContent = next.children?.[0]?.text || '';
  if (prevContent !== nextContent) return false;

  if (JSON.stringify(prev.config) !== JSON.stringify(next.config)) {
    return false;
  }

  return true;
};

const BlockComponent = React.memo(({ element, attributes, children }: {
  element: any;
  attributes: any;
  children: any;
}) => {
  switch (element.type) {
    case 'heading1':
      return <h1 {...attributes} className="text-3xl font-bold">{children}</h1>;
    case 'heading2':
      return <h2 {...attributes} className="text-2xl font-bold">{children}</h2>;
    case 'heading3':
      return <h3 {...attributes} className="text-xl font-bold">{children}</h3>;
    case 'bulleted-list':
      return <ul {...attributes} className="list-disc pl-6">{children}</ul>;
    case 'numbered-list':
      return <ol {...attributes} className="list-decimal pl-6">{children}</ol>;
    case 'list-item':
      return <li {...attributes}>{children}</li>;
    case 'quote':
      return <blockquote {...attributes} className="border-l-4 border-gray-300 pl-4 italic">{children}</blockquote>;
    case 'code':
      return (
        <pre {...attributes} className="bg-gray-900 text-green-400 p-4 rounded overflow-x-auto">
          <code>{children}</code>
        </pre>
      );
    case 'image':
      return (
        <div {...attributes}>
          <LazyImage
            src={element.config?.url || ''}
            alt={element.config?.alt || ''}
          />
          {children}
        </div>
      );
    case 'divider':
      return <hr {...attributes} className="my-4 border-gray-300" />;
    default:
      return <p {...attributes}>{children}</p>;
  }
}, areEqualBlocks);

export function VirtualScrollEditor({
  initialValue,
  onChange,
  onSave,
  onAutoSave
}: VirtualScrollEditorProps) {
  const [editor] = useState(() => withReact(createEditor()));
  const [value, setValue] = useState<Descendant[]>(initialValue);
  const [visibleRange, setVisibleRange] = useState({ start: 0, end: 20 });
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const blockHeightsRef = useRef<Map<number, number>>(new Map());
  const lastInputTime = useRef<number>(0);
  const autoSaveTimer = useRef<NodeJS.Timeout | null>(null);
  const forcedSaveTimer = useRef<NodeJS.Timeout | null>(null);

  const bufferCount = value.length >= LARGE_BLOCK_THRESHOLD ? LARGE_BUFFER_COUNT : BUFFER_COUNT;

  const totalHeight = useMemo(() => {
    let height = 0;
    for (let i = 0; i < value.length; i++) {
      height += blockHeightsRef.current.get(i) || BLOCK_HEIGHT;
    }
    return height;
  }, [value.length]);

  const getOffsetBefore = useCallback((index: number): number => {
    let offset = 0;
    for (let i = 0; i < index; i++) {
      offset += blockHeightsRef.current.get(i) || BLOCK_HEIGHT;
    }
    return offset;
  }, []);

  const calculateVisibleRange = useCallback(() => {
    if (!scrollContainerRef.current) return;

    const container = scrollContainerRef.current;
    const scrollTop = container.scrollTop;
    const viewportHeight = container.clientHeight;

    let start = 0;
    let currentOffset = 0;
    
    for (let i = 0; i < value.length; i++) {
      const blockHeight = blockHeightsRef.current.get(i) || BLOCK_HEIGHT;
      
      if (currentOffset + blockHeight < scrollTop) {
        currentOffset += blockHeight;
        start = i + 1;
      } else {
        break;
      }
    }

    let end = start;
    currentOffset = getOffsetBefore(start);
    
    for (let i = start; i < value.length; i++) {
      const blockHeight = blockHeightsRef.current.get(i) || BLOCK_HEIGHT;
      if (currentOffset <= scrollTop + viewportHeight) {
        currentOffset += blockHeight;
        end = i + 1;
      } else {
        break;
      }
    }

    const bufferedStart = Math.max(0, start - bufferCount);
    const bufferedEnd = Math.min(value.length, end + bufferCount);

    setVisibleRange({ start: bufferedStart, end: bufferedEnd });
  }, [value.length, bufferCount, getOffsetBefore]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    let rafId: number;
    const handleScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(calculateVisibleRange);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    calculateVisibleRange();

    return () => {
      container.removeEventListener('scroll', handleScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [calculateVisibleRange]);

  const measureBlockHeights = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const blockElements = container.querySelectorAll('[data-block-index]');
    blockElements.forEach((el, i) => {
      const index = parseInt(el.getAttribute('data-block-index') || '0', 10);
      const rect = el.getBoundingClientRect();
      if (rect.height > 0) {
        blockHeightsRef.current.set(visibleRange.start + i, rect.height);
      }
    });
  }, [visibleRange.start]);

  useEffect(() => {
    const timer = setTimeout(measureBlockHeights, 100);
    return () => clearTimeout(timer);
  }, [visibleRange, value.length, measureBlockHeights]);

  const handleChange = useCallback((newValue: Descendant[]) => {
    const now = Date.now();
    lastInputTime.current = now;

    setValue(prev => {
      if (prev === newValue) return prev;
      const next = produce(prev, draft => {
        for (let i = 0; i < newValue.length; i++) {
          const oldBlock = prev[i];
          const newBlock = newValue[i];
          
          if (!oldBlock || !areEqualBlocks(oldBlock, newBlock)) {
            draft[i] = newBlock;
          }
        }
      });
      return next.length !== prev.length ? newValue : next;
    });

    onChange(newValue);

    if (autoSaveTimer.current) {
      clearTimeout(autoSaveTimer.current);
    }
    autoSaveTimer.current = setTimeout(() => {
      onAutoSave?.();
    }, 2000);

    if (!forcedSaveTimer.current) {
      forcedSaveTimer.current = setTimeout(() => {
        onAutoSave?.();
        forcedSaveTimer.current = null;
      }, 30000);
    }
  }, [onChange, onAutoSave]);

  const renderLeaf = useCallback((props: any) => {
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
      children = <code>{children}</code>;
    }

    return <span {...attributes}>{children}</span>;
  }, []);

  const renderElement = useCallback((props: any) => {
    const index = props.element._index ?? visibleRange.start;
    return (
      <div data-block-index={index}>
        <BlockComponent {...props} />
      </div>
    );
  }, [visibleRange.start]);

  const visibleBlocks = useMemo(() => {
    return value.slice(visibleRange.start, visibleRange.end).map((block, i) => ({
      ...block,
      _index: visibleRange.start + i
    }));
  }, [value, visibleRange]);

  const offsetTop = useMemo(() => {
    return getOffsetBefore(visibleRange.start);
  }, [visibleRange.start, getOffsetBefore]);

  const offsetBottom = useMemo(() => {
    const visibleEnd = visibleRange.end;
    let offset = 0;
    for (let i = visibleEnd; i < value.length; i++) {
      offset += blockHeightsRef.current.get(i) || BLOCK_HEIGHT;
    }
    return offset;
  }, [visibleRange.end, value.length]);

  return (
    <div
      ref={scrollContainerRef}
      className="h-full overflow-y-auto"
    >
      <div style={{ height: offsetTop }} />
      
      <Slate editor={editor} initialValue={visibleBlocks} onChange={handleChange}>
        <Editable
          renderElement={renderElement}
          renderLeaf={renderLeaf}
          placeholder="开始输入..."
          className="min-h-[200px] outline-none"
          spellCheck={false}
        />
      </Slate>

      <div style={{ height: offsetBottom }} />
    </div>
  );
}

export default VirtualScrollEditor;
