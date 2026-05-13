import React, { useState } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useFormDesigner } from '../context/FormDesignerContext';
import SortableFieldItem from './SortableFieldItem';
import FieldPreview from './FieldPreview';
import { FIELD_TYPES } from '../utils/fieldTypes';
import type { FormField } from '../types';

interface FormCanvasProps {}

const FormCanvas: React.FC<FormCanvasProps> = () => {
  const { state, reorderFields, addField, selectField } = useFormDesigner();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeFieldType, setActiveFieldType] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    setActiveId(active.id as string);
    const fieldType = active.data.current?.fieldType;
    if (fieldType) {
      setActiveFieldType(fieldType);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    setActiveFieldType(null);

    const isExternalField = active.data.current?.fieldType;

    if (isExternalField) {
      await addField(isExternalField);
      return;
    }

    if (over && active.id !== over.id) {
      const oldIndex = state.fields.findIndex((f) => f.id === active.id);
      const newIndex = state.fields.findIndex((f) => f.id === over.id);

      if (oldIndex !== -1 && newIndex !== -1) {
        const newOrder = arrayMove(
          state.fields.map((f) => f.id),
          oldIndex,
          newIndex
        );
        await reorderFields(newOrder);
      }
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const fieldType = e.dataTransfer.getData('fieldType');
    if (fieldType) {
      await addField(fieldType);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const activeField = activeId
    ? state.fields.find((f) => f.id === activeId)
    : null;

  const overlayField = activeFieldType
    ? {
        id: 'overlay',
        type: activeFieldType,
        position: 0,
        config: FIELD_TYPES.find((f) => f.type === activeFieldType)?.defaultConfig || {},
      }
    : activeField;

  return (
    <div className="flex-1 overflow-y-auto bg-gray-100 p-6">
      <div className="max-w-3xl mx-auto">
        <div
          className="bg-white rounded-lg shadow-sm border border-gray-200 p-6"
          onDrop={handleDrop}
          onDragOver={handleDragOver}
        >
          {state.form && (
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900">
                {state.form.title || '未命名表单'}
              </h2>
              {state.form.description && (
                <p className="mt-2 text-gray-600">{state.form.description}</p>
              )}
            </div>
          )}

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={state.fields.map((f) => f.id)}
              strategy={verticalListSortingStrategy}
            >
              {state.fields.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed border-gray-300 rounded-lg">
                  <div className="text-4xl mb-4">📝</div>
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    画布为空
                  </h3>
                  <p className="text-gray-500">
                    从左侧拖拽字段到这里，或点击左侧字段添加
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {state.fields.map((field) => (
                    <SortableFieldItem
                      key={field.id}
                      field={field}
                      isSelected={state.selectedFieldId === field.id}
                      onSelect={selectField}
                    />
                  ))}
                </div>
              )}
            </SortableContext>

            <DragOverlay>
              {overlayField && (
                <div style={{ opacity: 0.8 }}>
                  <FieldPreview
                    field={overlayField as FormField}
                    isSelected={false}
                    disabled={true}
                  />
                </div>
              )}
            </DragOverlay>
          </DndContext>
        </div>
      </div>
    </div>
  );
};

export default FormCanvas;
