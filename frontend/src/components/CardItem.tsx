import React, { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Card, Priority } from '../types';

interface CardItemProps {
  card: Card;
  onClick: () => void;
  isDragging?: boolean;
}

const priorityColors: Record<Priority, string> = {
  urgent: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-yellow-500',
  low: 'bg-green-500',
};

const priorityLabels: Record<Priority, string> = {
  urgent: '紧急',
  high: '高',
  medium: '中',
  low: '低',
};

const areCardPropsEqual = (prev: CardItemProps, next: CardItemProps): boolean => {
  if (prev.isDragging !== next.isDragging) return false;
  
  const prevCard = prev.card;
  const nextCard = next.card;
  
  return (
    prevCard.id === nextCard.id &&
    prevCard.position === nextCard.position &&
    prevCard.columnId === nextCard.columnId &&
    prevCard.title === nextCard.title &&
    prevCard.priority === nextCard.priority &&
    prevCard.dueDate === nextCard.dueDate &&
    prevCard.assigneeId === nextCard.assigneeId &&
    (prevCard.tags?.length ?? 0) === (nextCard.tags?.length ?? 0) &&
    prevCard.updatedAt === nextCard.updatedAt
  );
};

const CardItem: React.FC<CardItemProps> = memo(({ card, onClick, isDragging }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: card.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="bg-white rounded-lg p-3 shadow-sm cursor-pointer hover:shadow-md transition-shadow"
    >
      <div className="flex items-start justify-between mb-2">
        <h4 className="text-sm font-medium text-gray-900 flex-1">
          {card.title}
        </h4>
        <span
          className={`ml-2 w-2 h-2 rounded-full flex-shrink-0 mt-1 ${priorityColors[card.priority]}`}
          title={priorityLabels[card.priority]}
        />
      </div>

      {card.tags && card.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {card.tags.map((tag) => (
            <span
              key={tag.id}
              className="text-xs px-2 py-0.5 rounded"
              style={{ backgroundColor: `${tag.color}33`, color: tag.color }}
            >
              {tag.name}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-gray-500">
        {card.dueDate && (
          <span className="flex items-center">
            📅 {new Date(card.dueDate).toLocaleDateString('zh-CN')}
          </span>
        )}
        {card.assignee && (
          <div className="flex items-center space-x-1">
            <div className="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs">
              {card.assignee.name.charAt(0).toUpperCase()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}, areCardPropsEqual);

CardItem.displayName = 'CardItem';

export default CardItem;
