import React, { memo, useMemo } from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { BoardColumn, Card } from '../types';
import VirtualCardList from './VirtualCardList';
import CardItem from './CardItem';

interface KanbanColumnProps {
  column: BoardColumn;
  cards: Card[];
  onAddCard: () => void;
  onCardClick: (card: Card) => void;
  useVirtualization?: boolean;
}

const KanbanColumn: React.FC<KanbanColumnProps> = memo(({
  column,
  cards,
  onAddCard,
  onCardClick,
  useVirtualization = true,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
  });

  const isOverWipLimit = useMemo(() => 
    column.wipLimit !== null && cards.length >= column.wipLimit,
    [column.wipLimit, cards.length]
  );

  return (
    <div
      ref={setNodeRef}
      className={`w-80 flex-shrink-0 bg-gray-200 rounded-lg p-3 ${
        isOver ? 'bg-blue-100 ring-2 ring-blue-400' : ''
      }`}
    >
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center space-x-2">
          <h3 className="font-semibold text-gray-800">{column.name}</h3>
          <span
            className={`text-xs px-2 py-0.5 rounded-full ${
              isOverWipLimit
                ? 'bg-red-100 text-red-700'
                : 'bg-gray-300 text-gray-700'
            }`}
          >
            {cards.length}
            {column.wipLimit !== null && ` / ${column.wipLimit}`}
          </span>
        </div>
      </div>

      {useVirtualization && cards.length > 20 ? (
        <VirtualCardList
          cards={cards}
          columnId={column.id}
          onCardClick={onCardClick}
        />
      ) : (
        <div className="space-y-2 min-h-2 max-h-[500px] overflow-y-auto">
          {cards.map((card) => (
            <CardItem
              key={card.id}
              card={card}
              onClick={() => onCardClick(card)}
            />
          ))}
        </div>
      )}

      <button
        onClick={onAddCard}
        disabled={isOverWipLimit}
        className={`mt-3 w-full py-2 rounded text-sm ${
          isOverWipLimit
            ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
            : 'bg-gray-300 hover:bg-gray-400 text-gray-700'
        }`}
      >
        + 添加卡片
      </button>
    </div>
  );
});

KanbanColumn.displayName = 'KanbanColumn';

export default KanbanColumn;
