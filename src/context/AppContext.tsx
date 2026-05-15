import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Book, Account, Category, Transaction } from '../types';

declare global {
  interface Window {
    electronAPI: any;
  }
}

interface AppContextType {
  currentBook: Book | null;
  books: Book[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  loading: boolean;
  setCurrentBook: (book: Book) => void;
  refreshBooks: () => Promise<void>;
  refreshAccounts: () => Promise<void>;
  refreshCategories: () => Promise<void>;
  refreshTransactions: (filters?: any) => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentBook, setCurrentBook] = useState<Book | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshBooks = async () => {
    const response = await window.electronAPI.books.getAll();
    if (response.success && response.data) {
      setBooks(response.data);
      if (!currentBook && response.data.length > 0) {
        setCurrentBook(response.data[0]);
      }
    }
  };

  const refreshAccounts = async () => {
    if (!currentBook) return;
    const response = await window.electronAPI.accounts.getAll(currentBook.id);
    if (response.success) {
      setAccounts(response.data || []);
    }
  };

  const refreshCategories = async () => {
    const response = await window.electronAPI.categories.getAll();
    if (response.success) {
      setCategories(response.data || []);
    }
  };

  const refreshTransactions = async (filters?: any) => {
    if (!currentBook) return;
    const response = await window.electronAPI.transactions.getAll({
      book_id: currentBook.id,
      ...filters
    });
    if (response.success) {
      setTransactions(response.data || []);
    }
  };

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await refreshBooks();
      await refreshCategories();
      setLoading(false);
    };
    init();
  }, []);

  useEffect(() => {
    if (currentBook) {
      refreshAccounts();
      refreshTransactions();
    }
  }, [currentBook]);

  return (
    <AppContext.Provider
      value={{
        currentBook,
        books,
        accounts,
        categories,
        transactions,
        loading,
        setCurrentBook,
        refreshBooks,
        refreshAccounts,
        refreshCategories,
        refreshTransactions
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
};
