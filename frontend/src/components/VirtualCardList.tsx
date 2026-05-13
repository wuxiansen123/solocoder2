import React, { useMemo, useCallback, memo } from 'react';
import { FixedSizeList as List } from 'react-window';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Card } from '../types';
import CardItem from './CardItem';

interface VirtualCardListProps {
  cards: Card[];
  columnId: string;
  onCardClick: (card: Card) => void;
  itemHeight?: number;
}

interface VirtualRowProps {
  index: number;
  style: React.CSSProperties;
  data: {
    cards: Card[];
    onCardClick: (card: Card) => void;
  };
}

const VirtualRow = memo(({ index, style, data }: VirtualRowProps) => {
  const card = data.cards[index];
  
  if (!card) return <div style={style} />;
  
  return (
    <div style={{ ...style, padding: '4px 0' }}>
      <CardItem
        card={card}
        onClick={() => data.onCardClick(card)}
      />
    </div>
  );
});

VirtualRow.displayName = 'VirtualRow';

const VirtualCardList: React.FC<VirtualCardListProps> = ({
  cards,
  columnId,
  onCardClick,
  itemHeight = 120,
}) => {
  const listHeight = useMemo(() => {
    const maxVisibleItems = 8;
    const visibleCount = Math.min(cards.length, maxVisibleItems);
    return visibleCount * itemHeight + (visibleCount > 0 ? 16 : 0);
  }, [cards.length, itemHeight]);

  const itemData = useMemo(() => ({
    cards,
    onCardClick,
  }), [cards, onCardClick]);

  const renderRow = useCallback((props: { index: number; style: React.CSSProperties }) => (
    <VirtualRow {...props} data={itemData} />
  ), [itemData]);

  if (cards.length === 0) {
    return (
      <div className="min-h-2 flex items-center justify-center text-gray-400 text-sm py-4">
        暂无卡片
      </div>
    );
  }

  return (
    <SortableContext
      items={cards.map((c) => c.id)}
      strategy={verticalListSortingStrategy}
    >
      <List
        height={Math.max(listHeight, 60)}
        itemCount={cards.length}
        itemSize={itemHeight}
        width="100%"
        itemData={itemData}
        overscanCount={3}
      >
        {renderRow}
      </List>
    </SortableContext>
  );
};

export default memo(VirtualCardList);
