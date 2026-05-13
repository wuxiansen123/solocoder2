import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  DragEndEvent,
  DragStartEvent,
  DragOverEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { boardApi, cardApi, filterApi } from '../services/api';
import { Board, BoardColumn, Card, UserFilter } from '../types';
import KanbanColumn from '../components/KanbanColumn';
import CardItem from '../components/CardItem';
import CardModal from '../components/CardModal';
import FilterPanel from '../components/FilterPanel';
import SearchBar from '../components/SearchBar';
import SavedFilters from '../components/SavedFilters';
import { filterWorkerManager } from '../services/workerManager';
import {
  initSocket,
  disconnectSocket,
  joinBoard,
  leaveBoard,
  getSocket,
} from '../services/socket';

const BATCH_SIZE = 50;
const CARD_PERF_THRESHOLD = 100;

const BoardPage: React.FC = () => {
  const { boardId } = useParams<{ boardId: string }>();
  const [board, setBoard] = useState<Board | null>(null);
  const [columns, setColumns] = useState<BoardColumn[]>([]);
  const [allCards, setAllCards] = useState<Card[]>([]);
  const [displayCards, setDisplayCards] = useState<Card[]>([]);
  const [activeCard, setActiveCard] = useState<Card | null>(null);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [showCardModal, setShowCardModal] = useState(false);
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [showCreateCardModal, setShowCreateCardModal] = useState(false);
  const [newCardColumnId, setNewCardColumnId] = useState<string | null>(null);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string[] | string | null>>({});
  const [savedFilters, setSavedFilters] = useState<UserFilter[]>([]);
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null);
  const [isFiltering, setIsFiltering] = useState(false);
  const [perfMetrics, setPerfMetrics] = useState<{
    filterTime: number;
    renderTime: number;
  }>({ filterTime: 0, renderTime: 0 });

  const renderStartTime = useRef<number>(0);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const socketHandlersRef = useRef<{
    created: (data: { card: Card }) => void;
    updated: (data: { card: Card }) => void;
    moved: (data: { card: Card }) => void;
    deleted: (data: { cardId: string }) => void;
  } | null>(null);

  const handleCardCreated = useCallback((data: { card: Card }) => {
    setAllCards((prev) => [...prev, data.card]);
  }, []);

  const handleCardUpdated = useCallback((data: { card: Card }) => {
    setAllCards((prev) =>
      prev.map((c) => (c.id === data.card.id ? data.card : c))
    );
  }, []);

  const handleCardMoved = useCallback((data: { card: Card }) => {
    setAllCards((prev) =>
      prev.map((c) => (c.id === data.card.id ? data.card : c))
    );
  }, []);

  const handleCardDeleted = useCallback((data: { cardId: string }) => {
    setAllCards((prev) => prev.filter((c) => c.id !== data.cardId));
  }, []);

  useEffect(() => {
    socketHandlersRef.current = {
      created: handleCardCreated,
      updated: handleCardUpdated,
      moved: handleCardMoved,
      deleted: handleCardDeleted,
    };
  }, [handleCardCreated, handleCardUpdated, handleCardMoved, handleCardDeleted]);

  useEffect(() => {
    if (boardId) {
      loadBoard();
      loadColumns();
      loadCards();
      loadSavedFilters();
      initSocket();

      const socket = getSocket();
      if (socket && socketHandlersRef.current) {
        joinBoard(boardId);
        socket.on('card:created', socketHandlersRef.current.created);
        socket.on('card:updated', socketHandlersRef.current.updated);
        socket.on('card:moved', socketHandlersRef.current.moved);
        socket.on('card:deleted', socketHandlersRef.current.deleted);
      }
    }

    return () => {
      if (boardId) {
        const socket = getSocket();
        if (socket && socketHandlersRef.current) {
          leaveBoard(boardId);
          socket.off('card:created', socketHandlersRef.current.created);
          socket.off('card:updated', socketHandlersRef.current.updated);
          socket.off('card:moved', socketHandlersRef.current.moved);
          socket.off('card:deleted', socketHandlersRef.current.deleted);
        }
        disconnectSocket();
      }
    };
  }, [boardId]);

  const applyFilters = useCallback(async () => {
    if (allCards.length === 0) {
      setDisplayCards([]);
      return;
    }

    const hasFilters = searchQuery || Object.keys(filters).length > 0;
    
    if (!hasFilters) {
      setDisplayCards(allCards);
      return;
    }

    setIsFiltering(true);
    const startTime = performance.now();

    try {
      const result = await filterWorkerManager.filter(allCards, {
        search: searchQuery,
        assigneeIds: filters.assigneeIds as string[] | undefined,
        tagIds: filters.tagIds as string[] | undefined,
        priorities: filters.priorities as string[] | undefined,
        dueDateStart: filters.dueDateStart as string | undefined,
        dueDateEnd: filters.dueDateEnd as string | undefined,
      });

      setDisplayCards(result.filteredCards);
      setPerfMetrics((prev) => ({ ...prev, filterTime: result.timing }));
    } catch (error) {
      console.error('Filter error:', error);
      setDisplayCards(allCards);
    } finally {
      setIsFiltering(false);
    }
  }, [allCards, searchQuery, filters]);

  useEffect(() => {
    const timer = setTimeout(() => {
      applyFilters();
    }, 300);
    return () => clearTimeout(timer);
  }, [applyFilters]);

  const loadBoard = async () => {
    try {
      const response = await boardApi.getBoard(boardId!);
      if (response.data.success && response.data.data?.board) {
        setBoard(response.data.data.board);
      }
    } catch (error) {
      console.error('Failed to load board:', error);
    }
  };

  const loadColumns = async () => {
    try {
      const response = await boardApi.getBoardColumns(boardId!);
      if (response.data.success && response.data.data?.columns) {
        setColumns(response.data.data.columns);
      }
    } catch (error) {
      console.error('Failed to load columns:', error);
    }
  };

  const loadCards = async () => {
    const startTime = performance.now();
    try {
      const response = await cardApi.getCards(boardId!, {});
      if (response.data.success && response.data.data?.cards) {
        const cards = response.data.data.cards;
        setAllCards(cards);
        setDisplayCards(cards);
        
        const loadTime = performance.now() - startTime;
        console.log(`[Performance] Loaded ${cards.length} cards in ${loadTime.toFixed(2)}ms`);
        
        if (cards.length > CARD_PERF_THRESHOLD) {
          console.log(`[Performance] High card count detected (${cards.length}), virtualization enabled`);
        }
      }
    } catch (error) {
      console.error('Failed to load cards:', error);
    }
  };

  const loadSavedFilters = async () => {
    try {
      const response = await filterApi.getUserFilters(boardId!);
      if (response.data.success && response.data.data?.filters) {
        setSavedFilters(response.data.data.filters);
      }
    } catch (error) {
      console.error('Failed to load saved filters:', error);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const card = displayCards.find((c) => c.id === active.id);
    if (card) {
      setActiveCard(card);
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;

    if (!over) return;

    const activeCard = displayCards.find((c) => c.id === active.id);
    if (!activeCard) return;

    const overColumn = columns.find((c) => c.id === over.id);
    if (overColumn && activeCard.columnId !== overColumn.id) {
      setAllCards((prev) =>
        prev.map((c) =>
          c.id === active.id ? { ...c, columnId: overColumn.id } : c
        )
      );
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCard(null);

    if (!over) return;

    const card = displayCards.find((c) => c.id === active.id);
    if (!card) return;

    const targetColumn = columns.find((c) => c.id === over.id);
    if (!targetColumn || card.columnId === targetColumn.id) return;

    try {
      const response = await cardApi.moveCard(
        boardId!,
        card.id,
        targetColumn.id
      );

      if (!response.data.success) {
        alert(response.data.error || '移动卡片失败');
        loadCards();
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      alert(err.response?.data?.error || '移动卡片失败');
      loadCards();
    }
  };

  const handleCreateCard = async (columnId: string) => {
    setNewCardColumnId(columnId);
    setNewCardTitle('');
    setShowCreateCardModal(true);
  };

  const submitNewCard = async () => {
    if (!newCardColumnId || !newCardTitle.trim()) return;

    try {
      const response = await cardApi.createCard(boardId!, {
        title: newCardTitle.trim(),
        columnId: newCardColumnId,
        description: '',
        priority: 'medium',
      });

      if (response.data.success) {
        setShowCreateCardModal(false);
      }
    } catch (error) {
      console.error('Failed to create card:', error);
    }
  };

  const handleCardClick = (card: Card) => {
    setSelectedCard(card);
    setShowCardModal(true);
  };

  const handleCardUpdatedLocal = (updatedCard: Card) => {
    setAllCards((prev) =>
      prev.map((c) => (c.id === updatedCard.id ? updatedCard : c))
    );
    if (selectedCard?.id === updatedCard.id) {
      setSelectedCard(updatedCard);
    }
  };

  const handleCardDeletedLocal = (cardId: string) => {
    setAllCards((prev) => prev.filter((c) => c.id !== cardId));
    setShowCardModal(false);
    setSelectedCard(null);
  };

  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query);
  }, []);

  const applyFilter = (newFilters: Record<string, string[] | string | null>) => {
    setFilters(newFilters);
    setActiveFilterId(null);
  };

  const applySavedFilter = (filter: UserFilter) => {
    setFilters(filter.filters);
    setSearchQuery('');
    setActiveFilterId(filter.id);
  };

  const saveCurrentFilter = async (name: string) => {
    try {
      const response = await filterApi.createFilter(boardId!, {
        name,
        filters: { ...filters, search: searchQuery },
      });

      if (response.data.success) {
        loadSavedFilters();
      }
    } catch (error) {
      console.error('Failed to save filter:', error);
    }
  };

  const deleteSavedFilter = async (filterId: string) => {
    try {
      const response = await filterApi.deleteFilter(boardId!, filterId);
      if (response.data.success) {
        if (activeFilterId === filterId) {
          setActiveFilterId(null);
        }
        loadSavedFilters();
      }
    } catch (error) {
      console.error('Failed to delete filter:', error);
    }
  };

  const getCardsForColumn = useCallback((columnId: string) => {
    return displayCards.filter((c) => c.columnId === columnId);
  }, [displayCards]);

  const useVirtualization = allCards.length > CARD_PERF_THRESHOLD;

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-4">
              <Link
                to={board?.teamId ? `/teams/${board.teamId}` : '/'}
                className="text-blue-600 hover:text-blue-500"
              >
                ← 返回
              </Link>
              <h1 className="text-2xl font-bold text-gray-900">
                {board?.name}
              </h1>
              {useVirtualization && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">
                  Virtualization Active
                </span>
              )}
            </div>
            <SearchBar onSearch={handleSearch} initialValue={searchQuery} />
          </div>

          <SavedFilters
            filters={savedFilters}
            activeFilterId={activeFilterId}
            onApply={applySavedFilter}
            onDelete={deleteSavedFilter}
            onSave={saveCurrentFilter}
          />
        </div>
      </header>

      <div className="bg-white border-b px-4 py-2">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="text-sm text-gray-600">
            {columns.length} 列 · {allCards.length} 张卡片
            {perfMetrics.filterTime > 0 && (
              <span className="ml-2 text-gray-400">
                (过滤: {perfMetrics.filterTime.toFixed(1)}ms)
              </span>
            )}
            {isFiltering && <span className="ml-2 text-blue-500">过滤中...</span>}
          </div>
          <button
            onClick={() => setShowFilterPanel(!showFilterPanel)}
            className={`btn btn-secondary text-sm ${
              showFilterPanel || Object.keys(filters).length > 0
                ? 'bg-blue-100 text-blue-700'
                : ''
            }`}
          >
            筛选
          </button>
        </div>

        {showFilterPanel && (
          <FilterPanel
            columns={columns}
            filters={filters}
            onApply={applyFilter}
            onClose={() => setShowFilterPanel(false)}
          />
        )}
      </div>

      <main className="flex-1 overflow-x-auto p-6">
        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="flex space-x-4">
            {columns.map((column) => {
              const columnCards = getCardsForColumn(column.id);
              return (
                <KanbanColumn
                  key={column.id}
                  column={column}
                  cards={columnCards}
                  onAddCard={() => handleCreateCard(column.id)}
                  onCardClick={handleCardClick}
                  useVirtualization={useVirtualization}
                />
              );
            })}
          </div>

          <DragOverlay>
            {activeCard ? (
              <SortableContext
                items={displayCards.map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                <CardItem
                  card={activeCard}
                  onClick={() => {}}
                  isDragging
                />
              </SortableContext>
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>

      {showCreateCardModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-medium mb-4">创建新卡片</h3>
            <input
              type="text"
              className="input mb-4"
              placeholder="卡片标题"
              value={newCardTitle}
              onChange={(e) => setNewCardTitle(e.target.value)}
              autoFocus
            />
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowCreateCardModal(false)}
                className="btn btn-secondary"
              >
                取消
              </button>
              <button onClick={submitNewCard} className="btn btn-primary">
                创建
              </button>
            </div>
          </div>
        </div>
      )}

      {showCardModal && selectedCard && (
        <CardModal
          card={selectedCard}
          columns={columns}
          onClose={() => {
            setShowCardModal(false);
            setSelectedCard(null);
          }}
          onUpdated={handleCardUpdatedLocal}
          onDeleted={handleCardDeletedLocal}
        />
      )}
    </div>
  );
};

export default BoardPage;
