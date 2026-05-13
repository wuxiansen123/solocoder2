import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import FieldPreview from './FieldPreview';
import type { FormField } from '../types';

interface SortableFieldItemProps {
  field: FormField;
  isSelected: boolean;
  onSelect: (fieldId: string) => void;
}

const SortableFieldItem: React.FC<SortableFieldItemProps> = ({
  field,
  isSelected,
  onSelect,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: field.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 999 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div
        {...attributes}
        {...listeners}
        className="cursor-move"
      >
        <FieldPreview
          field={field}
          isSelected={isSelected}
          onClick={() => onSelect(field.id)}
          disabled={true}
        />
      </div>
    </div>
  );
};

export default SortableFieldItem;
