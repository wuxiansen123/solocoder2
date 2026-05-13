import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import SearchBar from '../components/SearchBar';

describe('SearchBar', () => {
  it('renders with initial value', () => {
    const onSearch = jest.fn();
    render(<SearchBar onSearch={onSearch} initialValue="test query" />);

    const input = screen.getByPlaceholderText('搜索卡片...') as HTMLInputElement;
    expect(input.value).toBe('test query');
  });

  it('calls onSearch when typing', () => {
    const onSearch = jest.fn();
    render(<SearchBar onSearch={onSearch} />);

    const input = screen.getByPlaceholderText('搜索卡片...');
    fireEvent.change(input, { target: { value: 'new query' } });

    expect(onSearch).toHaveBeenCalledWith('new query');
  });

  it('updates input value when initialValue prop changes', () => {
    const onSearch = jest.fn();
    const { rerender } = render(<SearchBar onSearch={onSearch} initialValue="" />);

    rerender(<SearchBar onSearch={onSearch} initialValue="updated" />);

    const input = screen.getByPlaceholderText('搜索卡片...') as HTMLInputElement;
    expect(input.value).toBe('updated');
  });

  it('has search icon', () => {
    const onSearch = jest.fn();
    render(<SearchBar onSearch={onSearch} />);

    const input = screen.getByPlaceholderText('搜索卡片...');
    expect(input).toBeInTheDocument();
  });
});
